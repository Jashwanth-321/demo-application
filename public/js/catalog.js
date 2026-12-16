(function () {
  const { Api, formatPrice, escapeHtml, productArt, categoryLabel } = window.Shop;

  const grid = document.getElementById('product-grid');
  const countEl = document.getElementById('results-count');
  const alertArea = document.getElementById('alert-area');
  const searchInput = document.getElementById('search');
  const sortSelect = document.getElementById('sort');
  const chips = document.querySelectorAll('#category-chips .chip');

  const state = { category: '', q: '', sort: 'featured' };
  let debounceTimer = null;
  let requestId = 0;

  function renderProducts(products) {
    if (products.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1">No products match your filters.</div>';
      return;
    }
    grid.innerHTML = products
      .map((p) => {
        const tag = p.featured ? '<span class="tag">Featured</span>' : '';
        const soldOut = p.inStock ? '' : ' sold-out';
        return `
          <a class="product-card${soldOut}" href="/product.html?slug=${encodeURIComponent(p.slug)}">
            ${productArt(p, '', tag)}
            <div class="product-info">
              <span class="category">${escapeHtml(categoryLabel(p.category))}</span>
              <span class="name">${escapeHtml(p.name)}</span>
              <span class="price">${formatPrice(p.price)}</span>
              ${p.inStock ? '' : '<span class="muted">Sold out</span>'}
            </div>
          </a>`;
      })
      .join('');
  }

  async function load() {
    const id = ++requestId;
    const params = new URLSearchParams();
    if (state.category) params.set('category', state.category);
    if (state.q) params.set('q', state.q);
    params.set('sort', state.sort);

    grid.innerHTML = '<div class="muted" style="grid-column:1/-1">Loading…</div>';
    try {
      const { products } = await Api.get(`/api/products?${params}`);
      if (id !== requestId) return; // a newer request superseded this one
      alertArea.innerHTML = '';
      countEl.textContent = `${products.length} product${products.length === 1 ? '' : 's'}`;
      renderProducts(products);
    } catch (err) {
      if (id !== requestId) return;
      alertArea.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      grid.innerHTML = '';
    }
  }

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.category = chip.dataset.category;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      load();
    });
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      state.q = searchInput.value.trim();
      load();
    }, 250);
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    load();
  });

  load();
})();
