
import bcrypt from 'bcryptjs';
import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { validateName } from '@/lib/validation';
import { rateLimit, clientIp } from '@/lib/security';
import { createSession } from '@/lib/auth';

let dummyHash;

async function getDummyHash() {
  if (!dummyHash) {
    dummyHash = await bcrypt.hash('not-a-real-password', 12);
  }

  return dummyHash;
}

export const POST = route(async (request) => {
  const { fullName, password } = await readBody(request);

  const n = validateName(fullName);
  const passwordValue =
    typeof password === 'string' ? password : '';

  if (n.error || !passwordValue || passwordValue.length > 128) {
    return fail(
      'Enter your registered full name and password.',
      422
    );
  }

  limit(
    await rateLimit(`login:ip:${clientIp(request)}`, 30, 15 * 60e3),
    'login attempts'
  );

  limit(
    await rateLimit(`login:name:${n.key}`, 6, 15 * 60e3),
    'login attempts for this account'
  );

  const db = await getDb();

  const result = await db.query(
    `SELECT id, password_hash, is_verified
     FROM users
     WHERE name_key = $1
     LIMIT 1`,
    [n.key]
  );

  const user = result.rows[0];

  // Use a dummy hash when the account does not exist to reduce
  // timing differences between existing and nonexistent accounts.
  const hash = user?.password_hash || await getDummyHash();

  const passwordMatches = await bcrypt.compare(
    passwordValue,
    hash
  );

  if (!user || !user.password_hash || !passwordMatches) {
    return fail('Incorrect name or password.', 401);
  }

  if (!user.is_verified) {
    return fail(
      'Your Gmail has not been verified yet. Please contact the administrator.',
      403
    );
  }

  await createSession('user', user.id);

  return json({
    ok: true,
    redirect: '/dashboard'
  });
});
