import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { rateLimit, clientIp } from '@/lib/security';
import { issueOtp, RESEND_COOLDOWN_MS, MAX_RESENDS } from '@/lib/otp';

export const POST = route(async (request) => {
  const { reference } = await readBody(request);
  limit(rateLimit(`resend:ip:${clientIp(request)}`, 30, 3600e3), 'resend requests');
  const db = getDb();
  const row = db.prepare('SELECT * FROM otps WHERE registration_reference=?').get(String(reference || ''));
  if (!row) return fail('This verification session is no longer valid. Please start again.', 400);
  const wait = row.last_sent_at + RESEND_COOLDOWN_MS - Date.now();
  if (wait > 0) return fail(`Please wait ${Math.ceil(wait / 1000)}s before requesting another code.`, 429, { resendAfter: row.last_sent_at + RESEND_COOLDOWN_MS });
  if (row.resend_count >= MAX_RESENDS) return fail('Too many codes requested. Please start again later.', 429);

  let name; let email;
  if (row.pending_id) {
    const p = db.prepare('SELECT full_name, gmail FROM pending_registrations WHERE id=?').get(row.pending_id);
    if (!p) return fail('Your registration session expired. Please register again.', 410);
    ({ full_name: name, gmail: email } = p);
  } else {
    const u = db.prepare('SELECT full_name, gmail FROM users WHERE id=?').get(row.user_id);
    if (!u) return fail('This verification session is no longer valid.', 400);
    ({ full_name: name, gmail: email } = u);
  }
  try {
    return json(await issueOtp({ reference: row.registration_reference, purpose: row.purpose, name, email }));
  } catch (e) {
    console.error('OTP resend failed', e);
    return fail('We could not send the email. Please try again.', 502);
  }
});
