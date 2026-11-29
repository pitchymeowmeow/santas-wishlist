
const crypto = require('crypto');
const { withTransaction } = require('./db');
const { sendMail, otpEmail } = require('./mail');
const { randomToken, hmac, safeEqualHex } = require('./security');

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_RESENDS = 5;

const genCode = () =>
  String(crypto.randomInt(0, 1000000)).padStart(6, '0');

const hashCode = (reference, code) =>
  hmac(`otp:${reference}:${code}`);

function otpError(code, message, status) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

// Creates a new OTP or safely refreshes an existing OTP.
// The plain code is never stored in the database.
async function issueOtp({
  reference = null,
  pendingId = null,
  userId = null,
  purpose,
  name,
  email
}) {
  const code = genCode();
  const now = Date.now();
  const expiresAt = now + OTP_TTL_MS;

  let ref = reference;

  await withTransaction(async (client) => {
    if (ref) {
      // Lock the existing OTP so simultaneous resend requests
      // cannot bypass the cooldown or resend limit.
      const result = await client.query(
        `SELECT id, last_sent_at, resend_count
         FROM otps
         WHERE registration_reference = $1
         FOR UPDATE`,
        [ref]
      );

      const row = result.rows[0];

      if (!row) {
        throw otpError(
          'OTP_NOT_FOUND',
          'OTP verification session was not found.',
          404
        );
      }

      const lastSentAt = Number(row.last_sent_at);
      const resendCount = Number(row.resend_count);

      const wait = lastSentAt + RESEND_COOLDOWN_MS - now;

      if (wait > 0) {
        throw otpError(
          'OTP_COOLDOWN',
          'Please wait before requesting another code.',
          429
        );
      }

      if (resendCount >= MAX_RESENDS) {
        throw otpError(
          'OTP_RESEND_LIMIT',
          'You have reached the maximum number of resend attempts. Please start again.',
          429
        );
      }

      await client.query(
        `UPDATE otps
         SET otp_hash = $1,
             expires_at = $2,
             attempts = 0,
             verified = FALSE,
             last_sent_at = $3,
             resend_count = resend_count + 1
         WHERE id = $4`,
        [
          hashCode(ref, code),
          expiresAt,
          now,
          row.id
        ]
      );

    } else {
      ref = randomToken(18);

      await client.query(
        `INSERT INTO otps (
          registration_reference,
          pending_id,
          user_id,
          purpose,
          otp_hash,
          expires_at,
          last_sent_at,
          resend_count
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 0)`,
        [
          ref,
          pendingId,
          userId,
          purpose,
          hashCode(ref, code),
          expiresAt,
          now
        ]
      );
    }
  });

  // Send after the database transaction commits.
  await sendMail(
    otpEmail({
      to: email,
      name,
      code
    })
  );

  return {
    reference: ref,
    expiresAt,
    resendAfter: now + RESEND_COOLDOWN_MS
  };
}

async function checkOtp(reference, code) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `SELECT *
       FROM otps
       WHERE registration_reference = $1
       FOR UPDATE`,
      [String(reference || '')]
    );

    const row = result.rows[0];

    if (!row || row.verified) {
      return {
        status: 400,
        error: 'This verification session is no longer valid. Please start again.'
      };
    }

    if (Number(row.expires_at) < Date.now()) {
      return {
        status: 400,
        error: 'This code has expired. Please request a new one.',
        expired: true
      };
    }

    if (Number(row.attempts) >= MAX_ATTEMPTS) {
      return {
        status: 429,
        error: 'Too many incorrect attempts. Please request a new code.',
        locked: true
      };
    }

    await client.query(
      `UPDATE otps
       SET attempts = attempts + 1
       WHERE id = $1`,
      [row.id]
    );

    if (!safeEqualHex(
      hashCode(row.registration_reference, String(code || '')),
      row.otp_hash
    )) {
      const left = MAX_ATTEMPTS - (Number(row.attempts) + 1);

      return {
        status: 400,
        error: left > 0
          ? `Incorrect code. ${left} attempt(s) left.`
          : 'Too many incorrect attempts. Please request a new code.',
        locked: left <= 0
      };
    }

    await client.query(
      `UPDATE otps
       SET verified = TRUE
       WHERE id = $1`,
      [row.id]
    );

    return {
      row: {
        ...row,
        verified: true
      }
    };
  });
}

module.exports = {
  issueOtp,
  checkOtp,
  RESEND_COOLDOWN_MS,
  MAX_RESENDS
};
