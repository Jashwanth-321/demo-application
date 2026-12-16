const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { openDatabase } = require('../server/db');
const { seedProducts } = require('../server/seed');
const { createApp } = require('../server/app');

let db;
let app;

before(() => {
  db = openDatabase(':memory:');
  seedProducts(db);
  app = createApp({ db, jwtSecret: 'test-secret' });
});

after(() => db.close());

async function registerUser(email = 'shopper@example.com') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test Shopper', email, password: 'password123' });
  assert.equal(res.status, 201);
  return res.body.token;
}

function firstVariant(slug) {
  const product = db.prepare('SELECT id FROM products WHERE slug = ?').get(slug);
  return db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY id LIMIT 1').get(product.id);
}

test('register then login issues a token; duplicate email is rejected', async () => {
  await registerUser('login-test@example.com');

  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: 'login-test@example.com', password: 'password123' });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);

  const bad = await request(app)
    .post('/api/auth/login')
    .send({ email: 'login-test@example.com', password: 'wrong-password' });
  assert.equal(bad.status, 401);

  const dup = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Again', email: 'LOGIN-TEST@example.com', password: 'password123' });
  assert.equal(dup.status, 409);
});

test('product listing filters by category and detail includes sizes', async () => {
  const res = await request(app).get('/api/products?category=kids');
  assert.equal(res.status, 200);
  assert.ok(res.body.products.length > 0);
  assert.ok(res.body.products.every((p) => p.category === 'kids'));

  const detail = await request(app).get(`/api/products/${res.body.products[0].slug}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.body.product.variants.length > 0);

  const missing = await request(app).get('/api/products/does-not-exist');
  assert.equal(missing.status, 404);
});

test('cart requires authentication', async () => {
  const res = await request(app).get('/api/cart');
  assert.equal(res.status, 401);
});

test('cart enforces available stock', async () => {
  const token = await registerUser('stock-test@example.com');
  const variant = firstVariant('essential-crew-tee');
  db.prepare('UPDATE product_variants SET stock = 2 WHERE id = ?').run(variant.id);

  const over = await request(app)
    .post('/api/cart/items')
    .set('Authorization', `Bearer ${token}`)
    .send({ variantId: variant.id, quantity: 3 });
  assert.equal(over.status, 409);

  const ok = await request(app)
    .post('/api/cart/items')
    .set('Authorization', `Bearer ${token}`)
    .send({ variantId: variant.id, quantity: 2 });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.items[0].quantity, 2);
});

test('checkout creates an order, decrements stock and clears the cart', async () => {
  const token = await registerUser('checkout-test@example.com');
  const variant = firstVariant('floral-midi-dress');
  db.prepare('UPDATE product_variants SET stock = 5 WHERE id = ?').run(variant.id);

  await request(app)
    .post('/api/cart/items')
    .set('Authorization', `Bearer ${token}`)
    .send({ variantId: variant.id, quantity: 2 });

  const res = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({ shippingName: 'Test Shopper', shippingAddress: '12 Example Street, Bengaluru 560001' });
  assert.equal(res.status, 201);
  assert.equal(res.body.order.items[0].quantity, 2);
  assert.equal(res.body.order.total, 2799 * 2);
  assert.equal(res.body.order.shipping, 0);

  const stock = db.prepare('SELECT stock FROM product_variants WHERE id = ?').get(variant.id).stock;
  assert.equal(stock, 3);

  const cart = await request(app).get('/api/cart').set('Authorization', `Bearer ${token}`);
  assert.equal(cart.body.items.length, 0);
});

test('checkout with an empty cart is rejected', async () => {
  const token = await registerUser('empty-cart@example.com');
  const res = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({ shippingName: 'Empty Cart', shippingAddress: '12 Example Street, Bengaluru 560001' });
  assert.equal(res.status, 400);
});
