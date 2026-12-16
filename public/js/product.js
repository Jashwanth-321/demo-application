(function () {
  const { Api, formatPrice, escapeHtml, productArt, categoryLabel, getToken, requireLogin, refreshCartBadge } = window.Shop;

  const root = document.getElementById('product-root');
  const alertArea = document.getElementById('alert-area');
  const slug = new URLSearchParams(location.search).get('slug');

  let product = null;
  let selectedVariant = null;

  function showAlert(type, message) {
    alertArea.innerHTML = `<div class="alert alert-${type}">${escapeHtml(message)}</div>`;
  }

  function render() {
    const sizeButtons = product.variants
      .map((v) => {
        const disabled = v.stock === 0 ? 'disabled' : '';
        const pressed = selectedVariant && selectedVariant.id === v.id ? 'true' : 'false';
        return `<button type="button" class="size-option" data-variant="${v.id}"
                  aria-pressed="${pressed}" ${disabled}>${escapeHtml(v.size)}</button>`;
      })
      .join('');

    const maxQty = selectedVariant ? Math.min(selectedVariant.stock, 10) : 1;
    let qtyOptions = '';
    for (let i = 1; i <= Math.max(maxQty, 1); i++) {
      qtyOptions += `<option value="${i}">${i}</option>`;
    }

    const stockNote = !selectedVariant
      ? 'Select a size to see availability.'
      : selectedVariant.stock <= 3
        ? `Only ${selectedVariant.stock} left in stock!`
        : 'In stock';

    root.innerHTML = `
      <div class="product-layout">
        <div>${productArt(product, 'product-hero')}</div>
        <div>
          <div class="eyebrow">${escapeHtml(categoryLabel(product.category))}</div>
          <h1>${escapeHtml(product.name)}</h1>
          <div class="price-large">${formatPrice(product.price)}</div>
          <p>${escapeHtml(product.description)}</p>

          <h2 style="margin-top:24px">Size</h2>
          <div class="size-picker">${sizeButtons}</div>
          <div class="stock-note" id="stock-note">${escapeHtml(stockNote)}</div>

          <div class="qty-row" ${selectedVariant ? '' : 'style="display:none"'}>
            <label for="qty">Quantity</label>
            <select id="qty" ${selectedVariant ? '' : 'disabled'}>${qtyOptions}</select>
          </div>

          <button class="btn btn-lg btn-block" id="add-btn" type="button" ${selectedVariant ? '' : 'disabled'}>
            Add to cart
          </button>

          <ul class="spec-list">
            <li><span>Fabric</span><span>${escapeHtml(product.fabric || '—')}</span></li>
            <li><span>Category</span><span>${escapeHtml(categoryLabel(product.category))}</span></li>
          </ul>
        </div>
      </div>`;

    root.querySelectorAll('.size-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedVariant = product.variants.find((v) => v.id === Number(btn.dataset.variant));
        alertArea.innerHTML = '';
        render();
      });
    });

    document.getElementById('add-btn')?.addEventListener('click', addToCart);
  }

  async function addToCart() {
    if (!getToken()) {
      requireLogin(location.pathname + location.search);
      return;
    }
    const btn = document.getElementById('add-btn');
    const quantity = Number(document.getElementById('qty').value);
    btn.disabled = true;
    try {
      await Api.post('/api/cart/items', { variantId: selectedVariant.id, quantity });
      showAlert('success', `Added ${quantity} × ${product.name} (${selectedVariant.size}) to your cart.`);
      refreshCartBadge();
    } catch (err) {
      if (err.status === 401) {
        requireLogin(location.pathname + location.search);
        return;
      }
      showAlert('error', err.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function init() {
    if (!slug) {
      root.innerHTML = '<div class="empty-state">No product specified.</div>';
      return;
    }
    try {
      const data = await Api.get(`/api/products/${encodeURIComponent(slug)}`);
      product = data.product;
      document.title = `${product.name} — Threadline`;
      const firstAvailable = product.variants.find((v) => v.stock > 0);
      selectedVariant = product.variants.length === 1 && firstAvailable ? firstAvailable : null;
      render();
    } catch (err) {
      root.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  init();
})();
