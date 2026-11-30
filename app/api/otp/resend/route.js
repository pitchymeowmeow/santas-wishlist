
import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { rateLimit, clientIp } from '@/lib/security';
import { issueOtp } from '@/lib/otp';

export const POST = route(async (request) => {
  const { reference } = await readBody(request);

  limit(
    await rateLimit(`resend:ip:${clientIp(request)}`, 30, 3600e3),
    'resend requests'
  );

  const registrationReference = String(reference || '').trim();

  if (!registrationReference) {
    return fail(
      'This verification session is no longer valid. Please start again.',
      400
    );
  }

  const db = await getDb();

  // Retrieve the OTP record to identify the pending registration
  // or existing user. Cooldown and resend limits are enforced
  // atomically inside issueOtp().
  const result = await db.query(
    `SELECT registration_reference, purpose, pending_id, user_id
     FROM otps
     WHERE registration_reference = $1
     LIMIT 1`,
    [registrationReference]
  );

  const row = result.rows[0];

  if (!row) {
    return fail(
      'This verification session is no longer valid. Please start again.',
      400
    );
  }

  let name;
  let email;

  if (row.pending_id) {
    const pendingResult = await db.query(
      `SELECT full_name, gmail, expires_at
       FROM pending_registrations
       WHERE id = $1`,
      [row.pending_id]
    );

    const pending = pendingResult.rows[0];

    if (!pending || Number(pending.expires_at) < Date.now()) {
      return fail(
        'Your registration session expired. Please register again.',
        410
      );
    }

    name = pending.full_name;
    email = pending.gmail;
  } else if (row.user_id) {
    const userResult = await db.query(
      `SELECT full_name, gmail
       FROM users
       WHERE id = $1`,
      [row.user_id]
    );

    const user = userResult.rows[0];

    if (!user) {
      return fail(
        'This verification session is no longer valid. Please start again.',
        400
      );
    }

    name = user.full_name;
    email = user.gmail;
  } else {
    return fail(
      'This verification session is no longer valid. Please start again.',
      400
    );
  }

  try {
    const otp = await issueOtp({
      reference: row.registration_reference,
      purpose: row.purpose,
      name,
      email
    });

    return json(otp);
  } catch (error) {
    console.error('OTP resend failed', error);

    if (error.code === 'OTP_COOLDOWN') {
      const latestResult = await db.query(
        `SELECT last_sent_at
         FROM otps
         WHERE registration_reference = $1`,
        [registrationReference]
      );

      const lastSentAt = Number(latestResult.rows[0]?.last_sent_at || Date.now());
      const resendAfter = lastSentAt + 60 * 1000;
      const wait = Math.max(1, Math.ceil((resendAfter - Date.now()) / 1000));

      return fail(
        `Please wait ${wait}s before requesting another code.`,
        429,
        { resendAfter }
      );
    }

    if (error.code === 'OTP_RESEND_LIMIT') {
      return fail(
        'Too many codes requested. Please start again later.',
        429
      );
    }

    if (error.code === 'OTP_NOT_FOUND') {
      return fail(
        'This verification session is no longer valid. Please start again.',
        400
      );
    }

    return fail(
      'We could not send the email. Please try again.',
      502
    );
  }
});
