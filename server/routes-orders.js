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

  const getOrder = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?');
  const listOrders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC');
  const getOrderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id');
  const decrementStock = db.prepare(
    'UPDATE product_variants SET stock = stock - ? WHERE id = ? AND stock >= ?'
  );
  const insertOrder = db.prepare(`
    INSERT INTO orders (user_id, subtotal_cents, shipping_cents, total_cents, shipping_name, shipping_address)
    VALUES (@user_id, @subtotal_cents, @shipping_cents, @total_cents, @shipping_name, @shipping_address)
  `);
  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, product_name, size, unit_price_cents, quantity)
    VALUES (@order_id, @product_id, @product_name, @size, @unit_price_cents, @quantity)
  `);
  const clearCart = db.prepare('DELETE FROM cart_items WHERE user_id = ?');

  const placeOrder = db.transaction((user, shippingName, shippingAddress) => {
    const cart = loadCart(db, user.id);
    if (cart.items.length === 0) {
      throw new CheckoutError(400, 'Your cart is empty.');
    }

    for (const item of cart.items) {
      if (decrementStock.run(item.quantity, item.variantId, item.quantity).changes === 0) {
        throw new CheckoutError(
          409,
          `Sorry, "${item.name}" (${item.size}) no longer has enough stock. Please update your cart.`
        );
      }
    }

    const subtotalCents = Math.round(cart.subtotal * 100);
    const shippingCents = Math.round(cart.shipping * 100);
    const info = insertOrder.run({
      user_id: user.id,
      subtotal_cents: subtotalCents,
      shipping_cents: shippingCents,
      total_cents: subtotalCents + shippingCents,
      shipping_name: shippingName,
      shipping_address: shippingAddress,
    });

    for (const item of cart.items) {
      insertOrderItem.run({
        order_id: info.lastInsertRowid,
        product_id: item.productId,
        product_name: item.name,
        size: item.size,
        unit_price_cents: Math.round(item.unitPrice * 100),
        quantity: item.quantity,
      });
    }
    clearCart.run(user.id);
    return info.lastInsertRowid;
  });

  router.post('/', (req, res) => {
    const shippingName = String(req.body?.shippingName ?? '').trim();
    const shippingAddress = String(req.body?.shippingAddress ?? '').trim();
    if (shippingName.length < 2) {
      return res.status(400).json({ error: 'Please enter the recipient name.' });
    }
    if (shippingAddress.length < 10) {
      return res.status(400).json({ error: 'Please enter a complete shipping address.' });
    }

    try {
      const orderId = placeOrder(req.user, shippingName, shippingAddress);
      const order = getOrder.get(orderId, req.user.id);
      res.status(201).json({ order: formatOrder(order, getOrderItems.all(orderId)) });
    } catch (err) {
      if (err instanceof CheckoutError) {
        return res.status(err.status).json({ error: err.message });
      }
      throw err;
    }
  });

  router.get('/', (req, res) => {
    const orders = listOrders.all(req.user.id).map((o) => formatOrder(o, getOrderItems.all(o.id)));
    res.json({ orders });
  });

  router.get('/:id', (req, res) => {
    const order = getOrder.get(Number(req.params.id), req.user.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    res.json({ order: formatOrder(order, getOrderItems.all(order.id)) });
  });

  return router;
}

module.exports = { createOrdersRouter };
