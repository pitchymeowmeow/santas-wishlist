
import { withTransaction, nextParticipantNumber } from '@/lib/db';
import {
  route,
  json,
  fail,
  readBody,
  limit,
  HttpError
} from '@/lib/http';
import { rateLimit, clientIp } from '@/lib/security';
import { checkOtp } from '@/lib/otp';
import { findConflict, uniqueErrorMessage } from '@/lib/validation';
import { createSession } from '@/lib/auth';

export const POST = route(async (request) => {
  const { reference, code } = await readBody(request);

  if (!/^\d{6}$/.test(String(code || ''))) {
    return fail('Enter the 6-digit code.', 422);
  }

  limit(
    await rateLimit(`otp:ip:${clientIp(request)}`, 60, 600e3),
    'verification attempts'
  );

  const result = await checkOtp(reference, String(code));

  if (result.error) {
    return fail(result.error, result.status, {
      expired: !!result.expired,
      locked: !!result.locked
    });
  }

  const row = result.row;
  let userId;

  if (row.purpose === 'register') {
    try {
      userId = await withTransaction(async (client) => {
        // Coordinate with registration and draw operations.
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

        const pendingResult = await client.query(
          `SELECT *
           FROM pending_registrations
           WHERE id = $1
           FOR UPDATE`,
          [row.pending_id]
        );

        const p = pendingResult.rows[0];

        if (!p || Number(p.expires_at) < Date.now()) {
          throw new HttpError(
            410,
            'Your registration session expired. Please register again.'
          );
        }

        if (!p.password_hash) {
          throw new HttpError(
            400,
            'Your registration is missing a password. Please register again.'
          );
        }

        const conflict = await findConflict(client, {
          nameKey: p.name_key,
          gmailKey: p.gmail_key,
          includePending: false
        });

        if (conflict) {
          throw new HttpError(409, conflict.message);
        }

        const participantNumber = await nextParticipantNumber(client);

        const insertResult = await client.query(
          `INSERT INTO users (
            participant_number,
            full_name,
            name_key,
            gmail,
            gmail_key,
            password_hash,
            is_verified
          )
          VALUES ($1, $2, $3, $4, $5, $6, TRUE)
          RETURNING id`,
          [
            participantNumber,
            p.full_name,
            p.name_key,
            p.gmail,
            p.gmail_key,
            p.password_hash
          ]
        );

        const newUserId = insertResult.rows[0].id;

        // Remove the pending registration after account creation.
        await client.query(
          'DELETE FROM pending_registrations WHERE id = $1',
          [p.id]
        );

        return newUserId;
      });
    } catch (error) {
      const uniqueError = uniqueErrorMessage(error);

      if (uniqueError) {
        throw new HttpError(409, uniqueError.message);
      }

      throw error;
    }
  } else {
    // Existing OTP verification flow for invited participants.
    userId = row.user_id;

    if (!userId) {
      throw new HttpError(400, 'Invalid verification session.');
    }

    await withTransaction(async (client) => {
      const updateResult = await client.query(
        `UPDATE users
         SET is_verified = TRUE,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [userId]
      );

      if (!updateResult.rowCount) {
        throw new HttpError(404, 'Participant account not found.');
      }

      await client.query(
        'DELETE FROM otps WHERE id = $1',
        [row.id]
      );
    });
  }

  await createSession('user', userId);

  return json({
    ok: true,
    redirect: '/dashboard'
  });
});
