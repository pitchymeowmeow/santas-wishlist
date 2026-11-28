require('./load-env');
const { getDb, DB_PATH } = require('../lib/db');
getDb();
console.log(`SQLite database ready at ${DB_PATH}`);
