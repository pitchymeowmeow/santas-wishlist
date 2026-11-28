
const { cookies } = require('next/headers');
const { getDb } = require('./db');
const { randomToken, sha256 } = require('./security');
const { HttpError } = require('./http');

const COOKIES = {
  user: 'sw_session',
  admin: 'sw_admin'
};

// Both participant and admin sessions last 30 days.
const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000;

const secure = () =>
  process.env.NODE_ENV === 'production' &&
  process.env.COOKIE_SECURE !== 'false';

function createSession(kind, subjectId) {
  const db = getDb();
  const token = randomToken(32);
  const exp = Date.now() + SESSION_DURATION;

  // Create a new session without destroying the other portal's session.
  db.prepare(`
    INSERT INTO sessions (token_hash, kind, subject_id, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(sha256(token), kind, subjectId, exp);

  cookies().set(COOKIES[kind], token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(),
    path: '/',
    expires: new Date(exp),
    maxAge: Math.floor(SESSION_DURATION / 1000)
  });
}

function sessionSubject(kind) {
  const token = cookies().get(COOKIES[kind])?.value;

  if (!token) return null;

  const row = getDb().prepare(`
    SELECT subject_id, expires_at
    FROM sessions
    WHERE token_hash=? AND kind=?
  `).get(sha256(token), kind);

  if (!row || row.expires_at < Date.now()) {
    return null;
  }

  return row.subject_id;
}

function destroySession(kind) {
  const token = cookies().get(COOKIES[kind])?.value;

  if (token) {
    getDb().prepare(
      'DELETE FROM sessions WHERE token_hash=? AND kind=?'
    ).run(sha256(token), kind);
  }

  cookies().set(COOKIES[kind], '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(),
    path: '/',
    expires: new Date(0),
    maxAge: 0
  });
}

function requireUser() {
  const id = sessionSubject('user');

  const u = id && getDb().prepare(`
    SELECT id, participant_number, full_name, gmail, is_verified
    FROM users
    WHERE id=?
  `).get(id);

  if (!u || !u.is_verified) {
    throw new HttpError(401, 'Please log in to continue.');
  }

  return u;
}

function requireAdmin() {
  const id = sessionSubject('admin');

  const a = id && getDb().prepare(`
    SELECT id, username
    FROM admins
    WHERE id=?
  `).get(id);

  if (!a) {
    throw new HttpError(401, 'Administrator login required.');
  }

  return a;
}

module.exports = {
  createSession,
  destroySession,
  requireUser,
  requireAdmin
};
