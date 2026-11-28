import bcrypt from 'bcryptjs';
import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { rateLimit, clientIp } from '@/lib/security';
import { createSession } from '@/lib/auth';

let dummyHash; // equalises timing for unknown usernames
const getDummy = () => (dummyHash ||= bcrypt.hashSync('not-a-real-password', 12));

export const POST = route(async (request) => {
  const { username, password } = await readBody(request);
  const name = String(username || '').trim().slice(0, 120);
  if (!name || !password) return fail('Enter your username and password.', 422);
  limit(rateLimit(`admin:ip:${clientIp(request)}`, 20, 15 * 60e3), 'login attempts');
  limit(rateLimit(`admin:user:${name.toLowerCase()}`, 6, 15 * 60e3), 'login attempts');
  const admin = getDb().prepare('SELECT id, password_hash FROM admins WHERE username=?').get(name);
  const ok = await bcrypt.compare(String(password), admin ? admin.password_hash : getDummy());
  if (!admin || !ok) return fail('Incorrect username or password.', 401);
  createSession('admin', admin.id);
  return json({ ok: true });
});
