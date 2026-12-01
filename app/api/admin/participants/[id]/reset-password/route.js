import { requireAdmin } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { fail, HttpError, json, route } from "@/lib/http";
import { passwordResetEmail, sendMail } from "@/lib/mail";
import { randomToken, sha256 } from "@/lib/security";

export const dynamic = "force-dynamic";

export const POST = route(async (_request, { params }) => {
  await requireAdmin();

  // Get the correct website URL.
  const configuredUrl = process.env.APP_URL?.trim();

  const baseUrl =
    configuredUrl ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NODE_ENV !== "production"
        ? "http://localhost:3000"
        : null);

  if (!baseUrl) {
    console.error("APP_URL is missing in production.");
    return fail("Password reset is not configured correctly.", 500);
  }

  let websiteUrl;

  try {
    websiteUrl = new URL(baseUrl);

    if (
      !["http:", "https:"].includes(websiteUrl.protocol) ||
      (process.env.NODE_ENV === "production" &&
        websiteUrl.protocol !== "https:")
    ) {
      throw new Error("Invalid production APP_URL.");
    }
  } catch {
    return fail("Invalid APP_URL configuration.", 500);
  }

  const id = Number(params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return fail("Invalid participant ID.", 422);
  }

  const token = randomToken(32);
  const tokenHash = sha256(token);
  const expiresAt = Date.now() + 60 * 60 * 1000;

  const db = await getDb();

  const participant = await withTransaction(async (client) => {
    const result = await client.query(
      `SELECT id, full_name, gmail, is_verified
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );

    const user = result.rows[0];

    if (!user) {
      throw new HttpError(404, "Participant not found.");
    }

    if (!user.is_verified) {
      throw new HttpError(
        409,
        "This participant has not activated their account.",
      );
    }

    await client.query(
      `DELETE FROM password_reset_tokens
       WHERE user_id = $1`,
      [id],
    );

    await client.query(
      `INSERT INTO password_reset_tokens (
        token_hash,
        user_id,
        expires_at
      )
      VALUES ($1, $2, $3)`,
      [tokenHash, id, expiresAt],
    );

    return user;
  });

  const resetUrl = `${websiteUrl.origin}/reset-password?token=${encodeURIComponent(token)}`;

  try {
    const email = passwordResetEmail({
      name: participant.full_name,
      resetUrl,
    });

    await sendMail({
      to: participant.gmail,
      ...email,
    });
  } catch (error) {
    await db.query(
      `DELETE FROM password_reset_tokens
       WHERE token_hash = $1`,
      [tokenHash],
    );

    console.error("Password reset email failed:", error);

    return fail("Unable to send the password reset email.", 502);
  }

  return json({
    ok: true,
    message: `A secure password reset link has been sent to ${participant.gmail}.`,
  });
});
