
import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { validateGmail } from '@/lib/validation';
import { rateLimit, clientIp } from '@/lib/security';
import { issueOtp } from '@/lib/otp';

export const POST = route(async (request) => {
  const body = await readBody(request);
  const g = validateGmail(body.gmail);

  if (g.error) {
    return fail(g.error, 422);
  }

  limit(
    await rateLimit(
      `setup-password:ip:${clientIp(request)}`,
      20,
      3600e3
    ),
    'password setup attempts'
  );

  limit(
    await rateLimit(
      `setup-password:gmail:${g.key}`,
      5,
      3600e3
    ),
    'password setup attempts for this Gmail'
  );

  const db = await getDb();

  const result = await db.query(
    `SELECT id, full_name, gmail
     FROM users
     WHERE gmail_key = $1
       AND is_verified = FALSE
       AND password_hash IS NULL
     LIMIT 1`,
    [g.key]
  );

  const user = result.rows[0];

  if (!user) {
    return fail(
      'No pending account requiring password setup was found for this Gmail address.',
      404
    );
  }

  try {
    const otp = await issueOtp({
      userId: user.id,
      purpose: 'login',
      name: user.full_name,
      email: user.gmail
    });

    return json({
      ...otp,
      email: user.gmail
    });
  } catch (error) {
    console.error('Password setup OTP failed:', error);

    return fail(
      'We could not send the verification email. Please try again.',
      502
    );
  }
});
