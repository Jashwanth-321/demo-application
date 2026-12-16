const path = require('path');
const express = require('express');
const { createAuth } = require('./routes-auth');
const { createProductsRouter } = require('./routes-products');
const { createCartRouter } = require('./routes-cart');
const { createOrdersRouter } = require('./routes-orders');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Allows cross-origin calls from the separately hosted frontend. Auth uses a bearer
// token header (no cookies), so only the listed origins are reflected back.
function corsMiddleware(allowedOrigins) {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (!origin || !allowedOrigins.includes(origin)) return next();
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  };
}

function createApp({ db, jwtSecret, serveFrontend = true, corsOrigins = [] }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(corsMiddleware(corsOrigins));
  app.use(express.json({ limit: '100kb' }));
  if (serveFrontend) app.use(express.static(PUBLIC_DIR));

  const { router: authRouter, requireAuth } = createAuth(db, jwtSecret);

  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/products', createProductsRouter(db));
  app.use('/api/cart', createCartRouter(db, requireAuth));
  app.use('/api/orders', createOrdersRouter(db, requireAuth));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  // Unknown non-API routes: the 404 page when serving the frontend, JSON otherwise.
  app.use((req, res) => {
    if (!serveFrontend) return res.status(404).json({ error: 'Not found.' });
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
