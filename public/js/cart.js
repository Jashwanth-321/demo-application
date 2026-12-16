(function () {
  const { Api, formatPrice, escapeHtml, requireLogin, refreshCartBadge, getToken, productImageSrc } = window.Shop;

  const root = document.getElementById('cart-root');
  const alertArea = document.getElementById('alert-area');
  const MAX_QTY = 10;

  function showAlert(type, message) {
    alertArea.innerHTML = message
      ? `<div class="alert alert-${type}">${escapeHtml(message)}</div>`
      : '';
  }

  function renderEmpty() {
    root.innerHTML = `
      <div class="card empty-state">
        <p>Your cart is empty.</p>
        <a class="btn" href="/">Continue shopping</a>
      </div>`;
  }

  function renderCart(cart) {
    const lines = cart.items
      .map((item) => {
        const max = Math.min(item.stock, MAX_QTY);
        let options = '';
        for (let i = 1; i <= Math.max(max, item.quantity); i++) {
          options += `<option value="${i}" ${i === item.quantity ? 'selected' : ''}>${i}</option>`;
        }
        return `
          <div class="cart-line" data-id="${item.id}">
            <img class="cart-thumb" src="${productImageSrc(item.slug)}" alt="${escapeHtml(item.name)}" loading="lazy">
            <div>
              <a href="/product.html?slug=${encodeURIComponent(item.slug)}"><strong>${escapeHtml(item.name)}</strong></a>
              <div class="meta">Size: ${escapeHtml(item.size)} · ${formatPrice(item.unitPrice)} each</div>
              <div class="actions">
                <label class="muted" for="qty-${item.id}">Qty</label>
                <select id="qty-${item.id}" data-action="qty" aria-label="Quantity">${options}</select>
                <button class="btn-link" type="button" data-action="remove">Remove</button>
              </div>
            </div>
            <div class="line-total">${formatPrice(item.lineTotal)}</div>
          </div>`;
      })
      .join('');

    const shippingText = cart.shipping === 0 ? 'Free' : formatPrice(cart.shipping);
    root.innerHTML = `
      <div class="two-col">
        <div class="card">${lines}</div>
        <aside class="card">
          <h2>Order summary</h2>
          <div class="summary-row"><span>Subtotal</span><span>${formatPrice(cart.subtotal)}</span></div>
          <div class="summary-row"><span>Shipping</span><span>${shippingText}</span></div>
          <div class="summary-row total"><span>Total</span><span>${formatPrice(cart.total)}</span></div>
          ${cart.shipping > 0 ? '<p class="summary-note">Free shipping on orders of ₹1,999 or more.</p>' : ''}
          <a class="btn btn-accent btn-block btn-lg" style="margin-top:16px" href="/checkout.html">Proceed to checkout</a>
        </aside>
      </div>`;

    root.querySelectorAll('.cart-line').forEach((line) => {
      const id = line.dataset.id;
      line.querySelector('[data-action="qty"]').addEventListener('change', (e) => {
        updateQuantity(id, Number(e.target.value));
      });
      line.querySelector('[data-action="remove"]').addEventListener('click', () => removeItem(id));
    });
  }

  function render(cart) {
    if (cart.items.length === 0) {
      renderEmpty();
    } else {
      renderCart(cart);
    }
  }

  async function run(action, successMessage) {
    try {
      const cart = await action();
      render(cart);
      showAlert('success', successMessage);
      refreshCartBadge();
    } catch (err) {
      if (err.status === 401) return requireLogin('/cart.html');
      showAlert('error', err.message);
      await load();
    }
  }

  function updateQuantity(id, quantity) {
    run(() => Api.patch(`/api/cart/items/${id}`, { quantity }), 'Cart updated.');
  }

  function removeItem(id) {
    run(() => Api.del(`/api/cart/items/${id}`), 'Item removed.');
  }

  async function load() {
    try {
      render(await Api.get('/api/cart'));
    } catch (err) {
      if (err.status === 401) {
        root.innerHTML = `
          <div class="card empty-state">
            <p>Please log in to view your cart.</p>
            <a class="btn" href="/login.html?next=${encodeURIComponent('/cart.html')}">Log in</a>
          </div>`;
        return;
      }
      showAlert('error', err.message);
    }
  }

  if (!getToken()) {
    root.innerHTML = `
      <div class="card empty-state">
        <p>Please log in to view your cart.</p>
        <a class="btn" href="/login.html?next=${encodeURIComponent('/cart.html')}">Log in</a>
      </div>`;
  } else {
    load();
  }
})();
