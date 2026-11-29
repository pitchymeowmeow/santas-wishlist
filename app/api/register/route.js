
import bcrypt from 'bcryptjs';
import { getDb, withTransaction } from '@/lib/db';
import {
  route,
  json,
  fail,
  readBody,
  limit,
  HttpError
} from '@/lib/http';
import {
  validateName,
  validateGmail,
  findConflict,
  uniqueErrorMessage
} from '@/lib/validation';
import {
  rateLimit,
  clientIp,
  randomToken
} from '@/lib/security';
import { issueOtp } from '@/lib/otp';

const PENDING_TTL_MS = 30 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 30;

export const POST = route(async (request) => {
  const { fullName, gmail, password, confirmPassword } =
    await readBody(request);

  const n = validateName(fullName);
  const g = validateGmail(gmail);

  const passwordValue =
    typeof password === 'string' ? password : '';

  const confirmValue =
    typeof confirmPassword === 'string' ? confirmPassword : '';

  const fields = {};

  if (n.error) fields.fullName = n.error;
  if (g.error) fields.gmail = g.error;

  if (passwordValue.length < MIN_PASSWORD_LENGTH) {
    fields.password =
      `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
  } else if (passwordValue.length > MAX_PASSWORD_LENGTH) {
    fields.password =
      `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`;
  }

  if (passwordValue !== confirmValue) {
    fields.confirmPassword = 'Passwords do not match.';
  }

  if (Object.keys(fields).length) {
    return fail('Please fix the highlighted fields.', 422, { fields });
  }

  limit(
    await rateLimit(`reg:ip:${clientIp(request)}`, 30, 3600e3),
    'registration attempts'
  );

  limit(
    await rateLimit(`reg:gmail:${g.key}`, 6, 3600e3),
    'registration attempts for this Gmail'
  );

  // Never store the participant's original password.
  const passwordHash = await bcrypt.hash(passwordValue, 12);

  const db = await getDb();
  const pendingId = randomToken(12);

  try {
    await withTransaction(async (client) => {
      // Use the same lock as the draw process so registration
      // cannot slip through while an administrator starts the draw.
      await client.query(
        `SELECT value
         FROM meta
         WHERE key = 'participant_counter'
         FOR UPDATE`
      );

      const completedDraw = await client.query(
        `SELECT 1
         FROM draws
         WHERE draw_status = 'completed'
         LIMIT 1`
      );

      if (completedDraw.rowCount) {
        throw new HttpError(
          403,
          'Registration is closed because the Secret Santa draw has already started.'
        );
      }

      const now = Date.now();

      // Remove expired pending registrations.
      await client.query(
        'DELETE FROM pending_registrations WHERE expires_at < $1',
        [now]
      );

      // Replace an existing pending registration for this exact pair.
      await client.query(
        `DELETE FROM pending_registrations
         WHERE name_key = $1 AND gmail_key = $2`,
        [n.key, g.key]
      );

      const conflict = await findConflict(client, {
        nameKey: n.key,
        gmailKey: g.key
      });

      if (conflict) {
        throw new HttpError(409, conflict.message, {
          fields: { [conflict.field]: conflict.message }
        });
      }

      await client.query(
        `INSERT INTO pending_registrations (
          id,
          full_name,
          name_key,
          gmail,
          gmail_key,
          password_hash,
          expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          pendingId,
          n.value,
          n.key,
          g.value,
          g.key,
          passwordHash,
          now + PENDING_TTL_MS
        ]
      );
    });
  } catch (error) {
    const uniqueError = uniqueErrorMessage(error);

    if (uniqueError) {
      throw new HttpError(409, uniqueError.message, {
        fields: { [uniqueError.field]: uniqueError.message }
      });
    }

    throw error;
  }

  try {
    const otp = await issueOtp({
      pendingId,
      purpose: 'register',
      name: n.value,
      email: g.value
    });

    return json({
      ...otp,
      email: g.value
    });
  } catch (error) {
    console.error('OTP email failed', error);

    await db.query(
      'DELETE FROM pending_registrations WHERE id = $1',
      [pendingId]
    );

    return fail(
      'We could not send the verification email. Please check the address and try again.',
      502
    );
  }
});
