
import { getDb, nextParticipantNumber, drawCompleted } from '@/lib/db';
import { route, json, fail, readBody, limit, HttpError } from '@/lib/http';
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
    rateLimit(`otp:ip:${clientIp(request)}`, 60, 600e3),
    'verification attempts'
  );

  const r = checkOtp(reference, String(code));

  if (r.error) {
    return fail(r.error, r.status, {
      expired: !!r.expired,
      locked: !!r.locked
    });
  }

  const row = r.row;
  const db = getDb();

  let userId;

  if (row.purpose === 'register') {
    if (drawCompleted()) {
      return fail(
        'Registration is closed because the Secret Santa draw has already started.',
        403
      );
    }

    try {
      userId = db.transaction(() => {
        const p = db.prepare(
          'SELECT * FROM pending_registrations WHERE id=?'
        ).get(row.pending_id);

        if (!p || p.expires_at < Date.now()) {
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

        const c = findConflict(db, {
          nameKey: p.name_key,
          gmailKey: p.gmail_key,
          includePending: false
        });

        if (c) {
          throw new HttpError(409, c.message);
        }

        const num = nextParticipantNumber(db);

        const id = db.prepare(`
          INSERT INTO users (
            participant_number,
            full_name,
            name_key,
            gmail,
            gmail_key,
            password_hash,
            is_verified
          )
          VALUES (?, ?, ?, ?, ?, ?, 1)
        `).run(
          num,
          p.full_name,
          p.name_key,
          p.gmail,
          p.gmail_key,
          p.password_hash
        ).lastInsertRowid;

        // Remove the pending registration after successful account creation.
        // Its associated OTP is also removed through the foreign key.
        db.prepare(
          'DELETE FROM pending_registrations WHERE id=?'
        ).run(p.id);

        return Number(id);
      }).immediate();
    } catch (e) {
      const u = uniqueErrorMessage(e);

      if (u) {
        throw new HttpError(409, u.message);
      }

      throw e;
    }
  } else {
    // Existing OTP verification flow for invited participants.
    userId = row.user_id;

    if (!userId) {
      throw new HttpError(400, 'Invalid verification session.');
    }

    db.prepare(`
      UPDATE users
      SET is_verified=1, updated_at=datetime('now')
      WHERE id=?
    `).run(userId);

    db.prepare('DELETE FROM otps WHERE id=?').run(row.id);
  }

  createSession('user', userId);

  return json({
    ok: true,
    redirect: '/dashboard'
  });
});
