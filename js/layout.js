/**
 * BidCompAI — Shared App Shell Renderer
 * Injects sidebar + topbar, auth/onboarding guard, countdown timer
 * Role-aware: Bidder gets full 5-item nav; Buyer gets Buyer-specific nav
 */

(function () {
  'use strict';

  /* ── Bidder nav items ─────────────────────────────────────────────────── */
  const BIDDER_NAV = [
    {
      key: 'dashboard', label: 'Dashboard', href: 'bidder-dashboard.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`
    },
    {
      key: 'kyc', label: 'Company KYC', href: 'bidder-profile.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
      badgeFn: (state) => {
        if (!state.currentUser) return null;
        return state.currentUser.isProfileComplete
          ? { text: '✓', cls: 'nav-badge-green' }
          : { text: '!', cls: 'nav-badge-amber' };
      }
    },
    {
      key: 'vault', label: 'Document Vault', href: 'bidder-vault.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`
    },
    {
      key: 'audit-new', label: 'New Bid Audit', href: 'bidder-audit-new.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`
    },
    {
      key: 'audit-result', label: 'Audit Reports', href: 'bidder-audit-result.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
    }
  ];

  /* ── Buyer nav items ──────────────────────────────────────────────────── */
  const BUYER_NAV = [
    {
      key: 'buyer-dashboard', label: 'Dashboard', href: 'buyer-dashboard.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`
    },
    {
      key: 'buyer-evaluate', label: 'Tender Evaluations', href: 'buyer-evaluate.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`
    },
    {
      key: 'report', label: 'Audit Certificate', href: 'report.html',
      icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
    }
  ];

  const PAGE_TITLES = {
    dashboard:        'Dashboard',
    kyc:              'Company KYC & Smart Block Verification',
    vault:            'Document Vault',
    'audit-new':      'New Bid Audit',
    'audit-result':   'Audit Reports',
    'buyer-dashboard':'Procurement Dashboard',
    'buyer-evaluate': 'Tender Evaluations',
    report:           'Compliance Audit Certificate'
  };

  /* ── Countdown ────────────────────────────────────────────────────────── */
  function getDeadline() {
    const state = window.AppState ? AppState.get() : {};
    if (!state._gemDeadline) {
      const dl = new Date(Date.now() + (2 * 24 + 14) * 3600000 + 32 * 60000);
      if (window.AppState) AppState.set({ _gemDeadline: dl.toISOString() });
      return dl;
    }
    return new Date(state._gemDeadline);
  }

  let _cdInterval = null;
  function startCountdown(el) {
    if (!el) return;
    const dl = getDeadline();
    function tick() {
      let diff = Math.max(0, Math.floor((dl - new Date()) / 1000));
      const d = Math.floor(diff / 86400); diff %= 86400;
      const h = Math.floor(diff / 3600);  diff %= 3600;
      const m = Math.floor(diff / 60);
      const s = diff % 60;
      el.textContent = `Next GeM Deadline: ${String(d).padStart(2,'0')}d ${String(h).padStart(2,'0')}h ${String(m).padStart(2,'0')}m ${String(s).padStart(2,'0')}s`;
    }
    tick();
    if (_cdInterval) clearInterval(_cdInterval);
    _cdInterval = setInterval(tick, 1000);
  }

  /* ── Main render ──────────────────────────────────────────────────────── */
  window.renderAppShell = function (activePageKey) {
    // renderAppShell now only builds the UI shell synchronously.
    // Auth checking is done by the page-specific JS (dashboard.js, vault-page.js, etc.)
    // using API.requireAuth().  We fall back to AppState for the user object so the
    // shell renders immediately without an extra round-trip; requireAuth() will
    // redirect if the session is actually invalid.
    if (!window.AppState) { console.error('AppState not loaded'); return; }

    // Try to get a user synchronously from AppState (may be null on first load)
    // Page-specific scripts will call API.requireAuth() separately.
    let user  = AppState.getCurrentUser() || { name: '…', role: 'bidder', isProfileComplete: true, email: '' };
    let state = AppState.get();

    const isBuyer = user.role === 'buyer';
    const NAV_ITEMS = isBuyer ? BUYER_NAV : BIDDER_NAV;
    const isProfileIncomplete = !isBuyer && !user.isProfileComplete;

    /* onboarding banner */
    let onboardingHtml = '';
    if (isProfileIncomplete && activePageKey !== 'kyc') {
      onboardingHtml = `
        <div id="onboardingBanner" style="background:#FFF7ED;border-bottom:1px solid #FED7AA;padding:0.75rem 1.5rem;display:flex;align-items:center;gap:0.75rem;font-size:0.84rem;color:#92400E;position:fixed;top:0;left:260px;right:0;z-index:500;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <span><strong>KYC Profile Incomplete.</strong> Complete your company KYC to unlock all compliance features.</span>
          <a href="bidder-profile.html" style="margin-left:auto;font-weight:700;color:#1E3A8A;white-space:nowrap;text-decoration:underline;">Complete KYC →</a>
        </div>`;
    }

    /* sidebar nav */
    const initials = user.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
    const navHtml  = NAV_ITEMS.map(item => {
      const isActive = item.key === activePageKey;
      const badge    = item.badgeFn ? item.badgeFn(state) : null;
      const badgeHtml = badge ? `<span class="nav-badge ${badge.cls}">${badge.text}</span>` : '';
      return `<a href="${item.href}" class="sidebar-nav-item ${isActive ? 'active' : ''}" data-key="${item.key}">
        <span class="sidebar-nav-icon">${item.icon}</span>
        <span class="sidebar-nav-label">${item.label}</span>
        ${badgeHtml}
      </a>`;
    }).join('');

    const homeHref    = isBuyer ? 'buyer-dashboard.html' : 'bidder-dashboard.html';
    const sidebarColor = isBuyer ? 'linear-gradient(135deg,#059669,#10B981)' : 'linear-gradient(135deg,var(--navy-700),var(--navy-500))';

    document.body.insertAdjacentHTML('afterbegin', `
      <div id="sidebarOverlay" class="sidebar-overlay" onclick="closeMobileSidebar()"></div>

      <aside id="appSidebar" class="app-sidebar" role="navigation" aria-label="Main navigation">
        <div class="sidebar-brand">
          <a href="index.html" class="sidebar-brand-link">
            <div class="sidebar-brand-icon" style="background:${sidebarColor};">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5">
                ${isBuyer
                  ? '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>'
                  : '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'}
              </svg>
            </div>
            <span class="sidebar-brand-name">BidCompAI</span>
          </a>
        </div>

        <div class="sidebar-user-chip">
          <div class="sidebar-avatar" style="background:${sidebarColor};">${initials}</div>
          <div class="sidebar-user-info">
            <div class="sidebar-user-name">${user.name}</div>
            <div class="sidebar-user-role">${isBuyer ? 'Buyer / Evaluator' : 'Bidder / Vendor'}</div>
          </div>
        </div>

        <div class="sidebar-section-label">Navigation</div>
        <nav class="sidebar-nav">${navHtml}</nav>

        <div class="sidebar-bottom">
          <a href="index.html" class="sidebar-nav-item sidebar-nav-item--muted">
            <span class="sidebar-nav-icon">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
            </span>
            <span class="sidebar-nav-label">Back to Home</span>
          </a>
          <button class="sidebar-logout-btn" onclick="AppState.logoutUser(); if(window.API){API.logout();}else{window.location.href='login.html';}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            Logout
          </button>
        </div>
      </aside>

      <header id="appTopbar" class="app-topbar" role="banner">
        <button class="topbar-hamburger" onclick="openMobileSidebar()" aria-label="Open menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <h1 class="topbar-page-title">${PAGE_TITLES[activePageKey] || 'BidCompAI'}</h1>
        <div class="topbar-right">
          <div class="topbar-countdown" id="gemCountdown" title="GeM Portal bid submission deadline">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <span id="countdownText">Loading…</span>
          </div>
          <div class="topbar-profile-pill" id="profilePill" onclick="toggleProfileDropdown()">
            <div class="topbar-avatar" style="background:${sidebarColor};">${initials}</div>
            <span class="topbar-username">${user.name.split(' ')[0]}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
          </div>
          <div class="topbar-dropdown" id="profileDropdown">
            <div class="dropdown-header">
              <div class="dropdown-avatar" style="background:${sidebarColor};">${initials}</div>
              <div>
                <div class="dropdown-name">${user.name}</div>
                <div class="dropdown-email">${user.email || ''}</div>
              </div>
            </div>
            <div class="dropdown-divider"></div>
            ${isBuyer ? `
            <a href="buyer-evaluate.html" class="dropdown-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
              Tender Evaluations
            </a>
            <a href="report.html" class="dropdown-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              Audit Certificate
            </a>` : `
            <a href="bidder-profile.html" class="dropdown-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              Company KYC Profile
            </a>
            <a href="bidder-vault.html" class="dropdown-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
              Document Vault
            </a>`}
            <div class="dropdown-divider"></div>
            <button class="dropdown-item dropdown-item--danger" onclick="AppState.logoutUser(); if(window.API){API.logout();}else{window.location.href='login.html';}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              Logout
            </button>
          </div>
          <button class="topbar-logout-btn" onclick="AppState.logoutUser(); if(window.API){API.logout();}else{window.location.href='login.html';}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            Logout
          </button>
        </div>
      </header>

      ${onboardingHtml}
    `);

    document.body.classList.add('has-sidebar');
    if (isProfileIncomplete && activePageKey !== 'kyc') document.body.classList.add('has-onboarding-banner');

    startCountdown(document.getElementById('countdownText'));

    document.addEventListener('click', (e) => {
      const pill = document.getElementById('profilePill');
      const drop = document.getElementById('profileDropdown');
      if (pill && drop && !pill.contains(e.target) && !drop.contains(e.target)) drop.classList.remove('open');
    });
  };

  window.openMobileSidebar  = () => { document.getElementById('appSidebar')?.classList.add('mobile-open'); document.getElementById('sidebarOverlay')?.classList.add('visible'); document.body.style.overflow='hidden'; };
  window.closeMobileSidebar = () => { document.getElementById('appSidebar')?.classList.remove('mobile-open'); document.getElementById('sidebarOverlay')?.classList.remove('visible'); document.body.style.overflow=''; };
  window.toggleProfileDropdown = () => document.getElementById('profileDropdown')?.classList.toggle('open');  window.showToast = function (msg, type = 'success', duration = 3500) {
    const existing = document.getElementById('appToast');
    if (existing) existing.remove();
    const icons = {
      success: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`,
      error:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
      warn:    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>`
    };
    const toast = document.createElement('div');
    toast.id = 'appToast';
    toast.className = `app-toast app-toast--${type}`;
    toast.innerHTML = `${icons[type]||''}<span>${msg}</span>
      <button onclick="this.parentElement.remove()" style="background:none;border:none;cursor:pointer;padding:0;margin-left:0.5rem;opacity:0.6;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>`;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('visible'));
    setTimeout(() => { toast.classList.remove('visible'); setTimeout(() => toast.remove(), 400); }, duration);
  };

})();
