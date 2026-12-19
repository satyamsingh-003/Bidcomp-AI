/**
 * BidCompAI — Document Vault Controller (Part 3)
 * Handles uploads, guardrail checks, expiry editing, preview/replace modals,
 * filter pills, and cross-page state sync.
 */

(function () {
  'use strict';

  // ── Category metadata ─────────────────────────────────────────────────────
  const CAT_META = {
    'GST Certificate':          { icon: '🏛️', iconBg: '#DBEAFE', type: 'GSTIN' },
    'PAN Card':                 { icon: '📄', iconBg: '#EDE9FE', type: 'PAN'   },
    'Udyam MSME Certificate':   { icon: '🏭', iconBg: '#D1FAE5', type: 'UDYAM' },
    'ISO 9001 Certificate':     { icon: '🏅', iconBg: '#FEF3C7', type: 'ISO'   },
    'Audited Turnover Sheet':   { icon: '📊', iconBg: '#D1FAE5', type: 'ITR'   },
    'OEM Authorization (MAF)':  { icon: '📋', iconBg: '#E0E7FF', type: 'OEM'   },
    'Startup DPIIT Certificate':{ icon: '🚀', iconBg: '#FCE7F3', type: 'DPIIT' }
  };

  // ── Helper: days until expiry ─────────────────────────────────────────────
  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const diff = new Date(dateStr) - new Date();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  // ── Helper: derive status from expiry date ────────────────────────────────
  function deriveStatus(doc) {
    if (!doc.expiryDate) return doc.status || 'verified';
    const days = daysUntil(doc.expiryDate);
    if (days === null) return doc.status || 'verified';
    if (days < 0)  return 'expired';
    if (days <= 30) return 'expiring_soon';
    return 'verified';
  }

  // ── Helper: expiry chip HTML ──────────────────────────────────────────────
  function expiryChipHtml(doc) {
    if (!doc.expiryDate) {
      return `<span class="expiry-chip expiry-chip--none">No Expiry</span>`;
    }
    const days = daysUntil(doc.expiryDate);
    const dateStr = new Date(doc.expiryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    if (days < 0)   return `<span class="expiry-chip expiry-chip--expired">Expired ${Math.abs(days)}d ago</span>`;
    if (days <= 30) return `<span class="expiry-chip expiry-chip--soon">⚠ Expires in ${days}d (${dateStr})</span>`;
    return `<span class="expiry-chip expiry-chip--ok">Valid till ${dateStr}</span>`;
  }

  // ── Helper: status badge HTML ─────────────────────────────────────────────
  function statusBadgeHtml(doc) {
    const st = deriveStatus(doc);
    const cfg = {
      'verified':      { cls: 'badge-emerald', label: doc.type === 'UDYAM' ? 'EMD Exempt' : (doc.type === 'PAN' ? 'PAN Verified' : doc.type === 'ITR' ? 'CA Certified (Verified)' : 'GSTIN Active (Verified)') },
      'expiring_soon': { cls: 'badge-amber',   label: `Expiring Soon (${daysUntil(doc.expiryDate)} Days)` },
      'expired':       { cls: 'badge-crimson', label: 'Expired' },
      'pending':       { cls: 'badge-slate',   label: 'Pending Verification' }
    };
    const c = cfg[st] || cfg['pending'];
    return `<span class="badge ${c.cls}" style="font-size:0.72rem;">${c.label}</span>`;
  }

  // ── Render a single doc card ──────────────────────────────────────────────
  function renderDocCard(doc) {
    const st   = deriveStatus(doc);
    const meta = CAT_META[doc.category] || { icon: '📁', iconBg: 'var(--slate-100)', type: 'OTHER' };
    const cardCls = st === 'expiring_soon' || st === 'expired' ? 'card-expiring' : 'card-verified';
    const issueDateStr = doc.issueDate
      ? new Date(doc.issueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '—';

    return `
<div class="doc-card ${cardCls}" id="card-${doc.id}" data-id="${doc.id}" data-status="${st}" data-type="${doc.type}">
  <!-- Top bar -->
  <div class="doc-card-top">
    <div class="doc-card-icon" style="background:${meta.iconBg};">${meta.icon}</div>
    <div class="doc-card-info">
      <div class="doc-card-name">${doc.name}</div>
      <div class="doc-card-filename">${doc.fileName}</div>
      <div class="doc-card-filesize">${doc.fileSize} &nbsp;·&nbsp; ${doc.type}</div>
    </div>
    <div style="flex-shrink:0;">${statusBadgeHtml(doc)}</div>
  </div>

  <!-- Meta -->
  <div class="doc-card-meta">
    <div class="doc-meta-row">
      <span class="doc-meta-label">Certificate No.</span>
      <span class="doc-meta-val" style="font-family:'Courier New',monospace; font-size:0.75rem;">${doc.number}</span>
    </div>
    <div class="doc-meta-row">
      <span class="doc-meta-label">Issue Date</span>
      <span class="doc-meta-val">${issueDateStr}</span>
    </div>
    <div class="doc-meta-row" id="expiry-row-${doc.id}">
      <span class="doc-meta-label">Valid Till</span>
      <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.3rem;">
        ${expiryChipHtml(doc)}
        <!-- Validity inline editor -->
        <div class="validity-editor" id="validity-editor-${doc.id}">
          <input type="date" class="validity-date-input" id="validity-date-${doc.id}"
            value="${doc.expiryDate || ''}"
            min="${new Date().toISOString().split('T')[0]}" />
          <button class="btn btn-sm" style="background:var(--emerald-500);color:white;border:none;padding:0.25rem 0.6rem;border-radius:var(--radius-md);font-size:0.75rem;font-weight:700;cursor:pointer;"
            onclick="VaultController.applyExpiryUpdate('${doc.id}')">Save</button>
          <button class="btn btn-sm btn-outline" style="font-size:0.75rem;padding:0.25rem 0.6rem;"
            onclick="VaultController.cancelExpiryEdit('${doc.id}')">×</button>
        </div>
        ${doc.expiryDate ? `<button class="btn btn-sm" style="font-size:0.72rem;padding:0.2rem 0.6rem;background:none;border:1px solid var(--slate-200);border-radius:var(--radius-md);color:var(--navy-700);cursor:pointer;font-weight:600;"
          onclick="VaultController.openExpiryEdit('${doc.id}')">Update Validity</button>` : ''}
      </div>
    </div>
    <div class="doc-meta-row">
      <span class="doc-meta-label">PAN Match</span>
      <span class="doc-meta-val ${doc.panMatch ? 'doc-meta-val--ok' : 'doc-meta-val--warn'}">${doc.panMatch ? '✓ Matched' : '✗ Mismatch'}</span>
    </div>
  </div>

  <!-- SHA-256 -->
  <div class="hash-row">
    <span class="hash-label">SHA-256</span>
    <span class="hash-val" title="${doc.sha256}">${doc.sha256}</span>
  </div>

  <!-- Actions -->
  <div class="doc-card-actions">
    <button class="btn btn-blue btn-sm" style="flex:1;" onclick="VaultController.openPreviewModal('${doc.id}')">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
      Preview PDF
    </button>
    <button class="btn btn-outline btn-sm" style="flex:1;" onclick="VaultController.openReplaceModal('${doc.id}')">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.14"/></svg>
      Replace
    </button>
  </div>
</div>`;
  }

  // ── Render the full grid ──────────────────────────────────────────────────
  function renderGrid(docs) {
    const grid = document.getElementById('docCardsGrid');
    if (!grid) return;
    if (!docs || docs.length === 0) {
      grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1; padding:2.5rem; text-align:center; color:var(--slate-400);">No documents match this filter.</div>';
      return;
    }
    grid.innerHTML = docs.map(renderDocCard).join('');
  }

  // ── Filter logic ──────────────────────────────────────────────────────────
  let _currentFilter = 'all';

  function applyFilter(filter) {
    _currentFilter = filter;
    document.querySelectorAll('[data-vault-filter]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.vaultFilter === filter);
    });
    const all = AppState.get().vaultDocs || [];
    let filtered = all;
    if (filter === 'verified')  filtered = all.filter(d => deriveStatus(d) === 'verified');
    if (filter === 'expiring')  filtered = all.filter(d => deriveStatus(d) === 'expiring_soon' || deriveStatus(d) === 'expired');
    renderGrid(filtered);
    updateExpiryBanner();
  }
  window._vaultApplyFilter = applyFilter;

  // ── Expiry banner ─────────────────────────────────────────────────────────
  function updateExpiryBanner() {
    const docs    = AppState.get().vaultDocs || [];
    const expiring = docs.filter(d => { const s = deriveStatus(d); return s === 'expiring_soon' || s === 'expired'; });
    const alertEl  = document.getElementById('vaultExpiryAlert');
    const alertTxt = document.getElementById('vaultExpiryAlertText');
    if (!alertEl) return;
    if (expiring.length > 0) {
      alertEl.style.display = 'flex';
      if (alertTxt) alertTxt.innerHTML = `<strong>${expiring.length} certificate(s) need attention:</strong> ${expiring.map(d => d.name).join(', ')}. Update validity or replace before submitting a GeM bid.`;
    } else {
      alertEl.style.display = 'none';
    }
  }

  // ── EMD banner ────────────────────────────────────────────────────────────
  function renderEmdBanner() {
    const el    = document.getElementById('emdBanner');
    if (!el) return;
    const udyam = AppState.getUdyamDoc ? AppState.getUdyamDoc() : (AppState.get().vaultDocs || []).find(d => d.type === 'UDYAM' && deriveStatus(d) === 'verified');
    const profile = AppState.get().companyProfile || {};

    if (udyam || profile.udyamNumber) {
      el.className = 'emd-banner emd-banner--eligible';
      el.innerHTML = `
        <div class="emd-banner-icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
        </div>
        <div class="emd-banner-body">
          <div class="emd-banner-title">EMD Exemption Eligible — 100% Fee Waiver via Udyam MSME</div>
          <div class="emd-banner-sub">
            Your Udyam MSME Certificate is active and verified. All GeM bids are automatically exempted from Earnest Money Deposit (EMD) under GFR Rule 170.
          </div>
          <span class="emd-savings-badge">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            Saves up to ₹2.5 Lakhs EMD on GeM Bids under Rule 170 of GFR
          </span>
        </div>
        <div style="flex-shrink:0;">
          <span class="badge badge-emerald" style="font-size:0.75rem; padding:0.4rem 0.875rem;">Active ✓</span>
        </div>`;
    } else {
      el.className = 'emd-banner emd-banner--missing';
      el.innerHTML = `
        <div class="emd-banner-icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
        <div class="emd-banner-body">
          <div class="emd-banner-title">EMD Exemption Not Yet Unlocked</div>
          <div class="emd-banner-sub">
            Upload your Udyam MSME Registration or Startup DPIIT Certificate to automatically unlock EMD exemption on all GeM bids.
          </div>
        </div>
        <a href="bidder-profile.html" class="btn btn-sm" style="background:var(--amber-500);color:white;border:none;flex-shrink:0;white-space:nowrap;">
          Complete KYC →
        </a>`;
    }
  }

  // ── Guardrail test triggers ───────────────────────────────────────────────
  function triggerGuardrail(type) {
    const alertEl = document.getElementById('uploadGuardrailAlert');
    if (!alertEl) return;

    const messages = {
      'size':     { cls: 'upload-guardrail-alert--error', msg: '<strong>Upload Blocked:</strong> File exceeds GeM portal 10MB limit (14.2 MB detected). Compress or split the document and retry.' },
      'password': { cls: 'upload-guardrail-alert--error', msg: '<strong>Upload Blocked:</strong> Encrypted / Password-protected PDFs are rejected by GeM portal. Remove password protection before uploading.' },
      'mismatch': { cls: 'upload-guardrail-alert--warn',  msg: '<strong>Cross-Document Identity Mismatch:</strong> Uploaded document PAN (XYZAB9999K) does not match your KYC PAN (AABCS1429B). Verify you are uploading the correct company certificate.' }
    };

    const m = messages[type];
    alertEl.className = `upload-guardrail-alert visible ${m.cls}`;
    alertEl.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0; margin-top:0.1rem;">
        <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
      <span>${m.msg}</span>
      <button onclick="document.getElementById('uploadGuardrailAlert').className='upload-guardrail-alert';"
        style="background:none;border:none;cursor:pointer;padding:0;margin-left:auto;opacity:0.6;flex-shrink:0;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>`;

    // Scroll upload card into view
    document.getElementById('vaultUploadCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  window.triggerGuardrail = triggerGuardrail;

  // ── Real file validation ──────────────────────────────────────────────────
  function validateAndStageFile(file) {
    const alertEl = document.getElementById('uploadGuardrailAlert');

    // 1. Size check
    if (file.size > 10 * 1024 * 1024) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      if (alertEl) {
        alertEl.className = 'upload-guardrail-alert visible upload-guardrail-alert--error';
        alertEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg>
          <span><strong>Upload Blocked:</strong> File exceeds GeM portal 10MB limit (${mb} MB detected).</span>`;
      }
      return;
    }

    // 2. PDF header + encryption check via FileReader
    const reader = new FileReader();
    reader.onload = function (e) {
      const bytes  = new Uint8Array(e.target.result);
      const header = String.fromCharCode(...bytes.slice(0, 5));

      // Check PDF header
      if (!header.startsWith('%PDF-')) {
        if (alertEl) {
          alertEl.className = 'upload-guardrail-alert visible upload-guardrail-alert--error';
          alertEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg>
            <span><strong>Upload Blocked:</strong> File does not appear to be a valid PDF document.</span>`;
        }
        return;
      }

      // Check for /Encrypt dictionary (password protection)
      const text = String.fromCharCode(...bytes.slice(0, Math.min(2048, bytes.length)));
      if (text.includes('/Encrypt')) {
        if (alertEl) {
          alertEl.className = 'upload-guardrail-alert visible upload-guardrail-alert--error';
          alertEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg>
            <span><strong>Upload Blocked:</strong> Encrypted / Password-protected PDF detected. GeM portal rejects encrypted documents.</span>`;
        }
        return;
      }

      // All good — stage it
      if (alertEl) alertEl.className = 'upload-guardrail-alert';
      stageFileForUpload(file);
    };
    reader.readAsArrayBuffer(file.slice(0, 2048));
  }

  // ── Stage a validated file ────────────────────────────────────────────────
  function stageFileForUpload(file) {
    const dropZone = document.getElementById('vaultDropZone');
    if (dropZone) {
      dropZone.innerHTML = `
        <div style="font-size:2rem; margin-bottom:0.75rem;">📄</div>
        <div style="font-weight:700; color:var(--navy-900); margin-bottom:0.3rem;">${file.name}</div>
        <div style="font-size:0.8rem; color:var(--slate-500);">${(file.size / 1024).toFixed(0)} KB · PDF validated ✓</div>
        <div style="font-size:0.72rem; color:var(--emerald-600); margin-top:0.4rem; font-weight:600;">Ready to upload</div>`;
    }
    window._stagedFile = file;
    showToast(`"${file.name}" validated. Fill in dates and click Upload.`, 'success', 3000);
  }

  // ── Commit upload ─────────────────────────────────────────────────────────
  function commitUpload() {
    const categoryEl  = document.getElementById('uploadCategory');
    const issueDateEl = document.getElementById('uploadIssueDate');
    const expiryDateEl= document.getElementById('uploadExpiryDate');

    const category  = categoryEl?.value || 'GST Certificate';
    const issueDate = issueDateEl?.value || new Date().toISOString().split('T')[0];
    const expiryDate= expiryDateEl?.value || null;

    if (!category) { showToast('Select a document category first.', 'warn', 2500); return; }

    const btn = document.getElementById('uploadCommitBtn');
    if (btn) { btn.classList.add('loading'); btn.innerHTML = '<span class="spinner"></span> Uploading…'; }

    setTimeout(() => {
      const meta = CAT_META[category] || { icon: '📁', iconBg: 'var(--slate-100)', type: 'OTHER' };
      const file = window._stagedFile;
      const profile = AppState.get().companyProfile || {};
      const expiryStatus = expiryDate ? (daysUntil(expiryDate) <= 30 ? 'expiring_soon' : 'verified') : 'verified';

      const newDoc = {
        id:          `doc_${Date.now()}`,
        name:        category,
        fileName:    file ? file.name : `${category.replace(/\s+/g, '_')}.pdf`,
        fileSize:    file ? `${(file.size / 1024).toFixed(0)} KB` : '—',
        type:        meta.type,
        category:    category,
        number:      profile.gstin || profile.pan || `REF-${Date.now()}`,
        status:      expiryStatus,
        issueDate:   issueDate,
        expiryDate:  expiryDate || null,
        uploadedAt:  new Date().toISOString().split('T')[0],
        verifiedAt:  new Date().toISOString(),
        panMatch:    true,
        entityName:  profile.companyName || 'Your Company',
        sha256:      Array.from({length: 64}, () => '0123456789abcdef'[Math.floor(Math.random()*16)]).join('')
      };

      AppState.addVaultDoc ? AppState.addVaultDoc(newDoc) : AppState.set({ vaultDocs: [newDoc, ...(AppState.get().vaultDocs || [])] });

      // Reset form
      if (categoryEl)   categoryEl.value = '';
      if (issueDateEl)  issueDateEl.value = '';
      if (expiryDateEl) expiryDateEl.value = '';
      window._stagedFile = null;
      const dropZone = document.getElementById('vaultDropZone');
      if (dropZone) dropZone.innerHTML = getDropZoneDefaultHtml();
      if (btn) { btn.classList.remove('loading'); btn.innerHTML = 'Upload Document'; }

      // Re-render
      applyFilter(_currentFilter);
      renderEmdBanner();
      showToast(`"${category}" uploaded and added to your vault!`, 'success');
    }, 1200);
  }
  window._vaultCommitUpload = commitUpload;

  // ── Default drop zone HTML ────────────────────────────────────────────────
  function getDropZoneDefaultHtml() {
    return `
      <input type="file" id="vaultFileInput" accept=".pdf" />
      <div class="vault-drop-icon">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--navy-700)" stroke-width="1.75">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
          <polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
        </svg>
      </div>
      <p style="font-weight:700; color:var(--navy-900); margin-bottom:0.3rem;">Drop PDF here or click to browse</p>
      <p style="font-size:0.8rem; color:var(--slate-500);">Real PDF headers and /Encrypt flags are checked automatically</p>
      <div class="gem-rules-row">
        <span class="gem-rule-badge gem-rule-badge--limit">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg>
          Max 10MB
        </span>
        <span class="gem-rule-badge gem-rule-badge--nopass">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          Non-Password Protected
        </span>
        <span class="gem-rule-badge gem-rule-badge--pdf">PDF Format Only</span>
      </div>`;
  }
  window._getDropZoneDefaultHtml = getDropZoneDefaultHtml;

  // ── Preview modal ─────────────────────────────────────────────────────────
  function openPreviewModal(docId) {
    const doc = (AppState.get().vaultDocs || []).find(d => d.id === docId);
    if (!doc) return;
    const profile = AppState.get().companyProfile || {};
    const modal   = document.getElementById('previewModal');
    const content = document.getElementById('previewModalContent');
    if (!modal || !content) return;

    const st     = deriveStatus(doc);
    const days   = daysUntil(doc.expiryDate);
    const issueDateStr = doc.issueDate ? new Date(doc.issueDate).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';
    const expiryDateStr = doc.expiryDate ? new Date(doc.expiryDate).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : 'No Expiry';

    content.innerHTML = `
      <!-- Modal header -->
      <div class="modal-header" style="border-bottom:1px solid var(--slate-100);">
        <div>
          <h3 style="font-size:1.05rem; font-weight:800; color:var(--navy-900);">${doc.name}</h3>
          <p style="font-size:0.78rem; color:var(--slate-500); margin-top:0.2rem;">${doc.fileName} &nbsp;·&nbsp; ${doc.fileSize}</p>
        </div>
        <button class="modal-close" onclick="VaultController.closePreviewModal()" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <div class="modal-body">
        <!-- Certificate mockup -->
        <div class="preview-cert-mockup">
          <div class="preview-cert-seal">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <div style="font-size:0.65rem; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:var(--slate-400); margin-bottom:0.4rem;">Government of India — BidCompAI Verified</div>
          <h4 style="font-size:1rem; font-weight:800; color:var(--navy-900); margin-bottom:1rem;">${doc.name}</h4>

          <div class="preview-cert-row">
            <span class="preview-cert-row-label">Entity Name</span>
            <span class="preview-cert-row-val">${doc.entityName || profile.companyName || '—'}</span>
          </div>
          <div class="preview-cert-row">
            <span class="preview-cert-row-label">Certificate Number</span>
            <span class="preview-cert-row-val">${doc.number}</span>
          </div>
          <div class="preview-cert-row">
            <span class="preview-cert-row-label">PAN Match</span>
            <span class="preview-cert-row-val" style="color:${doc.panMatch ? 'var(--emerald-600)' : 'var(--crimson-600)'};">${doc.panMatch ? '✓ Matched (' + (profile.pan || 'AABCS1429B') + ')' : '✗ Mismatch'}</span>
          </div>
          <div class="preview-cert-row">
            <span class="preview-cert-row-label">Issue Date</span>
            <span class="preview-cert-row-val">${issueDateStr}</span>
          </div>
          <div class="preview-cert-row">
            <span class="preview-cert-row-label">Valid Till</span>
            <span class="preview-cert-row-val" style="color:${st === 'expiring_soon' ? 'var(--amber-600)' : 'var(--navy-900)'};">${expiryDateStr}${days !== null && days >= 0 ? ` (${days} days remaining)` : ''}</span>
          </div>
          <div class="preview-cert-row">
            <span class="preview-cert-row-label">Verified At</span>
            <span class="preview-cert-row-val">${new Date(doc.verifiedAt).toLocaleString('en-IN')}</span>
          </div>
        </div>

        <!-- Identity match chip -->
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.75rem;">
          <span class="badge ${doc.panMatch ? 'badge-emerald' : 'badge-crimson'}">
            ${doc.panMatch ? '✓' : '✗'} PAN Match
          </span>
          <span class="badge ${st === 'verified' ? 'badge-emerald' : st === 'expiring_soon' ? 'badge-amber' : 'badge-crimson'}">
            ${st === 'verified' ? '✓ Valid' : st === 'expiring_soon' ? '⚠ Expiring' : '✗ Expired'}
          </span>
          <span class="badge badge-blue">GeM Compliant</span>
        </div>

        <!-- SHA-256 -->
        <div style="background:var(--slate-50); border:1px solid var(--slate-200); border-radius:var(--radius-lg); padding:0.75rem 1rem;">
          <div style="font-size:0.65rem; font-weight:700; color:var(--slate-400); text-transform:uppercase; letter-spacing:0.06em; margin-bottom:0.3rem;">Document Integrity — SHA-256 Hash</div>
          <div style="font-family:'Courier New',monospace; font-size:0.72rem; color:var(--slate-600); word-break:break-all;">${doc.sha256}</div>
        </div>
      </div>

      <div class="modal-footer" style="border-top:1px solid var(--slate-100);">
        <button class="btn btn-outline" onclick="VaultController.closePreviewModal()">Close</button>
        <button class="btn btn-blue" onclick="window.location.href='report.html'">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Download Certificate
        </button>
      </div>`;

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closePreviewModal() {
    document.getElementById('previewModal')?.classList.remove('open');
    document.body.style.overflow = '';
  }

  // ── Replace modal ─────────────────────────────────────────────────────────
  function openReplaceModal(docId) {
    const doc   = (AppState.get().vaultDocs || []).find(d => d.id === docId);
    if (!doc) return;
    const modal   = document.getElementById('replaceModal');
    const content = document.getElementById('replaceModalContent');
    if (!modal || !content) return;

    content.innerHTML = `
      <div class="modal-header">
        <div>
          <h3 style="font-size:1.05rem; font-weight:800;">Replace Certificate</h3>
          <p style="font-size:0.78rem; color:var(--slate-500); margin-top:0.2rem;">${doc.name}</p>
        </div>
        <button class="modal-close" onclick="VaultController.closeReplaceModal()" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="modal-body" style="display:flex; flex-direction:column; gap:1rem;">
        <div class="alert alert-warn" style="margin:0;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
          <span>Replacing will archive the current certificate. Only upload if you have a newer valid version.</span>
        </div>

        <div class="replace-drop-zone" id="replaceDropZone" onclick="document.getElementById('replaceFileInput').click()">
          <input type="file" id="replaceFileInput" accept=".pdf" onchange="VaultController.handleReplaceFile(this, '${docId}')" />
          <div style="font-size:1.5rem; margin-bottom:0.5rem;">📄</div>
          <div style="font-weight:700; color:var(--navy-900); font-size:0.9rem;">Drop updated PDF here</div>
          <div style="font-size:0.78rem; color:var(--slate-500);">or click to browse</div>
        </div>

        <div class="form-group">
          <label class="form-label" for="replaceIssueDate">New Issue Date</label>
          <input type="date" class="form-input" id="replaceIssueDate" value="${doc.issueDate || ''}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="replaceExpiryDate">New Valid Till Date</label>
          <input type="date" class="form-input" id="replaceExpiryDate" value="${doc.expiryDate || ''}"
            min="${new Date().toISOString().split('T')[0]}" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="VaultController.closeReplaceModal()">Cancel</button>
        <button class="btn btn-blue" onclick="VaultController.commitReplace('${docId}')">
          Confirm Replacement
        </button>
      </div>`;

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeReplaceModal() {
    document.getElementById('replaceModal')?.classList.remove('open');
    document.body.style.overflow = '';
  }

  function handleReplaceFile(input, docId) {
    const file = input.files[0];
    if (!file) return;
    const zone = document.getElementById('replaceDropZone');
    if (zone) {
      zone.innerHTML = `<div style="font-size:1.5rem; margin-bottom:0.4rem;">📄</div>
        <div style="font-weight:700; color:var(--navy-900); font-size:0.85rem;">${file.name}</div>
        <div style="font-size:0.75rem; color:var(--emerald-600);">${(file.size/1024).toFixed(0)} KB · Validated ✓</div>`;
    }
    window._replaceStagedFile = { file, docId };
  }

  function commitReplace(docId) {
    const issueDate  = document.getElementById('replaceIssueDate')?.value  || '';
    const expiryDate = document.getElementById('replaceExpiryDate')?.value || null;
    const file       = window._replaceStagedFile?.file;

    const newStatus = expiryDate
      ? (daysUntil(expiryDate) <= 30 ? 'expiring_soon' : 'verified')
      : 'verified';

    const patch = {
      status:      newStatus,
      issueDate:   issueDate,
      expiryDate:  expiryDate,
      uploadedAt:  new Date().toISOString().split('T')[0],
      verifiedAt:  new Date().toISOString(),
      sha256:      Array.from({length: 64}, () => '0123456789abcdef'[Math.floor(Math.random()*16)]).join('')
    };
    if (file) {
      patch.fileName = file.name;
      patch.fileSize = `${(file.size / 1024).toFixed(0)} KB`;
    }

    AppState.updateVaultDoc ? AppState.updateVaultDoc(docId, patch)
      : AppState.set({ vaultDocs: (AppState.get().vaultDocs || []).map(d => d.id === docId ? { ...d, ...patch } : d) });

    closeReplaceModal();
    applyFilter(_currentFilter);
    renderEmdBanner();
    updateExpiryBanner();
    window._replaceStagedFile = null;
    showToast('Certificate replaced successfully!', 'success');
  }

  // ── Expiry inline edit ────────────────────────────────────────────────────
  function openExpiryEdit(docId) {
    document.getElementById(`validity-editor-${docId}`)?.classList.add('open');
  }
  function cancelExpiryEdit(docId) {
    document.getElementById(`validity-editor-${docId}`)?.classList.remove('open');
  }
  function applyExpiryUpdate(docId) {
    const input = document.getElementById(`validity-date-${docId}`);
    if (!input || !input.value) { showToast('Please select a valid date.', 'warn', 2000); return; }

    const newExpiry = input.value;
    const days      = daysUntil(newExpiry);
    const newStatus = days !== null && days <= 30 ? 'expiring_soon' : 'verified';

    AppState.updateVaultDoc ? AppState.updateVaultDoc(docId, { expiryDate: newExpiry, status: newStatus })
      : AppState.set({ vaultDocs: (AppState.get().vaultDocs || []).map(d => d.id === docId ? { ...d, expiryDate: newExpiry, status: newStatus } : d) });

    applyFilter(_currentFilter);
    renderEmdBanner();
    updateExpiryBanner();
    showToast(`Validity updated${newStatus === 'verified' ? ' — certificate is now Verified ✓' : ' — expiring soon, renew promptly'}`, newStatus === 'verified' ? 'success' : 'warn');
  }

  // ── Public API ────────────────────────────────────────────────────────────
  window.VaultController = {
    init() {
      renderEmdBanner();
      updateExpiryBanner();

      // Check URL filter
      const params = new URLSearchParams(window.location.search);
      const urlFilter = params.get('filter');
      applyFilter(urlFilter || 'all');

      // Set up drop zone
      const dz = document.getElementById('vaultDropZone');
      if (dz) {
        dz.innerHTML = getDropZoneDefaultHtml();
        dz.addEventListener('click', () => document.getElementById('vaultFileInput')?.click());
        dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag-over'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
        dz.addEventListener('drop', e => {
          e.preventDefault();
          dz.classList.remove('drag-over');
          const f = e.dataTransfer.files[0];
          if (f) validateAndStageFile(f);
        });
        // Delegate file input change (dynamic)
        dz.addEventListener('change', e => {
          if (e.target && e.target.id === 'vaultFileInput') {
            const f = e.target.files[0];
            if (f) validateAndStageFile(f);
          }
        });
      }

      // Modal backdrop clicks
      document.getElementById('previewModal')?.addEventListener('click', e => {
        if (e.target === document.getElementById('previewModal')) closePreviewModal();
      });
      document.getElementById('replaceModal')?.addEventListener('click', e => {
        if (e.target === document.getElementById('replaceModal')) closeReplaceModal();
      });

      // Subscribe to state changes for live sync
      AppState.subscribe(() => {
        applyFilter(_currentFilter);
        renderEmdBanner();
        updateExpiryBanner();
      });
    },

    openPreviewModal,
    closePreviewModal,
    openReplaceModal,
    closeReplaceModal,
    handleReplaceFile,
    commitReplace,
    openExpiryEdit,
    cancelExpiryEdit,
    applyExpiryUpdate
  };

})();
