
const { Pool } = require('pg');

// Neon PostgreSQL connection.
function getPool() {
  if (global.__santaPool) return global.__santaPool;

  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is missing. Please configure your Neon connection string.'
    );
  }

  global.__santaPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  global.__santaPool.on('error', (error) => {
    console.error('Unexpected PostgreSQL pool error:', error);
  });

  return global.__santaPool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

INSERT INTO meta(key, value)
VALUES ('participant_counter', 0)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  participant_number INTEGER NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  gmail TEXT NOT NULL UNIQUE,
  gmail_key TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  password_encrypted TEXT,
  password_reset_completed BOOLEAN NOT NULL DEFAULT FALSE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pending_registrations (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  gmail TEXT NOT NULL,
  gmail_key TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  password_encrypted TEXT,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otps (
  id SERIAL PRIMARY KEY,
  registration_reference TEXT NOT NULL UNIQUE,
  pending_id TEXT REFERENCES pending_registrations(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'login')),
  otp_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_sent_at BIGINT NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otps_expires
ON otps(expires_at);

CREATE TABLE IF NOT EXISTS wishlist_items (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_user
ON wishlist_items(user_id);

CREATE TABLE IF NOT EXISTS wishlist_links (
  id SERIAL PRIMARY KEY,
  wishlist_item_id INTEGER NOT NULL REFERENCES wishlist_items(id) ON DELETE CASCADE,
  product_url TEXT NOT NULL,
  product_image TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_links_item
ON wishlist_links(wishlist_item_id);

CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_admin_username_lower
ON admins(LOWER(username));

CREATE TABLE IF NOT EXISTS draws (
  id SERIAL PRIMARY KEY,
  draw_status TEXT NOT NULL CHECK (draw_status IN ('completed', 'cancelled')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_one_completed_draw
ON draws(draw_status)
WHERE draw_status = 'completed';

CREATE TABLE IF NOT EXISTS assignments (
  id SERIAL PRIMARY KEY,
  draw_id INTEGER NOT NULL REFERENCES draws(id) ON DELETE CASCADE,
  giver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  secret_santa_number INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (draw_id, giver_user_id),
  UNIQUE (draw_id, receiver_user_id),
  UNIQUE (draw_id, secret_santa_number),
  CHECK (giver_user_id <> receiver_user_id)
);

CREATE TABLE IF NOT EXISTS email_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id INTEGER NOT NULL UNIQUE REFERENCES assignments(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  email_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (email_status IN ('pending', 'sending', 'sent', 'failed')),
  error_message TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ,
  sending_started_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade an existing email_logs table safely.
ALTER TABLE email_logs
ADD COLUMN IF NOT EXISTS sending_started_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_email_status
ON email_logs(email_status);

CREATE INDEX IF NOT EXISTS idx_email_sending_started
ON email_logs(sending_started_at)
WHERE email_status = 'sending';

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('user', 'admin')),
  subject_id INTEGER NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS setup_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_setup_tokens_user
ON setup_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_setup_tokens_expires
ON setup_tokens(expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user
ON password_reset_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_password_reset_expires
ON password_reset_tokens(expires_at);

CREATE INDEX IF NOT EXISTS idx_sessions_exp
ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start BIGINT NOT NULL
);

-- Enforce a maximum of three wishlist items per participant.
CREATE OR REPLACE FUNCTION enforce_max_wishlist_items()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM id FROM users WHERE id = NEW.user_id FOR UPDATE;

  IF (
    SELECT COUNT(*)
    FROM wishlist_items
    WHERE user_id = NEW.user_id
  ) >= 3 THEN
    RAISE EXCEPTION 'MAX_ITEMS';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_items_max3 ON wishlist_items;

CREATE TRIGGER trg_items_max3
BEFORE INSERT ON wishlist_items
FOR EACH ROW
EXECUTE FUNCTION enforce_max_wishlist_items();

-- Enforce a maximum of three product links per wishlist item.
CREATE OR REPLACE FUNCTION enforce_max_wishlist_links()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM id
  FROM wishlist_items
  WHERE id = NEW.wishlist_item_id
  FOR UPDATE;

  IF (
    SELECT COUNT(*)
    FROM wishlist_links
    WHERE wishlist_item_id = NEW.wishlist_item_id
  ) >= 3 THEN
    RAISE EXCEPTION 'MAX_LINKS';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_links_max3 ON wishlist_links;

CREATE TRIGGER trg_links_max3
BEFORE INSERT ON wishlist_links
FOR EACH ROW
EXECUTE FUNCTION enforce_max_wishlist_links();
`;

async function cleanup(db) {
  const now = Date.now();

  await db.query(
    'DELETE FROM pending_registrations WHERE expires_at < $1',
    [now]
  );

  await db.query(
    'DELETE FROM otps WHERE expires_at < $1',
    [now - 60 * 60 * 1000]
  );

  await db.query(
    'DELETE FROM sessions WHERE expires_at < $1',
    [now]
  );

  await db.query(
    'DELETE FROM setup_tokens WHERE expires_at < $1',
    [now]
  );

  await db.query(
    'DELETE FROM password_reset_tokens WHERE expires_at < $1',
    [now]
  );

  await db.query(
    'DELETE FROM rate_limits WHERE window_start < $1',
    [now - 24 * 60 * 60 * 1000]
  );
}

// Initializes the Neon schema once per running application instance.
async function getDb() {
  const db = getPool();

  if (!global.__santaSchemaPromise) {
    global.__santaSchemaPromise = (async () => {
      await db.query(SCHEMA);

      // Recover only email jobs that have been stuck for at least
      // 30 minutes. draw.js must record sending_started_at when claiming.
      await db.query(`
        UPDATE email_logs
        SET email_status = 'pending',
            sending_started_at = NULL,
            error_message = 'Recovered after an interrupted email attempt.'
        WHERE email_status = 'sending'
          AND sending_started_at IS NOT NULL
          AND sending_started_at < NOW() - INTERVAL '30 minutes'
      `);

      await cleanup(db);

      console.log('Santa PostgreSQL database initialized.');
    })().catch((error) => {
      global.__santaSchemaPromise = null;
      throw error;
    });
  }

  await global.__santaSchemaPromise;

  return db;
}

async function initDb() {
  await getDb();
}

async function drawCompleted() {
  const db = await getDb();

  const result = await db.query(
    "SELECT 1 FROM draws WHERE draw_status = 'completed' LIMIT 1"
  );

  return result.rowCount > 0;
}

// Participant numbers are not reused after deletions.
async function nextParticipantNumber(db) {
  const result = await db.query(
    `UPDATE meta
     SET value = value + 1
     WHERE key = 'participant_counter'
     RETURNING value`
  );

  if (!result.rowCount) {
    throw new Error('Participant counter could not be updated.');
  }

  return result.rows[0].value;
}

async function withTransaction(callback) {
  const db = await getDb();
  const client = await db.connect();

  try {
    await client.query('BEGIN');

    const result = await callback(client);

    await client.query('COMMIT');

    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Database rollback failed:', rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  SCHEMA,
  getDb,
  initDb,
  drawCompleted,
  nextParticipantNumber,
  withTransaction,
};
