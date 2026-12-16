(function () {
  const { Api, escapeHtml, saveSession } = window.Shop;

  const form = document.getElementById('auth-form');
  const title = document.getElementById('auth-title');
  const subtitle = document.getElementById('auth-subtitle');
  const nameField = document.getElementById('name-field');
  const nameInput = document.getElementById('name');
  const passwordHint = document.getElementById('password-hint');
  const submitBtn = document.getElementById('submit-btn');
  const switchEl = document.getElementById('auth-switch');
  const alertArea = document.getElementById('alert-area');

  let mode = 'login';

  // Only allow same-site relative redirects after login.
  function safeNext() {
    const next = new URLSearchParams(location.search).get('next') || '/';
    return next.startsWith('/') && !next.startsWith('//') ? next : '/';
  }

  function setMode(newMode) {
    mode = newMode;
    alertArea.innerHTML = '';
    const isRegister = mode === 'register';
    title.textContent = isRegister ? 'Create your account' : 'Welcome back';
    subtitle.textContent = isRegister
      ? 'Save your details for faster checkout.'
      : 'Log in to manage your cart and orders.';
    nameField.classList.toggle('hidden', !isRegister);
    nameInput.required = isRegister;
    passwordHint.classList.toggle('hidden', !isRegister);
    form.password.autocomplete = isRegister ? 'new-password' : 'current-password';
    submitBtn.textContent = isRegister ? 'Create account' : 'Log in';
    switchEl.innerHTML = isRegister
      ? 'Already have an account? <button class="btn-link" type="button" id="toggle-mode">Log in</button>'
      : 'New to Threadline? <button class="btn-link" type="button" id="toggle-mode">Create an account</button>';
    document.getElementById('toggle-mode').addEventListener('click', () => setMode(isRegister ? 'login' : 'register'));
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = form.email.value.trim();
    const password = form.password.value;
    const name = nameInput.value.trim();

    if (mode === 'register' && !name) {
      alertArea.innerHTML = '<div class="alert alert-error">Please enter your name.</div>';
      return;
    }

    submitBtn.disabled = true;
    try {
      const data = mode === 'register'
        ? await Api.post('/api/auth/register', { name, email, password })
        : await Api.post('/api/auth/login', { email, password });
      saveSession(data.token, data.user);
      location.href = safeNext();
    } catch (err) {
      alertArea.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      submitBtn.disabled = false;
    }
  });

  setMode('login');
})();
