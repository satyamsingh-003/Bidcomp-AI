/**
 * BidCompAI — Report / A4 Certificate Page Controller
 * Fully wired to live /api/* endpoints.
 */
(async function () {
  'use strict';

  // ── Auth guard (bidder or buyer both allowed) ─────────────────────
  const session = await API.getSession();
  if (!session) {
    window.location.replace('login.html');
    return;
  }
  const { user, companyProfile } = session;

  // Role-aware back button
  const backBtn   = document.getElementById('backBtn');
  const backLabel = document.getElementById('backBtnLabel');
  const params    = new URLSearchParams(window.location.search);
  const auditId   = params.get('id') || sessionStorage.getItem('activeAuditId');

  if (backBtn && backLabel) {
    if (user.role === 'buyer') {
      backBtn.href          = 'buyer-evaluate.html';
      backLabel.textContent = '← Back to Evaluation Matrix';
    } else {
      backBtn.href          = auditId ? 'bidder-audit-result.html?id=' + auditId : 'bidder-audit-result.html';
      backLabel.textContent = '← Back to Scorecard';
    }
  }

  if (!auditId) return;  // report.html inline script will render from AppState

  // ── Fetch real audit and profile ─────────────────────────────────
  try {
    const { audit }   = await API.fetch('/api/audits/' + auditId);
    const profileResp = user.role === 'bidder' ? await API.fetch('/api/bidder/profile') : { profile: null };

    const st = AppState.get();
    AppState.set({
      audits:          [Object.assign({}, audit, { id: audit._id }), ...(st.audits||[]).filter(a => a._id !== audit._id)],
      activeAuditId:   audit._id,
      selectedAuditId: audit._id,
      companyProfile:  profileResp.profile || companyProfile || st.companyProfile,
    });

    // report.html has an inline DOMContentLoaded that calls populateReport().
    // We trigger it now that AppState is fresh.
    if (typeof window.populateReport === 'function') window.populateReport();

  } catch (err) {
    if (typeof showToast === 'function') showToast('Could not load report: ' + err.message, 'error');
  }

})();
