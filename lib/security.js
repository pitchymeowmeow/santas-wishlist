
const crypto = require('crypto');
const { getDb } = require('./db');

function secret() {
  const s = process.env.APP_SECRET;

  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('APP_SECRET must be set to a long random string.');
    }
    return 'dev-only-insecure-secret-change-me';
  }

  return s;
}

function encryptionKey() {
  const value = process.env.PASSWORD_ENCRYPTION_KEY;

  if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) {
    throw new Error(
      'PASSWORD_ENCRYPTION_KEY must be a valid 64-character hexadecimal key.'
    );
  }

  return Buffer.from(value, 'hex');
}

const randomToken = (bytes = 32) =>
  crypto.randomBytes(bytes).toString('base64url');

const sha256 = (v) =>
  crypto.createHash('sha256').update(v).digest('hex');

const hmac = (v) =>
  crypto.createHmac('sha256', secret()).update(v).digest('hex');

const safeEqualHex = (a, b) => {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');

  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

function encryptPassword(password) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    encryptionKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(password, 'utf8'),
    cipher.final()
  ]);

  return [
    iv.toString('hex'),
    cipher.getAuthTag().toString('hex'),
    encrypted.toString('hex')
  ].join(':');
}

function decryptPassword(encryptedValue) {
  const parts = encryptedValue.split(':');

  if (parts.length !== 3) {
    throw new Error('Invalid encrypted password format.');
  }

  const [ivHex, tagHex, encryptedHex] = parts;

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(ivHex, 'hex')
  );

  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final()
  ]).toString('utf8');
}

function rateLimit(key, max, windowMs) {
  const db = getDb();
  const now = Date.now();

  return db.transaction(() => {
    const row = db.prepare(
      'SELECT count, window_start FROM rate_limits WHERE key=?'
    ).get(key);

    if (!row || now - row.window_start >= windowMs) {
      db.prepare(
        'INSERT OR REPLACE INTO rate_limits(key,count,window_start) VALUES (?,?,?)'
      ).run(key, 1, now);

      return { ok: true };
    }

    if (row.count >= max) {
      return {
        ok: false,
        retryAfter: Math.ceil(
          (row.window_start + windowMs - now) / 1000
        )
      };
    }

    db.prepare(
      'UPDATE rate_limits SET count=count+1 WHERE key=?'
    ).run(key);

    return { ok: true };
  }).immediate();
}

function clientIp(request) {
  if (process.env.TRUST_PROXY === 'true') {
    const f = request.headers.get('x-forwarded-for');
    if (f) return f.split(',')[0].trim();
  }

  return 'direct';
}

module.exports = {
  randomToken,
  sha256,
  hmac,
  safeEqualHex,
  encryptPassword,
  decryptPassword,
  rateLimit,
  clientIp
};
