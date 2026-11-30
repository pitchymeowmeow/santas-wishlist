
require('./load-env');

const { initDb, getDb } = require('../lib/db');

async function main() {
  await initDb();

  const db = await getDb();

  const result = await db.query(
    'SELECT current_database() AS database_name, version() AS version'
  );

  console.log('Neon PostgreSQL database is ready.');
  console.log(`Database: ${result.rows[0].database_name}`);
  console.log(`PostgreSQL: ${result.rows[0].version}`);
}

main().catch((error) => {
  console.error('Database initialization failed:', error.message);
  process.exitCode = 1;
});
