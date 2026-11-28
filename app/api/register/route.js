
import bcrypt from 'bcryptjs';
import { getDb, drawCompleted } from '@/lib/db';
import { route, json, fail, readBody, limit, HttpError } from '@/lib/http';
import { validateName, validateGmail, findConflict, uniqueErrorMessage } from '@/lib/validation';
import { rateLimit, clientIp, randomToken } from '@/lib/security';
import { issueOtp } from '@/lib/otp';

const PENDING_TTL_MS = 30 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 30;

export const POST = route(async (request) => {
  const { fullName, gmail, password, confirmPassword } = await readBody(request);

  const n = validateName(fullName);
  const g = validateGmail(gmail);

  const passwordValue = typeof password === 'string' ? password : '';
  const confirmValue = typeof confirmPassword === 'string' ? confirmPassword : '';

  const fields = {};

  if (n.error) fields.fullName = n.error;
  if (g.error) fields.gmail = g.error;

  if (passwordValue.length < MIN_PASSWORD_LENGTH) {
    fields.password = `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
  } else if (passwordValue.length > MAX_PASSWORD_LENGTH) {
    fields.password = `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`;
  }

  if (passwordValue !== confirmValue) {
    fields.confirmPassword = 'Passwords do not match.';
  }

  if (Object.keys(fields).length) {
    return fail('Please fix the highlighted fields.', 422, { fields });
  }

  limit(rateLimit(`reg:ip:${clientIp(request)}`, 30, 3600e3), 'registration attempts');
  limit(rateLimit(`reg:gmail:${g.key}`, 6, 3600e3), 'registration attempts for this Gmail');

  if (drawCompleted()) {
    return fail('Registration is closed because the Secret Santa draw has already started.', 403);
  }

  // Never store the participant's original password.
  const passwordHash = await bcrypt.hash(passwordValue, 12);

  const db = getDb();
  const pendingId = randomToken(12);

  try {
    db.transaction(() => {
      db.prepare('DELETE FROM pending_registrations WHERE expires_at < ?').run(Date.now());

      db.prepare('DELETE FROM pending_registrations WHERE name_key=? AND gmail_key=?')
        .run(n.key, g.key);

      const c = findConflict(db, {
        nameKey: n.key,
        gmailKey: g.key
      });

      if (c) {
        throw new HttpError(409, c.message, {
          fields: { [c.field]: c.message }
        });
      }

      db.prepare(`
        INSERT INTO pending_registrations
        (id, full_name, name_key, gmail, gmail_key, password_hash, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        pendingId,
        n.value,
        n.key,
        g.value,
        g.key,
        passwordHash,
        Date.now() + PENDING_TTL_MS
      );
    }).immediate();
  } catch (e) {
    const u = uniqueErrorMessage(e);

    if (u) {
      throw new HttpError(409, u.message, {
        fields: { [u.field]: u.message }
      });
    }

    throw e;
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
  } catch (e) {
    console.error('OTP email failed', e);

    db.prepare('DELETE FROM pending_registrations WHERE id=?').run(pendingId);

    return fail(
      'We could not send the verification email. Please check the address and try again.',
      502
    );
  }
});
