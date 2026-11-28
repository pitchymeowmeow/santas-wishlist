import bcrypt from 'bcryptjs';
import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { rateLimit, clientIp, sha256 } from '@/lib/security';
import { createSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const { token, password, confirmPassword } = await readBody(request);

  if (
    typeof token !== 'string' ||
    token.length < 20 ||
    token.length > 200
  ) {
    return fail('Your password reset link is invalid or missing.', 422);
  }

  if (
    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 30
  ) {
    return fail('Password must be between 8 and 30 characters.', 422);
  }

  if (password !== confirmPassword) {
    return fail('Passwords do not match.', 422);
  }

  limit(
    rateLimit(
      `reset-password-complete:ip:${clientIp(request)}`,
      30,
      3600e3
    ),
    'password reset attempts'
  );

  const db = getDb();
  const tokenHash = sha256(token);
  const passwordHash = await bcrypt.hash(password, 12);

  const userId = db.transaction(() => {
    const reset = db.prepare(`
      SELECT
        rt.user_id,
        rt.expires_at,
        u.is_verified
      FROM password_reset_tokens rt
      JOIN users u ON u.id = rt.user_id
      WHERE rt.token_hash = ?
    `).get(tokenHash);

    if (
      !reset ||
      reset.expires_at < Date.now() ||
      !reset.is_verified
    ) {
      return null;
    }

    const updated = db.prepare(`
      UPDATE users
      SET password_hash = ?,
          password_reset_completed = 1,
          updated_at = datetime('now')
      WHERE id = ?
        AND is_verified = 1
    `).run(passwordHash, reset.user_id);

    if (updated.changes !== 1) {
      return null;
    }

    // Make the reset link single-use.
    db.prepare(`
      DELETE FROM password_reset_tokens
      WHERE user_id = ?
    `).run(reset.user_id);

    // Invalidate existing participant sessions.
    db.prepare(`
      DELETE FROM sessions
      WHERE kind = 'user'
        AND subject_id = ?
    `).run(reset.user_id);

    return reset.user_id;
  }).immediate();

  if (!userId) {
    return fail(
      'This password reset link is invalid, expired, or already used. Please ask the organizer to send another link.',
      400
    );
  }

  createSession('user', userId);

  return json({
    ok: true,
    redirect: '/dashboard',
    message: 'Your password has been successfully updated.'
  });
});