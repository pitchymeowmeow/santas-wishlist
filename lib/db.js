
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'santa.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT OR IGNORE INTO meta(key, value) VALUES ('participant_counter', 0);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_number INTEGER NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  gmail TEXT NOT NULL UNIQUE,
  gmail_key TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  password_reset_completed INTEGER NOT NULL DEFAULT 0 CHECK (password_reset_completed IN (0,1)),
  is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pending_registrations (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  gmail TEXT NOT NULL,
  gmail_key TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_reference TEXT NOT NULL UNIQUE,
  pending_id TEXT REFERENCES pending_registrations(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('register','login')),
  otp_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  last_sent_at INTEGER NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_otps_expires ON otps(expires_at);

CREATE TABLE IF NOT EXISTS wishlist_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_items_user ON wishlist_items(user_id);

CREATE TABLE IF NOT EXISTS wishlist_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wishlist_item_id INTEGER NOT NULL REFERENCES wishlist_items(id) ON DELETE CASCADE,
  product_url TEXT NOT NULL,
  product_image TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_links_item ON wishlist_links(wishlist_item_id);

CREATE TRIGGER IF NOT EXISTS trg_items_max3 BEFORE INSERT ON wishlist_items
WHEN (SELECT COUNT(*) FROM wishlist_items WHERE user_id = NEW.user_id) >= 3
BEGIN SELECT RAISE(ABORT, 'MAX_ITEMS'); END;

CREATE TRIGGER IF NOT EXISTS trg_links_max3 BEFORE INSERT ON wishlist_links
WHEN (SELECT COUNT(*) FROM wishlist_links WHERE wishlist_item_id = NEW.wishlist_item_id) >= 3
BEGIN SELECT RAISE(ABORT, 'MAX_LINKS'); END;

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS draws (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  draw_status TEXT NOT NULL CHECK (draw_status IN ('completed','cancelled')),
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_completed_draw ON draws(draw_status) WHERE draw_status = 'completed';

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  draw_id INTEGER NOT NULL REFERENCES draws(id) ON DELETE CASCADE,
  giver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  secret_santa_number INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (draw_id, giver_user_id),
  UNIQUE (draw_id, receiver_user_id),
  UNIQUE (draw_id, secret_santa_number),
  CHECK (giver_user_id <> receiver_user_id)
);

CREATE TABLE IF NOT EXISTS email_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id INTEGER NOT NULL UNIQUE REFERENCES assignments(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending','sending','sent','failed')),
  error_message TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_email_status ON email_logs(email_status);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('user','admin')),
  subject_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS setup_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_setup_tokens_user ON setup_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_setup_tokens_expires ON setup_tokens(expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user
ON password_reset_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_password_reset_expires
ON password_reset_tokens(expires_at);


CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
`;

// Safely add columns to databases created with an older schema.
function ensureColumn(db, table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((col) => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function migrate(db) {
  ensureColumn(db, 'users', 'password_hash', 'TEXT');
  ensureColumn(db, 'users', 'password_encrypted', 'TEXT');
  ensureColumn(db, 'users', 'password_reset_completed', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn(db, 'pending_registrations', 'password_hash', 'TEXT');
  ensureColumn(db, 'pending_registrations', 'password_encrypted', 'TEXT');
  
  ensureColumn(db, 'wishlist_items', 'description', 'TEXT');
}

function cleanup(db) {
  const now = Date.now();
  db.prepare('DELETE FROM pending_registrations WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM otps WHERE expires_at < ?').run(now - 60 * 60 * 1000);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM setup_tokens WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM password_reset_tokens WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM rate_limits WHERE window_start < ?').run(now - 24 * 60 * 60 * 1000);
}

function getDb() {
  if (global.__santaDb) return global.__santaDb;

  const Database = require('better-sqlite3');
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  const db = new Database(DB_PATH);
  console.log('Santa database location:', DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  db.exec(SCHEMA);
  migrate(db);

  console.log(
  'Wishlist columns:',
  db.prepare('PRAGMA table_info(wishlist_items)').all().map((col) => col.name)
);

  // Recover email jobs interrupted by a crash.
  db.prepare("UPDATE email_logs SET email_status='pending' WHERE email_status='sending'").run();

  cleanup(db);

  const timer = setInterval(() => {
    try {
      cleanup(db);
    } catch (e) {
      console.error('cleanup failed', e);
    }
  }, 10 * 60 * 1000);

  if (timer.unref) timer.unref();

  global.__santaDb = db;
  return db;
}

const drawCompleted = () =>
  !!getDb().prepare("SELECT 1 FROM draws WHERE draw_status='completed'").get();

// Participant numbers are not reused after deletions.
function nextParticipantNumber(db) {
  db.prepare("UPDATE meta SET value = value + 1 WHERE key='participant_counter'").run();
  return db.prepare("SELECT value FROM meta WHERE key='participant_counter'").get().value;
}

module.exports = {
  SCHEMA,
  getDb,
  drawCompleted,
  nextParticipantNumber,
  DB_PATH
};
