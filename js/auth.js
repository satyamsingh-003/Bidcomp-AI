/**
 * BidCompAI — Auth Page Interactive Controller
 * Handles login.html and register.html logic
 */

document.addEventListener('DOMContentLoaded', () => {

  const page = document.body.dataset.page;

  if (page === 'login')    initLoginPage();
  if (page === 'register') initRegisterPage();

});

/* ═══════════════════════════════════════════════════════════════════════════
   LOGIN PAGE
   ═══════════════════════════════════════════════════════════════════════════ */
function initLoginPage() {

  // Check if already logged in via real session
  API.getSession().then(function (s) {
    if (s) API.redirectAfterLogin(s.user);
  });

  let activeRole = 'bidder';

  // ── Role Tabs ───────────────────────────────────────────────────────────
  const tabBidder     = document.getElementById('tabBidder');
  const tabBuyer      = document.getElementById('tabBuyer');
  const roleSubtitle  = document.getElementById('roleSubtitle');
  const emailInput    = document.getElementById('emailInput');
  const signInBtn     = document.getElementById('signInBtn');

  const roleConfig = {
    bidder: {
      subtitle: 'Sign in to access your Bid Compliance Dashboard',
      placeholder: 'bidder@company.com',
      btnText: 'Sign In as Bidder →'
    },
    buyer: {
      subtitle: 'Sign in to evaluate and verify vendor bids',
      placeholder: 'officer@ministry.gov.in',
      btnText: 'Sign In as Buyer →'
    }
  };

  function setRole(role) {
    activeRole = role;
    tabBidder.classList.toggle('active', role === 'bidder');
    tabBuyer.classList.toggle('active',  role === 'buyer');
    if (roleSubtitle) roleSubtitle.textContent = roleConfig[role].subtitle;
    if (emailInput)   emailInput.placeholder   = roleConfig[role].placeholder;
    if (signInBtn)    signInBtn.querySelector('.btn-text').textContent = roleConfig[role].btnText;
    clearAlert('loginAlert');
  }

  tabBidder && tabBidder.addEventListener('click', () => setRole('bidder'));
  tabBuyer  && tabBuyer.addEventListener('click',  () => setRole('buyer'));
  setRole('bidder'); // init

  // ── Password toggle ─────────────────────────────────────────────────────
  const pwdInput  = document.getElementById('passwordInput');
  const pwdToggle = document.getElementById('pwdToggle');

  pwdToggle && pwdToggle.addEventListener('click', () => {
    const show = pwdInput.type === 'password';
    pwdInput.type = show ? 'text' : 'password';
    pwdToggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    // swap icon
    pwdToggle.innerHTML = show
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  });

  // ── Live validation ─────────────────────────────────────────────────────
  emailInput && emailInput.addEventListener('blur', () => {
    validateEmail(emailInput);
  });
  pwdInput && pwdInput.addEventListener('input', () => {
    if (pwdInput.value.length > 0) {
      clearFieldError(pwdInput, 'pwdError');
    }
  });

  // ── Sign In ─────────────────────────────────────────────────────────────
  signInBtn && signInBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    clearAlert('loginAlert');

    const email = emailInput ? emailInput.value.trim() : '';
    const pwd   = pwdInput   ? pwdInput.value           : '';

    let valid = true;
    if (!validateEmail(emailInput)) valid = false;
    if (!pwd) {
      showFieldError(pwdInput, 'pwdError', 'Password is required.');
      valid = false;
    }
    if (!valid) return;

    // Loading state
    setLoading(signInBtn, true);

    try {
      const data = await API.fetch('/api/auth/login', {
        method: 'POST',
        body: { email: email, password: pwd, role: activeRole },
      });
      API.clearSession();
      showAlert('loginAlert', 'Login successful! Redirecting…', 'success');
      await delay(500);
      API.redirectAfterLogin(data.user);
    } catch (err) {
      setLoading(signInBtn, false);
      showAlert('loginAlert', err.message, 'error');
    }
  });

  // ── Forgot Password ─────────────────────────────────────────────────────
  const forgotLink    = document.getElementById('forgotPasswordLink');
  const forgotModal   = document.getElementById('forgotModal');
  const forgotClose   = document.getElementById('forgotModalClose');
  const forgotSubmit  = document.getElementById('forgotSubmitBtn');
  const forgotEmail   = document.getElementById('forgotEmailInput');
  const forgotResult  = document.getElementById('forgotResult');

  forgotLink  && forgotLink.addEventListener('click', (e) => { e.preventDefault(); openModal(forgotModal); });
  forgotClose && forgotClose.addEventListener('click', ()  => closeModal(forgotModal));
  forgotModal && forgotModal.addEventListener('click', e => { if (e.target === forgotModal) closeModal(forgotModal); });

  forgotSubmit && forgotSubmit.addEventListener('click', async () => {
    const email = forgotEmail ? forgotEmail.value.trim() : '';
    if (!email || !isValidEmail(email)) {
      forgotEmail && forgotEmail.classList.add('error');
      return;
    }
    forgotEmail.classList.remove('error');
    setLoading(forgotSubmit, true);
    await delay(1200);
    setLoading(forgotSubmit, false);

    if (forgotResult) {
      forgotResult.style.display = 'block';
      forgotResult.innerHTML = `
        <div class="alert alert-success" style="margin-top:0.75rem;">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
          Password reset link sent to <strong>${escapeHtml(email)}</strong>. Check your inbox within 2 minutes.
        </div>`;
      forgotSubmit.style.display = 'none';
    }
  });

  // ── Demo logins ─────────────────────────────────────────────────────────
  const demoBidderBtn    = document.getElementById('demoBidderBtn');
  const demoBuyerBtn     = document.getElementById('demoBuyerBtn');
  const firstTimeToggle  = document.getElementById('firstTimeToggle');
  const toggleLabel      = document.getElementById('toggleLabel');

  firstTimeToggle && firstTimeToggle.addEventListener('change', () => {
    if (toggleLabel) {
      toggleLabel.textContent = firstTimeToggle.checked
        ? 'First-time Bidder (test KYC Onboarding)'
        : 'Returning Bidder (skip to Dashboard)';
    }
  });

  demoBidderBtn && demoBidderBtn.addEventListener('click', async () => {
    const isFirstTime = firstTimeToggle ? firstTimeToggle.checked : true;
    setLoading(demoBidderBtn, true);
    try {
      await API.fetch('/api/auth/demo-login', {
        method: 'POST',
        body: { role: 'bidder', firstTime: isFirstTime },
      });
      API.clearSession();
      window.location.href = isFirstTime ? 'bidder-profile.html' : 'bidder-dashboard.html';
    } catch (err) {
      setLoading(demoBidderBtn, false);
      showAlert('loginAlert', err.message, 'error');
    }
  });

  demoBuyerBtn && demoBuyerBtn.addEventListener('click', async () => {
    setLoading(demoBuyerBtn, true);
    try {
      await API.fetch('/api/auth/demo-login', { method: 'POST', body: { role: 'buyer' } });
      API.clearSession();
      window.location.href = 'buyer-dashboard.html';
    } catch (err) {
      setLoading(demoBuyerBtn, false);
      showAlert('loginAlert', err.message, 'error');
    }
  });
}


/* ═══════════════════════════════════════════════════════════════════════════
   REGISTER PAGE
   ═══════════════════════════════════════════════════════════════════════════ */
function initRegisterPage() {

  API.getSession().then(function (s) {
    if (s) API.redirectAfterLogin(s.user);
  });

  let selectedRole = 'bidder';

  // ── Role selection cards ────────────────────────────────────────────────
  const roleCards = document.querySelectorAll('.role-card');
  roleCards.forEach(card => {
    card.addEventListener('click', () => {
      roleCards.forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedRole = card.dataset.role;
    });
    // keyboard accessibility
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        card.click();
      }
    });
  });
  // default select bidder
  const defaultCard = document.querySelector('.role-card[data-role="bidder"]');
  if (defaultCard) defaultCard.classList.add('selected');

  // ── Password strength ───────────────────────────────────────────────────
  const regPwd      = document.getElementById('regPassword');
  const strengthBar = document.getElementById('strengthBar');
  const strengthLbl = document.getElementById('strengthLabel');

  regPwd && regPwd.addEventListener('input', () => {
    const score = getPasswordStrength(regPwd.value);
    updateStrengthMeter(score, strengthBar, strengthLbl);
  });

  // ── Password toggle ─────────────────────────────────────────────────────
  const regPwdToggle = document.getElementById('regPwdToggle');
  regPwdToggle && regPwdToggle.addEventListener('click', () => {
    const show = regPwd.type === 'password';
    regPwd.type = show ? 'text' : 'password';
    regPwdToggle.innerHTML = show
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  });

  // ── Form submission ─────────────────────────────────────────────────────
  const createBtn   = document.getElementById('createAccountBtn');
  const regName     = document.getElementById('regName');
  const regEmail    = document.getElementById('regEmail');

  createBtn && createBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    clearAlert('regAlert');

    const name  = regName  ? regName.value.trim()  : '';
    const email = regEmail ? regEmail.value.trim()  : '';
    const pwd   = regPwd   ? regPwd.value           : '';

    let valid = true;

    if (!name) {
      showFieldError(regName, 'regNameError', 'Full name is required.');
      valid = false;
    } else { clearFieldError(regName, 'regNameError'); }

    if (!email || !isValidEmail(email)) {
      showFieldError(regEmail, 'regEmailError', 'Enter a valid work email address.');
      valid = false;
    } else { clearFieldError(regEmail, 'regEmailError'); }

    if (!pwd || pwd.length < 8) {
      showFieldError(regPwd, 'regPwdError', 'Password must be at least 8 characters.');
      valid = false;
    } else { clearFieldError(regPwd, 'regPwdError'); }

    if (!valid) return;

    setLoading(createBtn, true);

    try {
      await API.fetch('/api/auth/register', {
        method: 'POST',
        body: { name: name, email: email, password: pwd, role: selectedRole },
      });
      API.clearSession();
      showAlert('regAlert', 'Account created! Redirecting…', 'success');
      await delay(600);
      window.location.href = selectedRole === 'bidder' ? 'bidder-profile.html' : 'buyer-dashboard.html';
    } catch (err) {
      setLoading(createBtn, false);
      showAlert('regAlert', err.message, 'error');
    }
  });
}


/* ═══════════════════════════════════════════════════════════════════════════
   SHARED UTILS
   ═══════════════════════════════════════════════════════════════════════════ */

function redirectAfterLogin(user) {
  if (!user) return;
  if (user.role === 'buyer') {
    window.location.href = 'buyer-dashboard.html';
  } else if (!user.isProfileComplete) {
    window.location.href = 'bidder-profile.html';
  } else {
    window.location.href = 'bidder-dashboard.html';
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateEmail(input) {
  if (!input) return false;
  const val = input.value.trim();
  if (!val) {
    showFieldError(input, 'emailError', 'Email address is required.');
    return false;
  }
  if (!isValidEmail(val)) {
    showFieldError(input, 'emailError', 'Enter a valid email address.');
    return false;
  }
  clearFieldError(input, 'emailError');
  return true;
}

function showFieldError(input, errorId, msg) {
  if (input) input.classList.add('error');
  const errEl = document.getElementById(errorId);
  if (errEl) { errEl.textContent = msg; errEl.classList.add('visible'); }
}

function clearFieldError(input, errorId) {
  if (input) input.classList.remove('error');
  const errEl = document.getElementById(errorId);
  if (errEl) { errEl.textContent = ''; errEl.classList.remove('visible'); }
}

function showAlert(id, msg, type = 'error') {
  const el = document.getElementById(id);
  if (!el) return;
  const icons = {
    error:   '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    success: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>'
  };
  el.className = `alert alert-${type}`;
  el.innerHTML = `${icons[type] || ''}<span>${msg}</span>`;
  el.style.display = 'flex';
}

function clearAlert(id) {
  const el = document.getElementById(id);
  if (el) { el.style.display = 'none'; el.innerHTML = ''; }
}

function setLoading(btn, loading) {
  if (!btn) return;
  if (loading) {
    btn.classList.add('loading');
    btn.dataset.origText = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span> Please wait…';
  } else {
    btn.classList.remove('loading');
    btn.innerHTML = btn.dataset.origText || btn.innerHTML;
  }
}

function getPasswordStrength(pwd) {
  if (!pwd) return 0;
  let score = 0;
  if (pwd.length >= 8)   score++;
  if (pwd.length >= 12)  score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  return score;
}

function updateStrengthMeter(score, bar, label) {
  const levels = [
    { pct: 0,   color: 'var(--slate-200)', text: '' },
    { pct: 20,  color: 'var(--crimson-500)', text: 'Very Weak' },
    { pct: 40,  color: 'var(--amber-500)',   text: 'Weak' },
    { pct: 60,  color: 'var(--amber-500)',   text: 'Fair' },
    { pct: 80,  color: 'var(--navy-500)',    text: 'Strong' },
    { pct: 100, color: 'var(--emerald-500)', text: 'Very Strong' },
  ];
  const lvl = levels[Math.min(score, 5)];
  if (bar)   { bar.style.width = lvl.pct + '%'; bar.style.background = lvl.color; }
  if (label) {
    label.textContent = lvl.text;
    label.style.color = lvl.color;
  }
}

function openModal(modal) {
  if (!modal) return;
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove('open');
  document.body.style.overflow = '';
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}
