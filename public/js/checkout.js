(function () {
  const { Api, formatPrice, escapeHtml, requireLogin, refreshCartBadge, getToken, getUser } = window.Shop;

  const root = document.getElementById('checkout-root');
  const alertArea = document.getElementById('alert-area');

  function showAlert(type, message) {
    alertArea.innerHTML = `<div class="alert alert-${type}">${escapeHtml(message)}</div>`;
  }

  function renderSummary(cart) {
    const items = cart.items
      .map((i) => `<div class="summary-row"><span>${escapeHtml(i.name)} (${escapeHtml(i.size)}) × ${i.quantity}</span><span>${formatPrice(i.lineTotal)}</span></div>`)
      .join('');
    return `
      <aside class="card">
        <h2>Order summary</h2>
        ${items}
        <div class="summary-row" style="border-top:1px solid var(--line);margin-top:8px;padding-top:12px">
          <span>Subtotal</span><span>${formatPrice(cart.subtotal)}</span>
        </div>
        <div class="summary-row"><span>Shipping</span><span>${cart.shipping === 0 ? 'Free' : formatPrice(cart.shipping)}</span></div>
        <div class="summary-row total"><span>Total</span><span>${formatPrice(cart.total)}</span></div>
      </aside>`;
  }

  function render(cart) {
    if (cart.items.length === 0) {
      root.innerHTML = `
        <div class="card empty-state">
          <p>Your cart is empty, so there's nothing to check out.</p>
          <a class="btn" href="/">Continue shopping</a>
        </div>`;
      return;
    }

    const user = getUser() || {};
    root.innerHTML = `
      <div class="two-col">
        <form class="card" id="checkout-form" novalidate>
          <h2>Shipping details</h2>
          <div class="field">
            <label for="shippingName">Full name</label>
            <input id="shippingName" name="shippingName" autocomplete="name" value="${escapeHtml(user.name || '')}" required>
          </div>
          <div class="field">
            <label for="shippingAddress">Address</label>
            <textarea id="shippingAddress" name="shippingAddress" autocomplete="street-address"
              placeholder="House no., street, city, state, PIN code" required></textarea>
          </div>
          <h2 style="margin-top:8px">Payment</h2>
          <p class="muted" style="margin-top:0">Cash on delivery. No payment is taken in this demo store.</p>
          <button class="btn btn-accent btn-lg btn-block" type="submit" id="place-btn">
            Place order · ${formatPrice(cart.total)}
          </button>
        </form>
        ${renderSummary(cart)}
      </div>`;

    document.getElementById('checkout-form').addEventListener('submit', (e) => placeOrder(e, cart));
  }

  async function placeOrder(event, cart) {
    event.preventDefault();
    const form = event.currentTarget;
    const btn = document.getElementById('place-btn');
    const shippingName = form.shippingName.value.trim();
    const shippingAddress = form.shippingAddress.value.trim();

    if (shippingName.length < 2) return showAlert('error', 'Please enter the recipient name.');
    if (shippingAddress.length < 10) return showAlert('error', 'Please enter a complete shipping address.');

    btn.disabled = true;
    btn.textContent = 'Placing order…';
    try {
      const { order } = await Api.post('/api/orders', { shippingName, shippingAddress });
      location.href = `/orders.html?placed=${order.id}`;
    } catch (err) {
      if (err.status === 401) return requireLogin('/checkout.html');
      showAlert('error', err.message);
      btn.disabled = false;
      btn.textContent = `Place order · ${formatPrice(cart.total)}`;
      if (err.status === 409) {
        // Stock changed since the page loaded; refresh the summary.
        load();
      }
    }
  }

  async function load() {
    try {
      render(await Api.get('/api/cart'));
      refreshCartBadge();
    } catch (err) {
      if (err.status === 401) return requireLogin('/checkout.html');
      showAlert('error', err.message);
    }
  }

  if (!getToken()) {
    requireLogin('/checkout.html');
  } else {
    load();
  }
})();
