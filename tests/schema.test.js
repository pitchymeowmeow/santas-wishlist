// Exercises the real schema (constraints, triggers) using Node's built-in SQLite.
const test = require('node:test');
const assert = require('node:assert');
const { DatabaseSync } = require('node:sqlite');
const { SCHEMA } = require('../lib/db');

function fresh() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON'); db.exec(SCHEMA);
  const add = (n, name, mail) => db.prepare('INSERT INTO users(participant_number,full_name,name_key,gmail,gmail_key,is_verified) VALUES (?,?,?,?,?,1)').run(n, name, name.toLowerCase(), mail, mail);
  return { db, add };
}

test('unique name / gmail / participant number enforced by the database', () => {
  const { add } = fresh();
  add(1, 'John Doe', 'john@gmail.com');
  assert.throws(() => add(2, 'John Doe', 'other@gmail.com'), /name_key/);
  assert.throws(() => add(2, 'Jane Doe', 'john@gmail.com'), /gmail/);
  assert.throws(() => add(1, 'Jane Doe', 'jane@gmail.com'), /participant_number/);
});

test('max 3 wishlist items and 3 links per item at the database level', () => {
  const { db, add } = fresh(); add(1, 'John Doe', 'john@gmail.com');
  for (let i = 0; i < 3; i++) db.prepare('INSERT INTO wishlist_items(user_id,item_name) VALUES (1,?)').run('i' + i);
  assert.throws(() => db.prepare("INSERT INTO wishlist_items(user_id,item_name) VALUES (1,'x')").run(), /MAX_ITEMS/);
  for (let i = 0; i < 3; i++) db.prepare('INSERT INTO wishlist_links(wishlist_item_id,product_url) VALUES (1,?)').run('https://a.com/' + i);
  assert.throws(() => db.prepare("INSERT INTO wishlist_links(wishlist_item_id,product_url) VALUES (1,'https://a.com/4')").run(), /MAX_LINKS/);
});

test('assignments: no self-assignment, one giver/receiver per draw, only one completed draw', () => {
  const { db, add } = fresh(); add(1, 'A One', 'a@gmail.com'); add(2, 'B Two', 'b@gmail.com'); add(3, 'C Three', 'c@gmail.com');
  db.prepare("INSERT INTO draws(draw_status) VALUES ('completed')").run();
  const ins = (g, r, n) => db.prepare('INSERT INTO assignments(draw_id,giver_user_id,receiver_user_id,secret_santa_number) VALUES (1,?,?,?)').run(g, r, n);
  assert.throws(() => ins(1, 1, 111111), /CHECK/);
  ins(1, 2, 111111);
  assert.throws(() => ins(1, 3, 222222), /UNIQUE/); // giver 1 already has a recipient
  assert.throws(() => ins(3, 2, 222222), /UNIQUE/); // receiver 2 already has a giver
  assert.throws(() => db.prepare("INSERT INTO draws(draw_status) VALUES ('completed')").run(), /UNIQUE/);
  db.prepare("UPDATE draws SET draw_status='cancelled'").run();
  db.prepare("INSERT INTO draws(draw_status) VALUES ('completed')").run(); // allowed after reset
});

test('deleting a participant cascades but never renumbers others', () => {
  const { db, add } = fresh(); add(1, 'A One', 'a@gmail.com'); add(2, 'B Two', 'b@gmail.com'); add(3, 'C Three', 'c@gmail.com');
  db.prepare("INSERT INTO wishlist_items(user_id,item_name) VALUES (2,'x')").run();
  db.prepare('DELETE FROM users WHERE id=2').run();
  assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM wishlist_items').get().c, 0);
  assert.deepStrictEqual(db.prepare('SELECT participant_number n FROM users ORDER BY id').all().map((r) => r.n), [1, 3]);
});
