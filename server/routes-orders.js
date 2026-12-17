const express = require('express');
const { loadCart, toRupees } = require('./routes-cart');

class CheckoutError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function formatOrder(order, items) {
  return {
    id: order.id,
    status: order.status,
    createdAt: order.created_at,
    shippingName: order.shipping_name,
    shippingAddress: order.shipping_address,
    ...toRupees({
      subtotalCents: order.subtotal_cents,
      shippingCents: order.shipping_cents,
      totalCents: order.total_cents,
    }),
    items: items.map((i) => ({
      productId: i.product_id,
      name: i.product_name,
      size: i.size,
      quantity: i.quantity,
      unitPrice: i.unit_price_cents / 100,
      lineTotal: (i.unit_price_cents * i.quantity) / 100,
    })),
  };
}

function createOrdersRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  const getOrder = (id, userId) =>
    db.get('SELECT * FROM orders WHERE id = $1 AND user_id = $2', [id, userId]);
  const listOrders = async (userId) =>
    db.all('SELECT * FROM orders WHERE user_id = $1 ORDER BY id DESC', [userId]);
  const getOrderItems = (orderId) =>
    db.all('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [orderId]);

  const placeOrder = (user, shippingName, shippingAddress) =>
    db.transaction(async (tx) => {
      const cart = await loadCart(tx, user.id);
      if (cart.items.length === 0) {
        throw new CheckoutError(400, 'Your cart is empty.');
      }

      for (const item of cart.items) {
        const { rowCount } = await tx.run(
          'UPDATE product_variants SET stock = stock - $1 WHERE id = $2 AND stock >= $1',
          [item.quantity, item.variantId]
        );
        if (rowCount === 0) {
          throw new CheckoutError(
            409,
            `Sorry, "${item.name}" (${item.size}) no longer has enough stock. Please update your cart.`
          );
        }
      }

      const subtotalCents = Math.round(cart.subtotal * 100);
      const shippingCents = Math.round(cart.shipping * 100);
      const { rows: [{ id: orderId }] } = await tx.run(
        `INSERT INTO orders (user_id, subtotal_cents, shipping_cents, total_cents, shipping_name, shipping_address)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [user.id, subtotalCents, shippingCents, subtotalCents + shippingCents, shippingName, shippingAddress]
      );

      for (const item of cart.items) {
        await tx.run(
          `INSERT INTO order_items (order_id, product_id, product_name, size, unit_price_cents, quantity)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [orderId, item.productId, item.name, item.size, Math.round(item.unitPrice * 100), item.quantity]
        );
      }
      await tx.run('DELETE FROM cart_items WHERE user_id = $1', [user.id]);
      return orderId;
    });

  router.post('/', async (req, res) => {
    const shippingName = String(req.body?.shippingName ?? '').trim();
    const shippingAddress = String(req.body?.shippingAddress ?? '').trim();
    if (shippingName.length < 2) {
      return res.status(400).json({ error: 'Please enter the recipient name.' });
    }
    if (shippingAddress.length < 10) {
      return res.status(400).json({ error: 'Please enter a complete shipping address.' });
    }

    try {
      const orderId = await placeOrder(req.user, shippingName, shippingAddress);
      const order = await getOrder(orderId, req.user.id);
      res.status(201).json({ order: formatOrder(order, await getOrderItems(orderId)) });
    } catch (err) {
      if (err instanceof CheckoutError) {
        return res.status(err.status).json({ error: err.message });
      }
      throw err;
    }
  });

  router.get('/', async (req, res) => {
    const orders = [];
    for (const o of await listOrders(req.user.id)) {
      orders.push(formatOrder(o, await getOrderItems(o.id)));
    }
    res.json({ orders });
  });

  router.get('/:id', async (req, res) => {
    const order = await getOrder(Number(req.params.id), req.user.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    res.json({ order: formatOrder(order, await getOrderItems(order.id)) });
  });

  return router;
}

module.exports = { createOrdersRouter };
