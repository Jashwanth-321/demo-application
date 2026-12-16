/* Shared client helpers used by every page. Exposed as the global `Shop`. */
(function () {
  const TOKEN_KEY = 'threadline.token';
  const USER_KEY = 'threadline.user';

  function apiUrl(path) {
    const base = (window.THREADLINE_CONFIG && window.THREADLINE_CONFIG.apiBase) || '';
    return base.replace(/\/+$/, '') + path;
  }

  const currency = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });

  function formatPrice(value) {
    return currency.format(value);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function saveSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function api(method, url, body) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(apiUrl(url), {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Cannot reach the store server. Check that it is running and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed. Please try again.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const Api = {
    get: (url) => api('GET', url),
    post: (url, body) => api('POST', url, body ?? {}),
    patch: (url, body) => api('PATCH', url, body),
    del: (url) => api('DELETE', url),
  };

  function requireLogin(redirectBack) {
    if (getToken()) return true;
    const next = encodeURIComponent(redirectBack || location.pathname + location.search);
    location.href = `/login.html?next=${next}`;
    return false;
  }

  function logout() {
    clearSession();
    location.href = '/';
  }

  async function refreshCartBadge() {
    const badge = document.getElementById('cart-count');
    if (!badge) return;
    if (!getToken()) {
      badge.textContent = '';
      badge.dataset.count = '0';
      return;
    }
    try {
      const cart = await Api.get('/api/cart');
      const count = cart.items.reduce((sum, i) => sum + i.quantity, 0);
      badge.textContent = count ? String(count) : '';
      badge.dataset.count = String(count);
    } catch {
      badge.dataset.count = '0';
    }
  }

  function renderAuthLinks() {
    const container = document.getElementById('auth-links');
    if (!container) return;
    const user = getUser();
    if (user && getToken()) {
      container.innerHTML = `<span class="muted">Hi, ${escapeHtml(user.name.split(' ')[0])}</span>
        <button class="btn-link" type="button" id="logout-btn">Log out</button>`;
      container.querySelector('#logout-btn').addEventListener('click', logout);
    } else {
      container.innerHTML = '<a href="/login.html">Log in</a>';
    }
  }

  // Product picture from public/images/products/<slug>.svg.
  function productImageSrc(slug) {
    return `/images/products/${encodeURIComponent(slug)}.svg`;
  }

  function productArt(product, extraClass = '', badge = '') {
    return `<div class="product-art ${extraClass}">
      <img src="${productImageSrc(product.slug)}" alt="${escapeHtml(product.name)}" loading="lazy">
      ${badge}
    </div>`;
  }

  function categoryLabel(category) {
    return category.charAt(0).toUpperCase() + category.slice(1);
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderAuthLinks();
    refreshCartBadge();
  });

  window.Shop = {
    Api,
    formatPrice,
    escapeHtml,
    getToken,
    getUser,
    saveSession,
    clearSession,
    requireLogin,
    refreshCartBadge,
    productArt,
    productImageSrc,
    categoryLabel,
  };
})();
