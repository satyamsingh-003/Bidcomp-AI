/**
 * BidCompAI — Document Vault Page Controller
 * Fully wired to live /api/bidder/vault* endpoints.
 */
(async function () {
  'use strict';

  // ── Auth guard ────────────────────────────────────────────────────
  const session = await API.requireAuth('bidder');
  if (!session) return;

  // ── Helpers ───────────────────────────────────────────────────────
  function mapDoc(d) {
    // Map MongoDB VaultDoc → shape expected by vault.js VaultController
    return {
      id:         d._id,
      _apiId:     d._id,
      name:       d.title,
      fileName:   d.fileName,
      fileSize:   fmtSize(d.fileSizeBytes),
      type:       d.category,
      category:   d.category,
      number:     d.extractedGstin || d.extractedPan || d.fileName,
      status:     d.status === 'expiring' ? 'expiring_soon' : d.status,
      issueDate:  d.issueDate  ? d.issueDate.substring(0, 10)  : null,
      expiryDate: d.validTill  ? d.validTill.substring(0, 10)  : null,
      uploadedAt: d.createdAt  ? d.createdAt.substring(0, 10)  : null,
      verifiedAt: d.updatedAt  || d.createdAt,
      panMatch:   true,
      entityName: '',
      sha256:     'server-verified',
    };
  }

  function fmtSize(b) {
    if (!b) return '—';
    return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';
  }

  // ── Load & inject docs into AppState so VaultController renders them
  async function reloadDocs() {
    try {
      const qs  = window.location.search;
      const url = '/api/bidder/vault' + (qs || '');
      const { docs } = await API.fetch(url);
      AppState.set({ vaultDocs: (docs || []).map(mapDoc) });
    } catch (err) {
      if (typeof showToast === 'function') showToast('Could not load vault: ' + err.message, 'error');
    }
  }

  await reloadDocs();

  // ── Init vault UI (vault.js) now that AppState has real docs ──────
  if (window.VaultController) {
    VaultController.init();

    // Patch filter to also update count label
    const origApply = window._vaultApplyFilter;
    window._vaultApplyFilter = function (filter) {
      origApply(filter);
      const docs = AppState.get().vaultDocs || [];
      let cnt = docs.length;
      if (filter === 'verified')  cnt = docs.filter(d => d.status === 'verified').length;
      if (filter === 'expiring')  cnt = docs.filter(d => d.status === 'expiring_soon' || d.status === 'expired').length;
      const lbl = document.getElementById('docCountLabel');
      if (lbl) lbl.textContent = `Showing ${cnt} document${cnt !== 1 ? 's' : ''}`;
    };
    window._vaultApplyFilter('all');
  }

  // ── Override upload commit to call real API ───────────────────────
  window._vaultCommitUpload = async function () {
    const catEl    = document.getElementById('uploadCategory');
    const issueEl  = document.getElementById('uploadIssueDate');
    const expiryEl = document.getElementById('uploadExpiryDate');
    const commitBtn= document.getElementById('uploadCommitBtn');

    const category = catEl?.value || '';
    if (!category) { showToast('Select a document category first.', 'warn', 2500); return; }

    const file = window._stagedFile;
    if (!file)  { showToast('Drop or select a PDF file first.', 'warn', 2500); return; }

    const CAT_MAP = {
      'GST Certificate': 'GST', 'PAN Card': 'PAN',
      'Udyam MSME Certificate': 'UDYAM', 'ISO 9001 Certificate': 'ISO',
      'Audited Turnover Sheet': 'TURNOVER', 'OEM Authorization (MAF)': 'OEM',
      'Startup DPIIT Certificate': 'STARTUP',
    };
    const apiCat = CAT_MAP[category] || 'GST';

    if (commitBtn) { commitBtn.classList.add('loading'); commitBtn.innerHTML = '<span class="spinner"></span> Uploading…'; }

    const fd = new FormData();
    fd.append('file',      file, file.name);
    fd.append('category',  apiCat);
    fd.append('title',     category);
    if (issueEl?.value)  fd.append('issueDate', issueEl.value);
    if (expiryEl?.value) fd.append('validTill', expiryEl.value);

    try {
      await API.fetch('/api/bidder/vault/upload', { method: 'POST', body: fd });

      // Reset form
      if (catEl)    catEl.value    = '';
      if (issueEl)  issueEl.value  = '';
      if (expiryEl) expiryEl.value = '';
      window._stagedFile = null;
      const dz = document.getElementById('vaultDropZone');
      if (dz && window._getDropZoneDefaultHtml) dz.innerHTML = _getDropZoneDefaultHtml();
      if (commitBtn) { commitBtn.classList.remove('loading'); commitBtn.innerHTML = 'Upload Document'; }

      // Reload and re-render
      await reloadDocs();
      if (window._vaultApplyFilter) _vaultApplyFilter('all');
      showToast('Document uploaded and verified!', 'success');

    } catch (err) {
      if (commitBtn) { commitBtn.classList.remove('loading'); commitBtn.innerHTML = 'Upload Document'; }
      const alertEl = document.getElementById('uploadGuardrailAlert');
      if (alertEl) {
        alertEl.className = 'upload-guardrail-alert visible upload-guardrail-alert--error';
        alertEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg><span>${err.message}</span>`;
      } else {
        showToast(err.message, 'error');
      }
    }
  };

  // ── Override expiry update to call real API ───────────────────────
  if (window.VaultController) {
    VaultController.applyExpiryUpdate = async function (docId) {
      const inp = document.getElementById('validity-date-' + docId);
      if (!inp?.value) { showToast('Select a valid date.', 'warn', 2000); return; }

      const st  = AppState.get();
      const doc = (st.vaultDocs || []).find(d => d.id === docId || d._apiId === docId);
      const apiId = doc?._apiId || docId;

      try {
        await API.fetch('/api/bidder/vault/' + apiId + '/expiry', {
          method: 'PATCH', body: { validTill: inp.value },
        });
        await reloadDocs();
        if (window._vaultApplyFilter) _vaultApplyFilter('all');
        showToast('Validity updated ✓', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  }

})();
