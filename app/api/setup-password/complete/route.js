
import bcrypt from 'bcryptjs';
import { withTransaction } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { rateLimit, clientIp, sha256 } from '@/lib/security';
import { createSession } from '@/lib/auth';

export const POST = route(async (request) => {
  const { token, password, confirmPassword } = await readBody(request);

  if (
    typeof token !== 'string' ||
    token.length < 20 ||
    token.length > 200
  ) {
    return fail('Your invitation link is invalid or missing.', 422);
  }

  if (
    typeof password !== 'string' ||
    password.length < 10 ||
    password.length > 128
  ) {
    return fail('Your password must be between 10 and 128 characters.', 422);
  }

  if (password !== confirmPassword) {
    return fail('Your passwords do not match.', 422);
  }

  limit(
    await rateLimit(
      `setup-password-complete:ip:${clientIp(request)}`,
      30,
      3600e3
    ),
    'password setup attempts'
  );

  const tokenHash = sha256(token);
  const passwordHash = await bcrypt.hash(password, 12);

  const userId = await withTransaction(async (client) => {
    const result = await client.query(
      `SELECT
         st.user_id,
         st.expires_at,
         u.password_hash,
         u.is_verified
       FROM setup_tokens st
       JOIN users u ON u.id = st.user_id
       WHERE st.token_hash = $1
       FOR UPDATE OF st, u`,
      [tokenHash]
    );

    const invitation = result.rows[0];

    if (
      !invitation ||
      Number(invitation.expires_at) < Date.now() ||
      invitation.password_hash ||
      invitation.is_verified
    ) {
      return null;
    }

    const updated = await client.query(
      `UPDATE users
       SET password_hash = $1,
           is_verified = TRUE,
           updated_at = NOW()
       WHERE id = $2
         AND password_hash IS NULL
         AND is_verified = FALSE
       RETURNING id`,
      [passwordHash, invitation.user_id]
    );

    if (!updated.rowCount) {
      return null;
    }

    // Delete all setup links for this participant.
    // This makes every invitation link single-use.
    await client.query(
      `DELETE FROM setup_tokens
       WHERE user_id = $1`,
      [invitation.user_id]
    );

    return invitation.user_id;
  });

  if (!userId) {
    return fail(
      'This invitation link is invalid, expired, or already used. Please ask the organizer for a new invitation.',
      400
    );
  }

  await createSession('user', userId);

  return json({
    ok: true,
    redirect: '/dashboard'
  });
});
