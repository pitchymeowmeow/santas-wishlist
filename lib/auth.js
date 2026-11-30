
const { cookies } = require('next/headers');
const { getDb } = require('./db');
const { randomToken, sha256 } = require('./security');
const { HttpError } = require('./http');

const COOKIES = {
  user: 'sw_session',
  admin: 'sw_admin',
};

// Both participant and admin sessions last 30 days.
const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000;

const secure = () =>
  process.env.NODE_ENV === 'production' &&
  process.env.COOKIE_SECURE !== 'false';

async function createSession(kind, subjectId) {
  if (!COOKIES[kind]) {
    throw new Error('Invalid session type.');
  }

  const db = await getDb();
  const token = randomToken(32);
  const exp = Date.now() + SESSION_DURATION;

  // Create a new session without destroying the other portal's session.
  await db.query(
    `INSERT INTO sessions (token_hash, kind, subject_id, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [sha256(token), kind, subjectId, exp]
  );

  cookies().set(COOKIES[kind], token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(),
    path: '/',
    expires: new Date(exp),
    maxAge: Math.floor(SESSION_DURATION / 1000),
  });
}

async function sessionSubject(kind) {
  if (!COOKIES[kind]) return null;

  const token = cookies().get(COOKIES[kind])?.value;

  if (!token) return null;

  const db = await getDb();

  const result = await db.query(
    `SELECT subject_id, expires_at
     FROM sessions
     WHERE token_hash = $1 AND kind = $2`,
    [sha256(token), kind]
  );

  const row = result.rows[0];

  if (!row || Number(row.expires_at) < Date.now()) {
    return null;
  }

  return row.subject_id;
}

async function destroySession(kind) {
  if (!COOKIES[kind]) {
    throw new Error('Invalid session type.');
  }

  const token = cookies().get(COOKIES[kind])?.value;

  if (token) {
    const db = await getDb();

    await db.query(
      'DELETE FROM sessions WHERE token_hash = $1 AND kind = $2',
      [sha256(token), kind]
    );
  }

  cookies().set(COOKIES[kind], '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(),
    path: '/',
    expires: new Date(0),
    maxAge: 0,
  });
}

async function requireUser() {
  const id = await sessionSubject('user');
  const db = await getDb();

  const result = id
    ? await db.query(
        `SELECT id, participant_number, full_name, gmail, is_verified
         FROM users
         WHERE id = $1`,
        [id]
      )
    : { rows: [] };

  const user = result.rows[0];

  if (!user || !user.is_verified) {
    throw new HttpError(401, 'Please log in to continue.');
  }

  return user;
}

async function requireAdmin() {
  const id = await sessionSubject('admin');
  const db = await getDb();

  const result = id
    ? await db.query(
        `SELECT id, username
         FROM admins
         WHERE id = $1`,
        [id]
      )
    : { rows: [] };

  const admin = result.rows[0];

  if (!admin) {
    throw new HttpError(401, 'Administrator login required.');
  }

  return admin;
}

module.exports = {
  createSession,
  destroySession,
  requireUser,
  requireAdmin,
};
