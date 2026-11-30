
import bcrypt from 'bcryptjs';
import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { rateLimit, clientIp } from '@/lib/security';
import { createSession } from '@/lib/auth';

let dummyHash;

// Equalises password-check timing for unknown usernames.
const getDummy = () =>
  (dummyHash ||= bcrypt.hashSync('not-a-real-password', 12));

export const POST = route(async (request) => {
  const { username, password } = await readBody(request);

  const name = String(username || '').trim().slice(0, 120);

  if (!name || !password) {
    return fail('Enter your username and password.', 422);
  }

  limit(
    await rateLimit(`admin:ip:${clientIp(request)}`, 20, 15 * 60e3),
    'login attempts'
  );

  limit(
    await rateLimit(`admin:user:${name.toLowerCase()}`, 6, 15 * 60e3),
    'login attempts'
  );

  const db = await getDb();

  const result = await db.query(
    `SELECT id, password_hash
     FROM admins
     WHERE LOWER(username) = LOWER($1)
     LIMIT 1`,
    [name]
  );

  const admin = result.rows[0];

  const ok = await bcrypt.compare(
    String(password),
    admin ? admin.password_hash : getDummy()
  );

  if (!admin || !ok) {
    return fail('Incorrect username or password.', 401);
  }

  await createSession('admin', admin.id);

  return json({ ok: true });
});
