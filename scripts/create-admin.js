require('./load-env');
// Usage: ADMIN_USERNAME=santa ADMIN_PASSWORD='a-long-passphrase' npm run create-admin
//    or: node scripts/create-admin.js santa 'a-long-passphrase'
const bcrypt = require('bcryptjs');
const { getDb } = require('../lib/db');

const username = (process.argv[2] || process.env.ADMIN_USERNAME || '').trim();
const password = process.argv[3] || process.env.ADMIN_PASSWORD || '';
if (!username || password.length < 10) {
  console.error('Provide a username and a password of at least 10 characters.');
  process.exit(1);
}
const db = getDb();
const hash = bcrypt.hashSync(password, 12);
const existing = db.prepare('SELECT id FROM admins WHERE username=?').get(username);
if (existing) { db.prepare('UPDATE admins SET password_hash=? WHERE id=?').run(hash, existing.id); console.log(`Updated password for admin "${username}".`); }
else { db.prepare('INSERT INTO admins(username,password_hash) VALUES (?,?)').run(username, hash); console.log(`Created admin "${username}".`); }
