const crypto = require('crypto');
const { getDb } = require('./db');
const { sendMail, otpEmail } = require('./mail');
const { randomToken, hmac, safeEqualHex } = require('./security');

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_RESENDS = 5;

const genCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const hashCode = (reference, code) => hmac(`otp:${reference}:${code}`); // keyed hash; plain code is never stored

// Creates (or refreshes) an OTP and emails it. The code only ever leaves via email.
async function issueOtp({ reference = null, pendingId = null, userId = null, purpose, name, email }) {
  const db = getDb(); const code = genCode(); const now = Date.now();
  let ref = reference;
  if (ref) {
    db.prepare('UPDATE otps SET otp_hash=?, expires_at=?, attempts=0, last_sent_at=?, resend_count=resend_count+1 WHERE registration_reference=?')
      .run(hashCode(ref, code), now + OTP_TTL_MS, now, ref);
  } else {
    ref = randomToken(18);
    db.prepare('INSERT INTO otps(registration_reference,pending_id,user_id,purpose,otp_hash,expires_at,last_sent_at) VALUES (?,?,?,?,?,?,?)')
      .run(ref, pendingId, userId, purpose, hashCode(ref, code), now + OTP_TTL_MS, now);
  }
  await sendMail(otpEmail({ to: email, name, code }));
  return { reference: ref, expiresAt: now + OTP_TTL_MS, resendAfter: now + RESEND_COOLDOWN_MS };
}

function checkOtp(reference, code) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM otps WHERE registration_reference=?').get(String(reference || ''));
  if (!row || row.verified) return { status: 400, error: 'This verification session is no longer valid. Please start again.' };
  if (row.expires_at < Date.now()) return { status: 400, error: 'This code has expired. Please request a new one.', expired: true };
  if (row.attempts >= MAX_ATTEMPTS) return { status: 429, error: 'Too many incorrect attempts. Please request a new code.', locked: true };
  db.prepare('UPDATE otps SET attempts=attempts+1 WHERE id=?').run(row.id);
  if (!safeEqualHex(hashCode(row.registration_reference, code), row.otp_hash)) {
    const left = MAX_ATTEMPTS - (row.attempts + 1);
    return { status: 400, error: left > 0 ? `Incorrect code. ${left} attempt(s) left.` : 'Too many incorrect attempts. Please request a new code.', locked: left <= 0 };
  }
  db.prepare('UPDATE otps SET verified=1 WHERE id=?').run(row.id);
  return { row };
}

module.exports = { issueOtp, checkOtp, RESEND_COOLDOWN_MS, MAX_RESENDS };
