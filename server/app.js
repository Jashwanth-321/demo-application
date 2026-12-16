const path = require('path');
const express = require('express');
const { createAuth } = require('./routes-auth');
const { createProductsRouter } = require('./routes-products');
const { createCartRouter } = require('./routes-cart');
const { createOrdersRouter } = require('./routes-orders');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function createApp({ db, jwtSecret }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(PUBLIC_DIR));

  const { router: authRouter, requireAuth } = createAuth(db, jwtSecret);

  app.use('/api/auth', authRouter);
  app.use('/api/products', createProductsRouter(db));
  app.use('/api/cart', createCartRouter(db, requireAuth));
  app.use('/api/orders', createOrdersRouter(db, requireAuth));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  // Serve the SPA-less multi-page frontend; unknown non-API routes get the 404 page.
  app.use((req, res) => {
    res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON body.' });
    }
    console.error(err);
    res.status(err.status || 500).json({ error: 'Something went wrong. Please try again.' });
  });

  return app;
}

module.exports = { createApp };
