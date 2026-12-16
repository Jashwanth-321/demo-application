const crypto = require('crypto');
const { openDatabase, DEFAULT_DB_FILE } = require('./db');
const { seedProducts } = require('./seed');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_PATH || DEFAULT_DB_FILE;
const SERVE_FRONTEND = process.env.SERVE_FRONTEND !== 'false';
const CORS_ORIGINS = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET not set; using a random secret. Sessions will reset on restart.');
}

const db = openDatabase(DB_FILE);
if (seedProducts(db)) {
  console.log('Seeded sample catalogue.');
}

const app = createApp({ db, jwtSecret, serveFrontend: SERVE_FRONTEND, corsOrigins: CORS_ORIGINS });
const server = app.listen(PORT, () => {
  console.log(`Clothing store running at http://localhost:${PORT}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
