
import bcrypt from 'bcryptjs';
import { withTransaction } from '@/lib/db';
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
    await rateLimit(
      `reset-password-complete:ip:${clientIp(request)}`,
      30,
      3600e3
    ),
    'password reset attempts'
  );

  const tokenHash = sha256(token);
  const passwordHash = await bcrypt.hash(password, 12);

  const userId = await withTransaction(async (client) => {
    const result = await client.query(
      `SELECT
         rt.user_id,
         rt.expires_at,
         u.is_verified
       FROM password_reset_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = $1
       FOR UPDATE OF rt, u`,
      [tokenHash]
    );

    const reset = result.rows[0];

    if (
      !reset ||
      Number(reset.expires_at) < Date.now() ||
      !reset.is_verified
    ) {
      return null;
    }

    const updated = await client.query(
      `UPDATE users
       SET password_hash = $1,
           password_reset_completed = TRUE,
           updated_at = NOW()
       WHERE id = $2
         AND is_verified = TRUE
       RETURNING id`,
      [passwordHash, reset.user_id]
    );

    if (!updated.rowCount) {
      return null;
    }

    // Make the reset link single-use.
    await client.query(
      `DELETE FROM password_reset_tokens
       WHERE user_id = $1`,
      [reset.user_id]
    );

    // Invalidate existing participant sessions.
    await client.query(
      `DELETE FROM sessions
       WHERE kind = 'user'
         AND subject_id = $1`,
      [reset.user_id]
    );

    return reset.user_id;
  });

  if (!userId) {
    return fail(
      'This password reset link is invalid, expired, or already used. Please ask the organizer to send another link.',
      400
    );
  }

  await createSession('user', userId);

  return json({
    ok: true,
    redirect: '/dashboard',
    message: 'Your password has been successfully updated.'
  });
});
