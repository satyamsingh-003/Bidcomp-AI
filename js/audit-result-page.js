/**
 * BidCompAI — Audit Result Page Controller
 * Fully wired to live /api/audits/* endpoints.
 */
(async function () {
  'use strict';

  // ── Auth guard ────────────────────────────────────────────────────
  const session = await API.requireAuth('bidder');
  if (!session) return;

  // ── Resolve audit ID from URL ?id= or sessionStorage ─────────────
  const params  = new URLSearchParams(window.location.search);
  const auditId = params.get('id') || sessionStorage.getItem('activeAuditId');

  // ── Load audit list into AppState (for the selector dropdown) ─────
  async function loadAllAudits() {
    try {
      const { audits } = await API.fetch('/api/audits');
      AppState.set({ audits: (audits || []).map(mapAudit) });
    } catch {}
  }

  // ── Load vault docs so the vendor-docs panel works ────────────────
  async function loadVaultDocs() {
    try {
      const { docs } = await API.fetch('/api/bidder/vault');
      AppState.set({ vaultDocs: (docs || []).map(d => ({
        id: d._id, _apiId: d._id, name: d.title, type: d.category, category: d.category,
        number: d.extractedGstin || d.extractedPan || d.fileName,
        status: d.status === 'expiring' ? 'expiring_soon' : d.status,
      }))});
    } catch {}
  }

  if (!auditId) {
    // No audit selected — load list and redirect to the first
    await loadAllAudits();
    const audits = AppState.get().audits || [];
    if (audits.length > 0) {
      sessionStorage.setItem('activeAuditId', audits[0]._id || audits[0].id);
      window.location.href = 'bidder-audit-result.html?id=' + (audits[0]._id || audits[0].id);
    } else {
      if (typeof showToast === 'function') showToast('No audits yet — run a scan first.', 'warn');
    }
    return;
  }

  // Load everything in parallel
  await Promise.all([loadAllAudits(), loadVaultDocs()]);

  // ── Load single audit and inject into AppState ────────────────────
  try {
    const { audit } = await API.fetch('/api/audits/' + auditId);
    const st = AppState.get();
    const others = (st.audits || []).filter(a => (a._id || a.id) !== audit._id);
    AppState.set({
      audits:          [mapAudit(audit), ...others],
      activeAuditId:   audit._id,
      selectedAuditId: audit._id,
    });
  } catch (err) {
    if (typeof showToast === 'function') showToast('Could not load audit: ' + err.message, 'error');
    return;
  }

  // ── Build vendor docs panel from real vault ───────────────────────
  const listEl = document.getElementById('vendorDocsList');
  const docs   = AppState.get().vaultDocs || [];
  if (listEl && docs.length > 0) {
    const iconMap = { GST:'🏛', GSTIN:'🏛', PAN:'📄', UDYAM:'🏭', ITR:'📊', ISO:'🏅', OEM:'📋', STARTUP:'🚀' };
    const bgMap   = { GST:'#DBEAFE', GSTIN:'#DBEAFE', PAN:'#EDE9FE', UDYAM:'#D1FAE5', ITR:'#D1FAE5', ISO:'#FEF3C7', OEM:'#E0E7FF', STARTUP:'#FCE7F3' };
    listEl.innerHTML = docs.map(d => `
      <div class="vendor-doc-row" onclick="showToast('Open vault to preview','warn',2000)"
           style="background:white;border:1px solid var(--slate-200);border-radius:var(--radius-xl);">
        <div class="vendor-doc-icon" style="background:${bgMap[d.type]||'var(--slate-100)'};">
          ${iconMap[d.type]||'📁'}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:0.85rem;font-weight:600;color:var(--navy-900);">${d.name}</div>
          <div style="font-size:0.72rem;color:var(--slate-400);font-family:'Courier New',monospace;">${d.number || d.type}</div>
        </div>
        <span class="badge badge-${d.status==='verified'?'emerald':d.status==='expiring_soon'?'amber':'slate'}" style="font-size:0.68rem;">
          ${d.status==='verified'?'Verified':d.status==='expiring_soon'?'Expiring':'Pending'}
        </span>
      </div>`).join('');
  }

  // ── Init audit result controller (audit-result.js) ────────────────
  if (window.AuditResult) AuditResult.init();

  // ── Wire Re-Verify to real API ────────────────────────────────────
  window.simulateFixAttach = async function (clauseCode) {
    const btn  = document.getElementById('fixAttachBtn');
    const prog = document.getElementById('reverifyProgress');
    if (btn)  { btn.disabled = true; btn.classList.add('loading'); btn.innerHTML = '<span class="spinner"></span> Verifying…'; }
    if (prog) prog.classList.add('visible');

    const rvIds = ['rv-1','rv-2','rv-3','rv-4'];
    for (let i = 0; i < rvIds.length; i++) {
      if (i > 0) document.getElementById(rvIds[i-1])?.classList.replace('active','done');
      document.getElementById(rvIds[i])?.classList.add('active');
      await new Promise(r => setTimeout(r, 600));
    }
    document.getElementById(rvIds[rvIds.length-1])?.classList.replace('active','done');

    try {
      const { audit } = await API.fetch('/api/audits/' + auditId + '/reverify', {
        method: 'POST',
        body:   { fixedClauseCode: clauseCode, summary: 'Fixed clause ' + clauseCode },
      });
      const st = AppState.get();
      const others = (st.audits || []).filter(a => (a._id || a.id) !== audit._id);
      AppState.set({ audits: [mapAudit(audit), ...others], activeAuditId: audit._id, selectedAuditId: audit._id });

      if (window.closeFixModal) closeFixModal();
      if (window._resultReRender) _resultReRender();

      const v     = audit.versions || [];
      const delta = v.length >= 2 ? v[v.length-1].score - v[0].score : 0;
      showToast('Re-Verify complete! Score ' + (delta >= 0 ? '+'+delta : delta) + ' pts ✓', 'success', 4000);
    } catch (err) {
      if (window.closeFixModal) closeFixModal();
      showToast(err.message, 'error');
    }
  };

  // ── Wire Declarations to real API ─────────────────────────────────
  window.attachDeclToAudit = async function () {
    const idx  = window._declActiveTab || 0;
    const ta   = document.getElementById('decl-text-' + idx);
    if (!ta) return;
    const KEYS = ['mii','nonBlacklisting','emd'];
    const body = {};
    body[KEYS[idx]] = ta.value;

    try {
      const { audit } = await API.fetch('/api/audits/' + auditId + '/declarations', {
        method: 'POST', body,
      });
      const st = AppState.get();
      const others = (st.audits || []).filter(a => (a._id || a.id) !== audit._id);
      AppState.set({ audits: [mapAudit(audit), ...others], activeAuditId: audit._id, selectedAuditId: audit._id });

      if (window.closeDeclarationsModal) closeDeclarationsModal();
      if (window._resultReRender) _resultReRender();
      showToast('Declaration attached ✓', 'success', 3000);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Track active declaration tab
  document.querySelectorAll('.decl-tab').forEach((t, i) => {
    t.addEventListener('click', () => { window._declActiveTab = i; });
  });
  window._declActiveTab = 0;

  // Download Report
  window.goToReport = function () {
    window.location.href = 'report.html?id=' + auditId;
  };

  // ── Helper ────────────────────────────────────────────────────────
  function mapAudit(a) {
    return Object.assign({}, a, { id: a._id });
  }

})();
