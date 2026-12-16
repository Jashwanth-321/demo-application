const express = require('express');

const MAX_QTY_PER_LINE = 10;
// Amounts are in paise (1 INR = 100 paise).
const FREE_SHIPPING_THRESHOLD = 1999 * 100;
const SHIPPING_FEE = 99 * 100;

function computeTotals(subtotalCents) {
  const shippingCents = subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
}

function loadCart(db, userId) {
  const rows = db
    .prepare(
      `SELECT ci.id, ci.quantity, v.id AS variant_id, v.size, v.stock,
              p.id AS product_id, p.slug, p.name, p.price_cents, p.color_hex
       FROM cart_items ci
       JOIN product_variants v ON v.id = ci.variant_id
       JOIN products p ON p.id = v.product_id
       WHERE ci.user_id = ?
       ORDER BY ci.id`
    )
    .all(userId);

  const items = rows.map((r) => ({
    id: r.id,
    quantity: r.quantity,
    variantId: r.variant_id,
    size: r.size,
    stock: r.stock,
    productId: r.product_id,
    slug: r.slug,
    name: r.name,
    colorHex: r.color_hex,
    unitPrice: r.price_cents / 100,
    lineTotal: (r.price_cents * r.quantity) / 100,
  }));
  const subtotalCents = rows.reduce((sum, r) => sum + r.price_cents * r.quantity, 0);
  return { items, ...toRupees(computeTotals(subtotalCents)) };
}

function toRupees({ subtotalCents, shippingCents, totalCents }) {
  return { subtotal: subtotalCents / 100, shipping: shippingCents / 100, total: totalCents / 100 };
}

function parseQuantity(value) {
  const qty = Number(value ?? 1);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) return null;
  return qty;
}

function createCartRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  const getVariant = db.prepare('SELECT id, stock FROM product_variants WHERE id = ?');
  const getItem = db.prepare('SELECT * FROM cart_items WHERE id = ? AND user_id = ?');
  const getItemByVariant = db.prepare('SELECT * FROM cart_items WHERE user_id = ? AND variant_id = ?');
  const insertItem = db.prepare('INSERT INTO cart_items (user_id, variant_id, quantity) VALUES (?, ?, ?)');
  const updateItem = db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?');
  const deleteItem = db.prepare('DELETE FROM cart_items WHERE id = ?');

  router.get('/', (req, res) => {
    res.json(loadCart(db, req.user.id));
  });

  router.post('/items', (req, res) => {
    const variantId = Number(req.body?.variantId);
    const quantity = parseQuantity(req.body?.quantity);
    if (!Number.isInteger(variantId) || quantity === null) {
      return res.status(400).json({ error: `Quantity must be between 1 and ${MAX_QTY_PER_LINE}.` });
    }

    const variant = getVariant.get(variantId);
    if (!variant) return res.status(404).json({ error: 'That size is not available.' });

    const existing = getItemByVariant.get(req.user.id, variantId);
    const newQty = (existing?.quantity ?? 0) + quantity;
    if (newQty > variant.stock) {
      return res.status(409).json({ error: `Only ${variant.stock} left in stock for this size.` });
    }
    if (newQty > MAX_QTY_PER_LINE) {
      return res.status(409).json({ error: `You can add at most ${MAX_QTY_PER_LINE} of one item.` });
    }

    if (existing) {
      updateItem.run(newQty, existing.id);
    } else {
      insertItem.run(req.user.id, variantId, quantity);
    }
    res.status(201).json(loadCart(db, req.user.id));
  });

  router.patch('/items/:id', (req, res) => {
    const item = getItem.get(Number(req.params.id), req.user.id);
    if (!item) return res.status(404).json({ error: 'Cart item not found.' });

    const quantity = parseQuantity(req.body?.quantity);
    if (quantity === null) {
      return res.status(400).json({ error: `Quantity must be between 1 and ${MAX_QTY_PER_LINE}.` });
    }
    const variant = getVariant.get(item.variant_id);
    if (quantity > variant.stock) {
      return res.status(409).json({ error: `Only ${variant.stock} left in stock for this size.` });
    }

    updateItem.run(quantity, item.id);
    res.json(loadCart(db, req.user.id));
  });

  router.delete('/items/:id', (req, res) => {
    const item = getItem.get(Number(req.params.id), req.user.id);
    if (!item) return res.status(404).json({ error: 'Cart item not found.' });
    deleteItem.run(item.id);
    res.json(loadCart(db, req.user.id));
  });

  return router;
}

module.exports = { createCartRouter, loadCart, computeTotals, toRupees, MAX_QTY_PER_LINE };
