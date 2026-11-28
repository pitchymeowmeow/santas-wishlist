import { getDb } from '@/lib/db';
import { route, json, fail } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { randomToken, sha256 } from '@/lib/security';
import { sendMail, passwordResetEmail } from '@/lib/mail';

export const dynamic = 'force-dynamic';

export const POST = route(async (request, { params }) => {
  requireAdmin();

  const id = Number(params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return fail('Invalid participant ID.', 422);
  }

  const db = getDb();

  const participant = db.prepare(`
    SELECT id, full_name, gmail, is_verified
    FROM users
    WHERE id = ?
  `).get(id);

  if (!participant) {
    return fail('Participant not found.', 404);
  }

  if (!participant.is_verified) {
    return fail(
      'This participant has not activated their account.',
      409
    );
  }

  // Generate a secure, single-use reset token.
  const token = randomToken(32);
  const tokenHash = sha256(token);
  const expiresAt = Date.now() + 60 * 60 * 1000;

  // Remove previous reset tokens for this participant.
  db.prepare(`
    DELETE FROM password_reset_tokens
    WHERE user_id = ?
  `).run(id);

  // Store only the hashed token.
  db.prepare(`
    INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(tokenHash, id, expiresAt);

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
    db.prepare(`
      DELETE FROM password_reset_tokens
      WHERE token_hash = ?
    `).run(tokenHash);

    console.error('Password reset email failed:', error);

    return fail('Unable to send the password reset email.', 502);
  }

  return json({
    ok: true,
    message: `A secure password reset link has been sent to ${participant.gmail}.`
  });
});