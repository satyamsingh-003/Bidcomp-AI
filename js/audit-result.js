/**
 * BidCompAI — Part 5: Interactive Compliance Scorecard & Result Controller
 * Handles audit selector, score ring, version history, clause list,
 * PDF viewer, Fix-Now modal, and Re-Verify loop.
 */

(function () {
  'use strict';

  /* ── Helpers ────────────────────────────────────────────────────────────── */
  function getState()   { return AppState.get(); }
  function getAudits()  { return getState().audits || []; }
  function getProfile() { return getState().companyProfile || {}; }

  function getActiveAudit() {
    const s   = getState();
    const id  = s.activeAuditId || s.selectedAuditId;
    return getAudits().find(a => a.id === id) || getAudits()[0] || null;
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    return Math.ceil((new Date(dateStr) - new Date()) / 86400000);
  }

  function scoreColor(score) {
    if (score >= 85) return 'var(--emerald-500)';
    if (score >= 65) return 'var(--amber-500)';
    return 'var(--crimson-500)';
  }
  function scoreLabel(score) {
    if (score >= 85) return '✓ COMPLIANT — Ready to Submit';
    if (score >= 65) return '⚠ WARNING — Review Required';
    return '✗ HIGH RISK — Do Not Submit';
  }
  function statusBadgeHtml(score) {
    if (score >= 85) return `<span class="badge badge-emerald" style="font-size:0.75rem;padding:0.3rem 0.875rem;">✓ COMPLIANT — Ready to Submit</span>`;
    if (score >= 65) return `<span class="badge badge-amber"   style="font-size:0.75rem;padding:0.3rem 0.875rem;">⚠ WARNING — Review Required</span>`;
    return                  `<span class="badge badge-crimson" style="font-size:0.75rem;padding:0.3rem 0.875rem;">✗ HIGH RISK — Do Not Submit</span>`;
  }

  /* ── Clause definitions ─────────────────────────────────────────────────── */
  function buildClauses(audit) {
    const s      = getState();
    const isoDoc = (s.vaultDocs || []).find(d => d.type === 'ISO');
    const isExpiring = isoDoc && (isoDoc.status === 'expiring_soon' || isoDoc.status === 'expired');
    const oemFail = audit.deductions?.some(d => d.msg?.includes('OEM')) || false;
    const miiFixed = audit.passedList?.some(p => p.includes('Make in India Declaration')) || false;
    const turnoverFail = audit.minTurnover && audit.avgTurnover !== undefined &&
                         audit.avgTurnover < audit.minTurnover;
    const isLegacy = !audit.minTurnover; // older audits from pre-Part-4 flow

    return [
      {
        id:     'c3.1',
        ref:    'Clause 3.1',
        label:  'Minimum Annual Turnover',
        detail: isLegacy ? '3-year avg turnover meets the bid minimum requirement (legacy audit).'
          : turnoverFail
            ? `Shortfall: Your avg ₹${audit.avgTurnover}L is below required ₹${audit.minTurnover}L. Obtain a CA certificate confirming higher turnover.`
            : `₹${audit.avgTurnover || 82.5}L (3-year avg) ≥ required ₹${audit.minTurnover || 50}L. CA Audited Turnover Sheet attached.`,
        status: isLegacy ? 'pass' : (turnoverFail ? 'fail' : 'pass'),
        pdfPage:   2, pdfSection: 'sec-turnover',
        fixable:   turnoverFail,
        fixType:   'upload',
        fixLabel:  'Attach Updated CA Turnover Certificate'
      },
      {
        id:     'c4.2',
        ref:    'Clause 4.2',
        label:  'OEM Authorization Form (MAF)',
        detail: oemFail
          ? 'OEM Authorization Letter (MAF) not attached. This is mandatory for IT Hardware bids. Obtain from OEM manufacturer and upload immediately.'
          : 'OEM Authorization Form (MAF) verified and attached to this audit.',
        status:   oemFail ? 'fail' : 'pass',
        pdfPage:  3, pdfSection: 'sec-oem',
        fixable:  oemFail,
        fixType:  'upload',
        fixLabel: 'Upload OEM Authorization Form (MAF)'
      },
      {
        id:     'c5.1',
        ref:    'Clause 5.1',
        label:  'Past Experience (3 Years)',
        detail: 'Minimum 3 years of experience in similar category verified via ITR and work orders. Eligible.',
        status:  'pass',
        pdfPage: 2, pdfSection: 'sec-experience',
        fixable: false
      },
      {
        id:     'c6.3',
        ref:    'Clause 6.3',
        label:  'Make in India (MII) Class-I Declaration',
        detail: miiFixed
          ? 'MII Self-Declaration (Class-I Local Supplier) auto-drafted and attached. Clause resolved ✓'
          : 'Make in India Self-Declaration not attached. Required under DPIIT Order 2017. Click "Fix Now" to auto-draft and attach.',
        status:  miiFixed ? 'pass' : 'fail',
        pdfPage: 3, pdfSection: 'sec-mii',
        fixable: !miiFixed,
        fixType: 'declaration',
        fixLabel:'Auto-Draft MII Declaration',
        declTab: 0
      },
      {
        id:     'c7.4',
        ref:    'Clause 7.4',
        label:  'ISO 9001 Quality Certification Validity',
        detail: isExpiring
          ? `ISO 9001:2015 Certificate (${isoDoc?.number}) expires on ${new Date(isoDoc?.expiryDate).toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'})} — within GeM bid submission window. Renew immediately.`
          : 'ISO 9001:2015 Certificate valid. No expiry conflict with GeM bid deadline.',
        status:  isExpiring ? 'warn' : 'pass',
        pdfPage: 2, pdfSection: 'sec-iso',
        fixable: isExpiring,
        fixType: 'vault',
        fixLabel:'Renew ISO Certificate in Vault'
      },
      {
        id:     'c8.1',
        ref:    'Clause 8.1',
        label:  'PAN & GSTIN Entity Identity Match',
        detail: `PAN ${getProfile().pan || 'AABCS1429B'} and GSTIN ${getProfile().gstin || '07AABCS1429B1ZX'} cross-validated. Middle 10 chars of GSTIN match PAN exactly. Entity: ${getProfile().companyName || 'Sharma Tech Solutions Pvt. Ltd.'}`,
        status:  'pass',
        pdfPage: 1, pdfSection: 'sec-identity',
        fixable: false
      },
      {
        id:     'c9.1',
        ref:    'Clause 9.1',
        label:  'GeM Seller Registration Active',
        detail: 'Seller ID GEM/SELLER/2023/8721 is active. No suspension or blacklisting detected.',
        status:  'pass',
        pdfPage: 1, pdfSection: 'sec-identity',
        fixable: false
      },
      {
        id:     'c10.2',
        ref:    'Clause 10.2',
        label:  'Non-Blacklisting Undertaking',
        detail: 'Entity not found in CVC, CBI, GeM blacklist databases. No pending debarment orders.',
        status:  'pass',
        pdfPage: 4, pdfSection: 'sec-undertaking',
        fixable: false
      },
      {
        id:     'c11.1',
        ref:    'Clause 11.1',
        label:  'GST Filing Compliance (GSTR-3B)',
        detail: 'GSTR-3B returns filed for all quarters. No pending dues, demand notices, or show-cause orders.',
        status:  'pass',
        pdfPage: 1, pdfSection: 'sec-identity',
        fixable: false
      },
      {
        id:     'c12.3',
        ref:    'Clause 12.3',
        label:  'EMD Exemption (Udyam MSME)',
        detail: `Udyam MSME Certificate (${getProfile().udyamNumber || 'UDYAM-DL-01-0023456'}) active. Category: Micro Enterprise. EMD fully waived under GFR Rule 170.`,
        status:  'pass',
        pdfPage: 3, pdfSection: 'sec-emd',
        fixable: false
      }
    ];
  }

  /* ── State for active clause / filter ─────────────────────────────────── */
  let _activeClauseId = null;
  let _currentFilter  = 'all';
  let _searchQuery    = '';
  let _currentAuditId = null;
  let _clauses        = [];
  let _zoomLevel      = 100;
  let _currentPage    = 1;
  const TOTAL_PAGES   = 4;

  /* ══════════════════════════════════════════════════════════════════════════
     MAIN RENDER
  ══════════════════════════════════════════════════════════════════════════ */
  function renderAll(audit) {
    if (!audit) return;
    _currentAuditId = audit.id;
    _clauses        = buildClauses(audit);

    renderBanner(audit);
    renderClauseList();
    renderVersionBadge(audit);
  }

  /* ── Banner ─────────────────────────────────────────────────────────────── */
  function renderBanner(audit) {
    // Score ring
    const ring = document.getElementById('resultRingCircle');
    const scoreEl = document.getElementById('resultScoreNum');
    const color   = scoreColor(audit.score);

    if (scoreEl) scoreEl.textContent = audit.score;
    if (scoreEl) scoreEl.style.color = color;
    if (ring) {
      const r = 45, circ = 2 * Math.PI * r;
      ring.setAttribute('stroke-dasharray', circ);
      ring.setAttribute('stroke-dashoffset', circ);
      ring.setAttribute('stroke', color);
      setTimeout(() => {
        ring.style.strokeDashoffset = circ * (1 - audit.score / 100);
        ring.style.transition = 'stroke-dashoffset 1.4s cubic-bezier(0.16,1,0.3,1), stroke 0.6s';
      }, 200);
    }

    // Status badge
    const statusEl = document.getElementById('resultStatusBadge');
    if (statusEl) statusEl.innerHTML = statusBadgeHtml(audit.score);

    // Meta
    const titleEl = document.getElementById('resultBidTitle');
    const idEl    = document.getElementById('resultBidId');
    const deptEl  = document.getElementById('resultDept');
    if (titleEl) titleEl.textContent = audit.bidTitle || audit.title || 'GeM Bid Audit';
    if (idEl)    idEl.textContent    = `${audit.gemBidId || audit.bidId || '—'}  ·  ${new Date(audit.createdAt).toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'})}`;
    if (deptEl)  deptEl.textContent  = audit.department || 'Government Procurement';

    // Stats
    const failWarnCount = (audit.failed || 0) + (audit.warnings || 0);
    ['rPassed','rWarnings','rFailed','rClauses','rIssues'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (id === 'rPassed')   el.textContent = audit.passed   || 0;
      if (id === 'rWarnings') el.textContent = audit.warnings || 0;
      if (id === 'rFailed')   el.textContent = audit.failed   || 0;
      if (id === 'rClauses')  el.textContent = audit.clauses  || _clauses.length;
      if (id === 'rIssues')   el.textContent = failWarnCount;
    });
  }

  /* ── Version badge ──────────────────────────────────────────────────────── */
  function renderVersionBadge(audit) {
    const wrap = document.getElementById('versionBadgeWrap');
    if (!wrap) return;

    const versions = audit.versions || [];
    if (versions.length === 0) {
      wrap.innerHTML = `<span class="version-badge" style="cursor:default;">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        v1 — ${new Date(audit.createdAt).toLocaleDateString('en-IN',{day:'2-digit',month:'short'})} · Current
      </span>`;
      return;
    }

    const v1 = versions[0];
    const latest = versions[versions.length - 1];
    const delta  = latest.score - v1.score;
    const deltaStr = delta >= 0 ? `+${delta}%` : `${delta}%`;
    const deltaColor = delta > 0 ? 'var(--emerald-400)' : 'var(--crimson-400)';

    wrap.innerHTML = `
      <div class="version-badge" onclick="toggleVersionPopover()" id="versionBadgeBtn">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        v${v1.version || 1}: ${v1.score}% <span class="arrow">→</span> v${latest.version}: ${latest.score}% Ready
        <span style="color:${deltaColor}; font-weight:800;">(${deltaStr})</span>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>

        <div class="version-popover" id="versionPopover">
          <div style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase; letter-spacing:0.06em; margin-bottom:0.5rem;">Version History</div>
          ${versions.map((v, i) => `
            <div class="version-pop-row">
              <div class="version-dot ${i === versions.length - 1 ? 'current' : ''}"></div>
              <div style="flex:1;">
                <div style="font-weight:700; color:var(--navy-900);">v${v.version} — Score: ${v.score}%</div>
                <div style="font-size:0.72rem; color:var(--slate-400);">${new Date(v.createdAt).toLocaleString('en-IN')} · ${v.resolvedIssues?.join(', ') || 'Initial audit'}</div>
              </div>
            </div>`).join('')}
        </div>
      </div>`;
  }

  window.toggleVersionPopover = function () {
    document.getElementById('versionPopover')?.classList.toggle('open');
  };

  /* ── Clause list ────────────────────────────────────────────────────────── */
  function renderClauseList() {
    const container = document.getElementById('clauseListBody');
    if (!container) return;

    let visible = _clauses.filter(c => {
      const matchFilter =
        _currentFilter === 'all'  ? true :
        _currentFilter === 'fail' ? (c.status === 'fail') :
        _currentFilter === 'pass' ? (c.status === 'pass') :
        _currentFilter === 'warn' ? (c.status === 'warn') : true;

      const matchSearch = !_searchQuery ||
        c.label.toLowerCase().includes(_searchQuery) ||
        c.ref.toLowerCase().includes(_searchQuery) ||
        c.detail.toLowerCase().includes(_searchQuery);

      return matchFilter && matchSearch;
    });

    const countEl = document.getElementById('clauseCountLabel');
    if (countEl) countEl.textContent = `${visible.length} clause${visible.length !== 1 ? 's' : ''}`;

    if (visible.length === 0) {
      container.innerHTML = `<div class="table-empty" style="padding:2rem; text-align:center; color:var(--slate-400);">No clauses match your filter.</div>`;
      return;
    }

    container.innerHTML = visible.map(c => {
      const statusConfig = {
        pass: { dot: 'var(--emerald-500)', pillCls: 'csp-pass', label: '✓ Pass' },
        warn: { dot: 'var(--amber-500)',   pillCls: 'csp-warn', label: '⚠ Warning' },
        fail: { dot: 'var(--crimson-500)', pillCls: 'csp-fail', label: '✗ Action Required' }
      };
      const sc = statusConfig[c.status] || statusConfig.pass;

      const fixBtns = c.fixable ? `
        <button class="btn btn-sm"
          style="background:var(--crimson-500);color:white;border:none;font-size:0.72rem;"
          onclick="event.stopPropagation(); openFixModal('${c.id}')">
          Fix Now →
        </button>
        ${c.fixType === 'declaration' ? `
        <button class="btn btn-outline btn-sm" style="font-size:0.72rem;"
          onclick="event.stopPropagation(); openDeclarationsModal(${c.declTab || 0})">
          Auto-Draft →
        </button>` : ''}
      ` : '';

      return `
        <div class="clause-card ${_activeClauseId === c.id ? 'active' : ''} ${c.status !== 'pass' ? 'expanded' : ''}"
             id="clause-card-${c.id}"
             onclick="activateClause('${c.id}')">
          <div class="clause-card-top">
            <div class="clause-num-badge">${c.ref}</div>
            <div class="clause-card-title">${c.label}</div>
            <span class="clause-status-pill ${sc.pillCls}">${sc.label}</span>
          </div>
          <div class="clause-card-detail">
            <p style="margin-bottom:${fixBtns ? '0.75rem' : '0'};">${c.detail}</p>
            ${fixBtns ? `<div class="clause-card-actions">${fixBtns}</div>` : ''}
          </div>
        </div>`;
    }).join('');
  }

  /* ── Activate clause → highlight PDF ───────────────────────────────────── */
  window.activateClause = function (id) {
    _activeClauseId = id;
    renderClauseList();
    scrollToClauseInPDF(id);
  };

  function scrollToClauseInPDF(id) {
    const clause = _clauses.find(c => c.id === id);
    if (!clause) return;

    // Switch to correct page
    setPage(clause.pdfPage || 1);

    // Flash the highlight
    setTimeout(() => {
      const sec = document.getElementById(clause.pdfSection);
      if (sec) {
        sec.classList.add('flash');
        sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => sec.classList.remove('flash'), 2000);
      }

      // Update the floating ref badge
      const badge = document.getElementById('pdfRefBadge');
      if (badge) {
        badge.textContent = `Referenced: ${clause.ref}`;
        badge.style.display = 'block';
        clearTimeout(badge._timer);
        badge._timer = setTimeout(() => { badge.style.display = 'none'; }, 4000);
      }
    }, 150);
  }

  /* ── Filters & search ───────────────────────────────────────────────────── */
  function initFilters() {
    document.querySelectorAll('[data-clause-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-clause-filter]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        _currentFilter = btn.dataset.clauseFilter;
        renderClauseList();
      });
    });

    const search = document.getElementById('clauseSearch');
    if (search) {
      search.addEventListener('input', () => {
        _searchQuery = search.value.toLowerCase().trim();
        renderClauseList();
      });
    }
  }

  /* ── Audit selector ─────────────────────────────────────────────────────── */
  function initAuditSelector() {
    const sel = document.getElementById('auditSelector');
    if (!sel) return;

    const audits = getAudits();
    const active = getActiveAudit();

    sel.innerHTML = audits.map(a => `
      <option value="${a.id}" ${a.id === (active?.id) ? 'selected' : ''}>
        [${a.score || '—'}%] ${a.gemBidId || a.bidId || '—'} — ${(a.bidTitle || 'Untitled').substring(0, 45)}
      </option>`).join('');

    sel.addEventListener('change', () => {
      const chosen = getAudits().find(a => a.id === sel.value);
      if (chosen) {
        AppState.set({ activeAuditId: chosen.id, selectedAuditId: chosen.id });
        _activeClauseId = null;
        renderAll(chosen);
        setPage(1);
      }
    });
  }

  /* ── PDF Viewer ─────────────────────────────────────────────────────────── */
  function setPage(n) {
    _currentPage = Math.max(1, Math.min(TOTAL_PAGES, n));
    document.querySelectorAll('.pdf-page').forEach((p, i) => {
      p.classList.toggle('active-page', i + 1 === _currentPage);
    });
    const indicator = document.getElementById('pageNum');
    if (indicator) indicator.textContent = _currentPage;
    document.getElementById('pagePrev')?.toggleAttribute('disabled', _currentPage === 1);
    document.getElementById('pageNext')?.toggleAttribute('disabled', _currentPage === TOTAL_PAGES);
  }

  function initPDFViewer() {
    // Page nav
    document.getElementById('pagePrev')?.addEventListener('click', () => setPage(_currentPage - 1));
    document.getElementById('pageNext')?.addEventListener('click', () => setPage(_currentPage + 1));

    // Zoom
    document.getElementById('zoomIn')?.addEventListener('click', () => {
      _zoomLevel = Math.min(200, _zoomLevel + 25);
      applyZoom();
    });
    document.getElementById('zoomOut')?.addEventListener('click', () => {
      _zoomLevel = Math.max(50, _zoomLevel - 25);
      applyZoom();
    });
    document.getElementById('zoomReset')?.addEventListener('click', () => {
      _zoomLevel = 100;
      applyZoom();
    });

    // Tabs
    document.querySelectorAll('.pdf-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.pdf-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const target = tab.dataset.pdfPanel;
        document.querySelectorAll('.pdf-panel-body').forEach(p => {
          p.style.display = p.id === target ? '' : 'none';
        });
      });
    });

    setPage(1);
  }

  function applyZoom() {
    document.querySelectorAll('.pdf-page').forEach(p => {
      p.style.transform = `scale(${_zoomLevel / 100})`;
    });
    const lbl = document.getElementById('zoomLabel');
    if (lbl) lbl.textContent = _zoomLevel + '%';
  }

  /* ── Fix Now Modal ──────────────────────────────────────────────────────── */
  window.openFixModal = function (clauseId) {
    const clause = _clauses.find(c => c.id === clauseId);
    if (!clause) return;

    const modal   = document.getElementById('fixModal');
    const content = document.getElementById('fixModalContent');
    if (!modal || !content) return;

    if (clause.fixType === 'declaration') {
      // Skip fix modal — open declarations directly
      openDeclarationsModal(clause.declTab || 0);
      return;
    }

    if (clause.fixType === 'vault') {
      window.location.href = 'bidder-vault.html';
      return;
    }

    // Upload fix
    content.innerHTML = `
      <div class="modal-header">
        <div>
          <h3 style="font-size:1rem; font-weight:800;">Fix: ${clause.ref}</h3>
          <p style="font-size:0.78rem; color:var(--slate-500); margin-top:0.2rem;">${clause.label}</p>
        </div>
        <button class="modal-close" onclick="closeFixModal()" aria-label="Close">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
        <div class="alert alert-warn" style="margin:0;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>
          <span>${clause.detail}</span>
        </div>

        <div class="fix-action-card selected" id="fix-action-upload">
          <div class="fix-icon-wrap" style="background:var(--navy-100);">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--navy-700)" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          </div>
          <div>
            <div style="font-size:0.875rem;font-weight:700;color:var(--navy-900);margin-bottom:0.25rem;">${clause.fixLabel}</div>
            <div style="font-size:0.78rem;color:var(--slate-500);">Click to select a PDF and attach it to this audit instantly.</div>
          </div>
        </div>

        <div style="text-align:center;">
          <button class="btn btn-blue btn-full btn-lg" id="fixAttachBtn" onclick="simulateFixAttach('${clauseId}')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            Attach &amp; Run Re-Verify
          </button>
        </div>

        <div class="reverify-progress" id="reverifyProgress">
          <div class="reverify-stage" id="rv-1">
            <div class="reverify-dot"></div>
            <span>Attaching document to Audit v1…</span>
          </div>
          <div class="reverify-stage" id="rv-2">
            <div class="reverify-dot"></div>
            <span>Re-scanning all clauses…</span>
          </div>
          <div class="reverify-stage" id="rv-3">
            <div class="reverify-dot"></div>
            <span>Recalculating compliance score…</span>
          </div>
          <div class="reverify-stage" id="rv-4">
            <div class="reverify-dot"></div>
            <span>Saving v2 audit to history…</span>
          </div>
        </div>
      </div>`;

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  window.closeFixModal = function () {
    document.getElementById('fixModal')?.classList.remove('open');
    document.body.style.overflow = '';
  };

  window.simulateFixAttach = function (clauseId) {
    const btn = document.getElementById('fixAttachBtn');
    if (btn) { btn.disabled = true; btn.classList.add('loading'); btn.innerHTML = '<span class="spinner"></span> Attaching…'; }

    const prog = document.getElementById('reverifyProgress');
    if (prog) prog.classList.add('visible');

    const rvStages = ['rv-1','rv-2','rv-3','rv-4'];
    let i = 0;
    function nextStage() {
      if (i > 0) document.getElementById(rvStages[i-1])?.classList.replace('active','done');
      if (i < rvStages.length) {
        document.getElementById(rvStages[i])?.classList.add('active');
        i++;
        setTimeout(nextStage, 700);
      } else {
        // All done — apply re-verify
        applyReVerify(clauseId);
      }
    }
    nextStage();
  };

  function applyReVerify(clauseId) {
    const clause = _clauses.find(c => c.id === clauseId);
    if (!clause) return;

    const state   = getState();
    const audits  = getAudits();
    const audit   = audits.find(a => a.id === _currentAuditId);
    if (!audit) return;

    // Calculate new score: add back the deduction for this clause
    const scoreBoost = clauseId === 'c4.2' ? 15 : clauseId === 'c3.1' ? 20 : 10;
    const newScore   = Math.min(100, audit.score + scoreBoost);

    // Build version history
    const v1 = { version: 1, score: audit.score, createdAt: audit.createdAt, resolvedIssues: [] };
    const v2 = {
      version: 2, score: newScore,
      createdAt: new Date().toISOString(),
      resolvedIssues: [`${clause.ref}: ${clause.label} — Fixed`]
    };

    // Update audit
    const updated = {
      ...audit,
      score: newScore,
      version: 'v2',
      status: newScore >= 85 ? 'compliant' : newScore >= 65 ? 'warning' : 'high_risk',
      failed:   Math.max(0, (audit.failed   || 0) - 1),
      passed:  (audit.passed || 0) + 1,
      versions: [v1, v2],
      // Mark the clause as fixed
      deductions:  (audit.deductions  || []).filter(d => !d.msg?.includes(clause.label.substring(0, 10))),
      passedList:  [...(audit.passedList || []), `${clause.ref}: ${clause.label} — Fixed`]
    };

    const newAudits = audits.map(a => a.id === _currentAuditId ? updated : a);
    AppState.set({ audits: newAudits, activeAuditId: _currentAuditId });

    setTimeout(() => {
      closeFixModal();
      _clauses = buildClauses(updated);
      renderAll(updated);
      showToast(`Re-Verify complete! Score updated: ${audit.score}% → ${newScore}% ✓`, 'success', 4000);
    }, 400);
  }

  /* ── Report / Download ──────────────────────────────────────────────────── */
  window.goToReport = function () {
    const audit = getActiveAudit();
    if (audit) AppState.set({ activeAuditId: audit.id, selectedAuditId: audit.id });
    window.location.href = 'report.html';
  };

  /* ── Init ───────────────────────────────────────────────────────────────── */
  window.AuditResult = {
    init() {
      initAuditSelector();
      initFilters();
      initPDFViewer();

      const audit = getActiveAudit();
      if (audit) renderAll(audit);

      // Close version popover on outside click
      document.addEventListener('click', e => {
        const pop = document.getElementById('versionPopover');
        const btn = document.getElementById('versionBadgeBtn');
        if (pop && btn && !btn.contains(e.target)) pop.classList.remove('open');
      });

      // Fix modal backdrop
      document.getElementById('fixModal')?.addEventListener('click', e => {
        if (e.target === document.getElementById('fixModal')) closeFixModal();
      });

      // Decl modal backdrop
      document.getElementById('declModal')?.addEventListener('click', e => {
        if (e.target === document.getElementById('declModal')) closeDeclarationsModal();
      });

      // Re-render hook for declarations
      window._resultReRender = () => {
        const audit = getActiveAudit();
        if (audit) {
          _clauses = buildClauses(audit);
          renderAll(audit);
        }
      };
    }
  };

})();
