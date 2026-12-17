const express = require('express');

const MAX_QTY_PER_LINE = 10;
// Amounts are in paise (1 INR = 100 paise).
const FREE_SHIPPING_THRESHOLD = 1999 * 100;
const SHIPPING_FEE = 99 * 100;

function computeTotals(subtotalCents) {
  const shippingCents = subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
}

async function loadCart(db, userId) {
  const rows = await db.all(
    `SELECT ci.id, ci.quantity, v.id AS variant_id, v.size, v.stock,
            p.id AS product_id, p.slug, p.name, p.price_cents, p.color_hex
     FROM cart_items ci
     JOIN product_variants v ON v.id = ci.variant_id
     JOIN products p ON p.id = v.product_id
     WHERE ci.user_id = $1
     ORDER BY ci.id`,
    [userId]
  );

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

  const getVariant = (id) => db.get('SELECT id, stock FROM product_variants WHERE id = $1', [id]);
  const getItem = (id, userId) =>
    db.get('SELECT * FROM cart_items WHERE id = $1 AND user_id = $2', [id, userId]);
  const getItemByVariant = (userId, variantId) =>
    db.get('SELECT * FROM cart_items WHERE user_id = $1 AND variant_id = $2', [userId, variantId]);
  const insertItem = (userId, variantId, quantity) =>
    db.run('INSERT INTO cart_items (user_id, variant_id, quantity) VALUES ($1, $2, $3)', [userId, variantId, quantity]);
  const updateItem = (quantity, id) =>
    db.run('UPDATE cart_items SET quantity = $1 WHERE id = $2', [quantity, id]);
  const deleteItem = (id) => db.run('DELETE FROM cart_items WHERE id = $1', [id]);

  router.get('/', async (req, res) => {
    res.json(await loadCart(db, req.user.id));
  });

  router.post('/items', async (req, res) => {
    const variantId = Number(req.body?.variantId);
    const quantity = parseQuantity(req.body?.quantity);
    if (!Number.isInteger(variantId) || quantity === null) {
      return res.status(400).json({ error: `Quantity must be between 1 and ${MAX_QTY_PER_LINE}.` });
    }

    const variant = await getVariant(variantId);
    if (!variant) return res.status(404).json({ error: 'That size is not available.' });

    const existing = await getItemByVariant(req.user.id, variantId);
    const newQty = (existing?.quantity ?? 0) + quantity;
    if (newQty > variant.stock) {
      return res.status(409).json({ error: `Only ${variant.stock} left in stock for this size.` });
    }
    if (newQty > MAX_QTY_PER_LINE) {
      return res.status(409).json({ error: `You can add at most ${MAX_QTY_PER_LINE} of one item.` });
    }

    if (existing) {
      await updateItem(newQty, existing.id);
    } else {
      await insertItem(req.user.id, variantId, quantity);
    }
    res.status(201).json(await loadCart(db, req.user.id));
  });

  router.patch('/items/:id', async (req, res) => {
    const item = await getItem(Number(req.params.id), req.user.id);
    if (!item) return res.status(404).json({ error: 'Cart item not found.' });

    const quantity = parseQuantity(req.body?.quantity);
    if (quantity === null) {
      return res.status(400).json({ error: `Quantity must be between 1 and ${MAX_QTY_PER_LINE}.` });
    }
    const variant = await getVariant(item.variant_id);
    if (quantity > variant.stock) {
      return res.status(409).json({ error: `Only ${variant.stock} left in stock for this size.` });
    }

    await updateItem(quantity, item.id);
    res.json(await loadCart(db, req.user.id));
  });

  router.delete('/items/:id', async (req, res) => {
    const item = await getItem(Number(req.params.id), req.user.id);
    if (!item) return res.status(404).json({ error: 'Cart item not found.' });
    await deleteItem(item.id);
    res.json(await loadCart(db, req.user.id));
  });

  return router;
}

module.exports = { createCartRouter, loadCart, computeTotals, toRupees, MAX_QTY_PER_LINE };
