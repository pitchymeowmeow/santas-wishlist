
import { getDb, withTransaction } from '@/lib/db';
import { route, json, fail, HttpError } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { randomToken, sha256 } from '@/lib/security';
import { sendMail, passwordResetEmail } from '@/lib/mail';

export const dynamic = 'force-dynamic';

export const POST = route(async (_request, { params }) => {
  await requireAdmin();

  const id = Number(params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return fail('Invalid participant ID.', 422);
  }

  const token = randomToken(32);
  const tokenHash = sha256(token);
  const expiresAt = Date.now() + 60 * 60 * 1000;

  const db = await getDb();

  let participant;

  try {
    participant = await withTransaction(async (client) => {
      const result = await client.query(
        `SELECT id, full_name, gmail, is_verified
         FROM users
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );

      const user = result.rows[0];

      if (!user) {
        throw new HttpError(404, 'Participant not found.');
      }

      if (!user.is_verified) {
        throw new HttpError(
          409,
          'This participant has not activated their account.'
        );
      }

      // Invalidate previous reset links.
      await client.query(
        `DELETE FROM password_reset_tokens
         WHERE user_id = $1`,
        [id]
      );

      // Store only the hashed token.
      await client.query(
        `INSERT INTO password_reset_tokens (
          token_hash,
          user_id,
          expires_at
        )
        VALUES ($1, $2, $3)`,
        [tokenHash, id, expiresAt]
      );

      return user;
    });
  } catch (error) {
    throw error;
  }

  const baseUrl = (
    process.env.APP_URL || 'http://localhost:3000'
  ).replace(/\/+$/, '');

  const resetUrl =
    `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;

  try {
    const email = passwordResetEmail({
      name: participant.full_name,
      resetUrl
    });

    await sendMail({
      to: participant.gmail,
      ...email
    });
  } catch (error) {
    await db.query(
      `DELETE FROM password_reset_tokens
       WHERE token_hash = $1`,
      [tokenHash]
    );

    console.error('Password reset email failed:', error);

    return fail('Unable to send the password reset email.', 502);
  }

  return json({
    ok: true,
    message: `A secure password reset link has been sent to ${participant.gmail}.`
  });
});
