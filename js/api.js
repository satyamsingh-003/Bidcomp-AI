/**
 * BidCompAI — Centralized API Client
 *
 * Always targets http://localhost:5000/api with credentials:'include'.
 * Public pages (index, login, register) NEVER auto-redirect on 401.
 * Protected pages call API.requireAuth() which redirects once to login.html.
 * Network errors show a dismissible banner, never a redirect loop.
 */
(function (global) {
  'use strict';

  /* ── Determine base URL once ─────────────────────────────────────── */
  // If the page is served from localhost:5000 (Express), use same origin.
  // If somehow opened on another port (e.g. file://) fall back to explicit.
  const API_BASE = (location.port === '5000' || location.hostname !== 'localhost')
    ? '/api'
    : 'http://localhost:5000/api';

  /* ── Offline / error banner ──────────────────────────────────────── */
  function showBanner(msg, isError) {
    const id = '__bc_banner__';
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;' +
        'color:#fff;font-family:system-ui,sans-serif;font-size:14px;font-weight:600;' +
        'padding:12px 20px;display:flex;align-items:center;gap:12px;' +
        'box-shadow:0 2px 8px rgba(0,0,0,.35);';
      el.innerHTML = '<span id="__bc_banner_msg__"></span>' +
        '<button onclick="document.getElementById(\'__bc_banner__\').remove()" ' +
        'style="margin-left:auto;background:none;border:none;color:#fff;cursor:pointer;font-size:20px;line-height:1;">&times;</button>';
      document.body.insertBefore(el, document.body.firstChild);
    }
    el.style.background = isError ? '#DC2626' : '#D97706';
    document.getElementById('__bc_banner_msg__').innerHTML = msg;
  }

  function hideBanner() {
    document.getElementById('__bc_banner__')?.remove();
  }

  /* ── Core fetch ───────────────────────────────────────────────────── */
  async function apiFetch(endpoint, options) {
    options = options || {};

    // Allow full URLs (e.g. already prefixed) or bare paths (/api/...)
    const url = endpoint.startsWith('http') ? endpoint : API_BASE + endpoint.replace(/^\/api/, '');

    const cfg = Object.assign({}, options, {
      credentials: 'include',
      headers: Object.assign(
        {},
        options.headers,
        (options.body && !(options.body instanceof FormData))
          ? { 'Content-Type': 'application/json' }
          : {}
      ),
    });

    if (cfg.body && typeof cfg.body === 'object' && !(cfg.body instanceof FormData)) {
      cfg.body = JSON.stringify(cfg.body);
    }

    let res;
    try {
      res = await fetch(url, cfg);
    } catch {
      showBanner(
        'Backend server is offline. ' +
        'Start it: <code style="background:rgba(255,255,255,.2);padding:1px 5px;border-radius:3px;">cd server &amp;&amp; npm run dev</code> ' +
        'then open <strong>http://localhost:5000</strong>',
        true
      );
      const e = new Error('Server unreachable — start the backend (npm run dev in server/) then open http://localhost:5000');
      e.status = 0; e.isNetwork = true;
      throw e;
    }

    let data;
    try { data = await res.json(); } catch { data = {}; }

    if (!res.ok) {
      const err = new Error(data.message || ('HTTP ' + res.status));
      err.status    = res.status;
      err.guardrail = data.guardrail || null;
      err.data      = data;
      throw err;
    }

    hideBanner(); // server reachable — clear any stale offline banner
    return data;
  }

  /* ── Session cache ────────────────────────────────────────────────── */
  let _session  = null;
  let _fetching = false;
  let _fetchPromise = null;

  async function getSession(force) {
    if (_session && !force) return _session;
    if (_fetching) return _fetchPromise;

    _fetching = true;
    _fetchPromise = (async () => {
      try {
        const d = await apiFetch('/auth/me');
        _session = { user: d.user, companyProfile: d.companyProfile || null };
      } catch (err) {
        _session = null;
      } finally {
        _fetching = false;
        _fetchPromise = null;
      }
      return _session;
    })();

    return _fetchPromise;
  }

  /* ── Auth guard — ONLY for protected pages ───────────────────────── */
  async function requireAuth(expectedRole) {
    const s = await getSession();
    if (!s) {
      // Redirect to login only if we are not already there
      const p = window.location.pathname;
      if (!p.endsWith('login.html') && !p.endsWith('/login')) {
        window.location.replace('login.html');
      }
      return null;
    }
    const { user } = s;
    if (expectedRole && user.role !== expectedRole) {
      window.location.replace(
        user.role === 'buyer' ? 'buyer-dashboard.html' : 'bidder-dashboard.html'
      );
      return null;
    }
    return s;
  }

  /* ── Post-login redirect ──────────────────────────────────────────── */
  function redirectAfterLogin(user) {
    if (user.role === 'buyer')           window.location.href = 'buyer-dashboard.html';
    else if (!user.isProfileComplete)    window.location.href = 'bidder-profile.html';
    else                                 window.location.href = 'bidder-dashboard.html';
  }

  /* ── Logout ───────────────────────────────────────────────────────── */
  async function logout() {
    try { await apiFetch('/auth/logout', { method: 'POST' }); } catch {}
    _session = null;
    sessionStorage.clear();
    window.location.href = 'login.html';
  }

  /* ── Expose ───────────────────────────────────────────────────────── */
  global.API = {
    fetch:              apiFetch,
    getSession:         getSession,
    requireAuth:        requireAuth,
    redirectAfterLogin: redirectAfterLogin,
    logout:             logout,
    clearSession:       function () { _session = null; },
    showBanner:         showBanner,
    hideBanner:         hideBanner,
  };

})(window);
