(function () {
  const { Api, formatPrice, escapeHtml, requireLogin, getToken } = window.Shop;

  const root = document.getElementById('orders-root');
  const alertArea = document.getElementById('alert-area');
  const placedId = new URLSearchParams(location.search).get('placed');

  function formatDate(value) {
    // SQLite stores UTC timestamps without a timezone suffix.
    const date = new Date(`${value.replace(' ', 'T')}Z`);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function renderOrder(order) {
    const items = order.items
      .map((i) => `<div><span>${escapeHtml(i.name)} (${escapeHtml(i.size)}) × ${i.quantity}</span><span>${formatPrice(i.lineTotal)}</span></div>`)
      .join('');
    return `
      <article class="card order-card">
        <div class="order-head">
          <div>
            <strong>Order #${order.id}</strong>
            <div class="muted" style="font-size:0.9rem">${formatDate(order.createdAt)}</div>
          </div>
          <span class="status-pill">${escapeHtml(order.status)}</span>
        </div>
        <div class="order-items">${items}</div>
        <div class="order-items" style="margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
          <div><span class="muted">Shipping</span><span>${order.shipping === 0 ? 'Free' : formatPrice(order.shipping)}</span></div>
          <div><strong>Total</strong><strong>${formatPrice(order.total)}</strong></div>
        </div>
        <p class="muted" style="font-size:0.9rem;margin:12px 0 0">
          Ship to: ${escapeHtml(order.shippingName)}, ${escapeHtml(order.shippingAddress)}
        </p>
      </article>`;
  }

  async function load() {
    try {
      const { orders } = await Api.get('/api/orders');
      if (placedId) {
        alertArea.innerHTML = `<div class="alert alert-success">Thank you! Your order #${escapeHtml(placedId)} has been placed.</div>`;
      }
      if (orders.length === 0) {
        root.innerHTML = `
          <div class="card empty-state">
            <p>You haven't placed any orders yet.</p>
            <a class="btn" href="/">Start shopping</a>
          </div>`;
        return;
      }
      root.innerHTML = orders.map(renderOrder).join('');
    } catch (err) {
      if (err.status === 401) return requireLogin('/orders.html');
      alertArea.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      root.innerHTML = '';
    }
  }

  if (!getToken()) {
    requireLogin('/orders.html');
  } else {
    load();
  }
})();
