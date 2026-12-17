const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { openDatabase } = require('../server/db');
const { seedProducts } = require('../server/seed');
const { createApp } = require('../server/app');

const FRONTEND_ORIGIN = 'https://threadline.netlify.app';
const TEST_DATABASE_URL = process.env.DATABASE_URL;
let db;
let apiOnly;

before(async () => {
  db = await openDatabase(TEST_DATABASE_URL);
  await db.run(
    'TRUNCATE users, products, product_variants, cart_items, orders, order_items RESTART IDENTITY CASCADE'
  );
  await seedProducts(db);
  apiOnly = createApp({
    db,
    jwtSecret: 'test-secret',
    serveFrontend: false,
    corsOrigins: [FRONTEND_ORIGIN],
  });
});

after(() => db.close());

test('API allows CORS only for configured frontend origins', async () => {
  const allowed = await request(apiOnly).get('/api/products').set('Origin', FRONTEND_ORIGIN);
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers['access-control-allow-origin'], FRONTEND_ORIGIN);

  const other = await request(apiOnly).get('/api/products').set('Origin', 'https://evil.example.com');
  assert.equal(other.headers['access-control-allow-origin'], undefined);
});

test('CORS preflight for an allowed origin returns 204 with auth header allowed', async () => {
  const res = await request(apiOnly)
    .options('/api/cart')
    .set('Origin', FRONTEND_ORIGIN)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'authorization,content-type');
  assert.equal(res.status, 204);
  assert.match(res.headers['access-control-allow-headers'], /Authorization/);
});

test('API-only mode does not serve the frontend, but exposes health', async () => {
  const page = await request(apiOnly).get('/');
  assert.equal(page.status, 404);
  assert.equal(page.body.error, 'Not found.');

  const health = await request(apiOnly).get('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { ok: true });
});
