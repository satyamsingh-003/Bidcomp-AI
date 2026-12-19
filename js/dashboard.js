/**
 * BidCompAI — Bidder Dashboard Controller
 * Fully wired to live /api/* backend.  No AppState mock data.
 */
(async function () {
  'use strict';

  // ── Auth guard ────────────────────────────────────────────────────
  const session = await API.requireAuth('bidder');
  if (!session) return;
  const { user, companyProfile } = session;

  // Hydrate layout shell with real user (layout.js rendered a placeholder)
  const shellUser = document.getElementById('authUserName');
  if (shellUser) shellUser.textContent = user.name.split(' ')[0];

  // Welcome greeting
  const h = new Date().getHours();
  const g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const titleEl = document.getElementById('welcomeTitle');
  const subEl   = document.getElementById('welcomeSub');
  if (titleEl) titleEl.textContent = g + ', ' + user.name.split(' ')[0] + ' 👋';
  if (subEl && companyProfile?.companyName && user.isProfileComplete)
    subEl.textContent = companyProfile.companyName + ' · GeM Compliance Overview';

  // ── KYC completion status (injected below the welcome greeting) ───
  if (companyProfile) {
    const welcomeRow = document.getElementById('welcomeRow');
    if (welcomeRow && !document.getElementById('kycStatusStrip')) {
      const strip = document.createElement('div');
      strip.id = 'kycStatusStrip';
      strip.style.cssText = 'margin-top:0.5rem;display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;';
      welcomeRow.querySelector('div')?.appendChild(strip);
    }
    const kycEl = document.getElementById('kycStatusStrip');
    if (kycEl) {
      const verified = [];
      const pending  = [];
      if (companyProfile.panVerified   || (companyProfile.pan   && /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(companyProfile.pan)))      verified.push('PAN');   else pending.push('PAN');
      if (companyProfile.gstinVerified || (companyProfile.gstin && companyProfile.gstin.length === 15)) verified.push('GSTIN'); else pending.push('GSTIN');
      if (companyProfile.udyam)        verified.push('Udyam');  else pending.push('Udyam');
      if (companyProfile.ifscVerified  || (companyProfile.ifsc  && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(companyProfile.ifsc)))      verified.push('IFSC');  else pending.push('IFSC');

      const pct   = Math.round((verified.length / 4) * 100);
      const color = pct === 100 ? 'var(--emerald-600)' : pct >= 50 ? 'var(--amber-600)' : 'var(--crimson-600)';
      kycEl.innerHTML =
        '<span style="font-size:0.78rem;color:var(--slate-500);">KYC Verification:</span>' +
        '<span style="font-size:0.78rem;font-weight:700;color:' + color + ';">' + pct + '% complete</span>' +
        verified.map(v => '<span style="font-size:0.68rem;font-weight:700;padding:0.1rem 0.5rem;border-radius:999px;background:var(--emerald-100);color:var(--emerald-700);">✓ ' + v + '</span>').join('') +
        (pending.length ? pending.map(v => '<span style="font-size:0.68rem;font-weight:700;padding:0.1rem 0.5rem;border-radius:999px;background:var(--slate-100);color:var(--slate-500);">○ ' + v + '</span>').join('') : '') +
        '<a href="bidder-profile.html" style="font-size:0.72rem;color:var(--navy-600);font-weight:600;">' + (pct < 100 ? 'Complete KYC →' : 'Edit KYC') + '</a>';
    }
  }

  // ── Fetch real data ───────────────────────────────────────────────
  let audits = [], vaultDocs = [];
  try {
    const [ad, vd] = await Promise.all([
      API.fetch('/api/audits'),
      API.fetch('/api/bidder/vault'),
    ]);
    audits    = ad.audits || [];
    vaultDocs = vd.docs   || [];
  } catch (err) {
    if (typeof showToast === 'function') showToast('Could not load data: ' + err.message, 'error');
  }

  // KPI: total audits
  const totalEl = document.getElementById('kpiAuditCount');
  if (totalEl) totalEl.textContent = audits.length;

  // KPI: avg readiness ring
  const avgEl  = document.getElementById('kpiAvgScore');
  const ringEl = document.getElementById('kpiRingCircle');
  const ringLbl = document.getElementById('kpiRingLabel');
  if (audits.length > 0) {
    const avg = Math.round(audits.reduce((s, a) => s + (a.score || 0), 0) / audits.length);
    if (avgEl)  avgEl.textContent  = avg + '%';
    if (ringLbl) ringLbl.textContent = avg + '%';
    if (ringEl) {
      const circ = 2 * Math.PI * 23;
      ringEl.setAttribute('stroke-dasharray', circ);
      ringEl.setAttribute('stroke-dashoffset', circ);
      setTimeout(() => { ringEl.style.strokeDashoffset = circ * (1 - avg / 100); }, 300);
    }
  }

  // KPI: expiring docs
  const expCount = vaultDocs.filter(d => d.status === 'expiring' || d.status === 'expired').length;
  const expEl = document.getElementById('kpiExpiringCount');
  if (expEl) expEl.textContent = expCount;

  // ── Audit table ───────────────────────────────────────────────────
  function fmt(iso) {
    return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function scoreCls(s) {
    return s >= 85 ? 'score-badge-green' : s >= 65 ? 'score-badge-amber' : 'score-badge-red';
  }
  function statusPill(a) {
    const s = a.status || '', sc = a.score || 0;
    if (s === 'Ready' || (s === 'compliant' && sc >= 85))
      return '<span class="status-pill status-ready">✓ Ready</span>';
    if (s === 'Needs Action' || s === 'warning')
      return '<span class="status-pill status-warning">⚠ Warning</span>';
    return '<span class="status-pill status-highrisk">✗ High Risk</span>';
  }

  function buildRows(list) {
    const tbody = document.getElementById('auditTableBody');
    if (!tbody) return;
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="table-empty">No audits yet. <a href="bidder-audit-new.html" style="color:var(--navy-600);font-weight:600;">Start your first scan →</a></td></tr>';
      return;
    }
    tbody.innerHTML = list.map(a => `
      <tr data-id="${a._id}" data-status="${a.status || ''}" data-score="${a.score || 0}"
          data-title="${(a.bidTitle || '').toLowerCase()}" data-bid="${(a.bidId || '').toLowerCase()}"
          onclick="viewReport('${a._id}')" style="cursor:pointer;">
        <td class="bid-title-cell">
          <div class="title">${a.bidTitle || '—'}</div>
          <div class="sub">${a.bidId || '—'}</div>
        </td>
        <td>${a.department || a.category || 'General'}</td>
        <td style="white-space:nowrap;">${fmt(a.createdAt)}</td>
        <td><span class="score-badge ${scoreCls(a.score || 0)}">${a.score || 0}</span></td>
        <td>${statusPill(a)}</td>
        <td><button class="btn btn-outline btn-sm"
              onclick="event.stopPropagation();viewReport('${a._id}')">View Report →</button></td>
      </tr>`).join('');
  }

  buildRows(audits);

  // ── Filter + search ───────────────────────────────────────────────
  let activeFilter = 'all', searchQuery = '';

  function applyFilter() {
    const rows = document.querySelectorAll('#auditTableBody tr[data-id]');
    let visible = 0;
    rows.forEach(row => {
      const st  = row.dataset.status || '';
      const sc  = parseInt(row.dataset.score || '0');
      const txt = (row.dataset.title || '') + ' ' + (row.dataset.bid || '');
      const fm =
        activeFilter === 'all'      ? true :
        activeFilter === 'ready'    ? (st === 'Ready'       || (st === 'compliant' && sc >= 85)) :
        activeFilter === 'warning'  ? (st === 'Needs Action' || st === 'warning') :
        activeFilter === 'highrisk' ? (sc < 65 || st === 'High Risk' || st === 'high_risk') : true;
      const sm = !searchQuery || txt.includes(searchQuery.toLowerCase());
      row.classList.toggle('hidden-row', !(fm && sm));
      if (fm && sm) visible++;
    });
    const empty = document.getElementById('auditTableEmpty');
    if (empty) empty.style.display = visible === 0 ? 'block' : 'none';
  }

  document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      activeFilter = pill.dataset.filter || 'all';
      applyFilter();
    });
  });
  document.getElementById('auditSearch')?.addEventListener('input', e => {
    searchQuery = e.target.value.trim();
    applyFilter();
  });

  window.viewReport = function (auditId) {
    sessionStorage.setItem('activeAuditId', auditId);
    window.location.href = 'bidder-audit-result.html?id=' + auditId;
  };

})();
