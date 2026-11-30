// Runs the exact SQL used by the admin API against the real schema.
const test = require('node:test');
const assert = require('node:assert');
const { DatabaseSync } = require('node:sqlite');
const { SCHEMA } = require('../lib/db');

test('admin stats, participant list (filters/sort/search) and draw results queries', () => {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON'); db.exec(SCHEMA);
  const add = (n, name, mail, ver) => db.prepare('INSERT INTO users(participant_number,full_name,name_key,gmail,gmail_key,is_verified) VALUES (?,?,?,?,?,?)').run(n, name, name.toLowerCase(), mail, mail, ver);
  add(1, 'John Doe', 'john@gmail.com', 1); add(2, 'jane smith', 'jane@gmail.com', 1); add(3, 'Alex Cruz', 'alex@gmail.com', 0);
  db.prepare("INSERT INTO wishlist_items(user_id,item_name) VALUES (1,'a'),(1,'b'),(2,'c')").run();

  const s = db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(is_verified=1),0) verified, COALESCE(SUM(is_verified=0),0) unverified,
      COALESCE(SUM((SELECT COUNT(*) FROM wishlist_items w WHERE w.user_id=users.id) >= 1),0) completed FROM users`).get();
  assert.deepStrictEqual({ ...s }, { total: 3, verified: 2, unverified: 1, completed: 2 });

  const base = `(SELECT u.id, u.participant_number, u.full_name, u.gmail, u.is_verified, u.created_at,
      (SELECT COUNT(*) FROM wishlist_items w WHERE w.user_id=u.id) AS item_count FROM users u)`;
  const list = (where, order, ...args) => db.prepare(`SELECT * FROM ${base} ${where} ORDER BY ${order}, id ASC LIMIT 10 OFFSET 0`).all(...args).map((r) => r.participant_number);
  assert.deepStrictEqual(list('', 'full_name COLLATE NOCASE'), [3, 2, 1]);
  assert.deepStrictEqual(list('WHERE item_count>=1', 'item_count DESC'), [1, 2]);
  assert.deepStrictEqual(list('WHERE item_count=0', 'participant_number'), [3]);
  assert.deepStrictEqual(list("WHERE (full_name LIKE ? ESCAPE '\\' OR gmail LIKE ? ESCAPE '\\')", 'participant_number', '%JANE%', '%JANE%'), [2]);

  db.prepare("INSERT INTO draws(draw_status) VALUES ('completed')").run();
  db.prepare('INSERT INTO assignments(draw_id,giver_user_id,receiver_user_id,secret_santa_number) VALUES (1,1,2,123456),(1,2,1,654321)').run();
  db.prepare("INSERT INTO email_logs(user_id,assignment_id,recipient_email) VALUES (1,1,'john@gmail.com'),(2,2,'jane@gmail.com')").run();
  const res = db.prepare(`SELECT g.full_name giver, r.full_name receiver, l.email_status FROM assignments a
    JOIN draws d ON d.id=a.draw_id AND d.draw_status='completed' JOIN users g ON g.id=a.giver_user_id JOIN users r ON r.id=a.receiver_user_id
    JOIN email_logs l ON l.assignment_id=a.id ORDER BY g.participant_number`).all();
  assert.strictEqual(res.length, 2); assert.strictEqual(res[0].receiver, 'jane smith'); assert.strictEqual(res[0].email_status, 'pending');
});
