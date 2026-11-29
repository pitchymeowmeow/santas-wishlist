
require('./load-env');

const bcrypt = require('bcryptjs');
const { getDb } = require('../lib/db');

async function main() {
  const username = (
    process.argv[2] ||
    process.env.ADMIN_USERNAME ||
    ''
  ).trim();

  const password =
    process.argv[3] ||
    process.env.ADMIN_PASSWORD ||
    '';

  if (!username || password.length < 10) {
    console.error(
      'Provide a username and a password of at least 10 characters.'
    );
    process.exitCode = 1;
    return;
  }

  const db = await getDb();
  const hash = await bcrypt.hash(password, 12);

  const existing = await db.query(
    `SELECT id
     FROM admins
     WHERE LOWER(username) = LOWER($1)
     LIMIT 1`,
    [username]
  );

  if (existing.rowCount) {
    await db.query(
      `UPDATE admins
       SET password_hash = $1
       WHERE id = $2`,
      [hash, existing.rows[0].id]
    );

    console.log(`Updated password for admin "${username}".`);
  } else {
    await db.query(
      `INSERT INTO admins (username, password_hash)
       VALUES ($1, $2)`,
      [username, hash]
    );

    console.log(`Created admin "${username}".`);
  }

  await db.end?.();
}

main().catch((error) => {
  console.error('Could not create admin:', error.message);
  process.exitCode = 1;
});
