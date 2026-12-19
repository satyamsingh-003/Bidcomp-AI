/**
 * BidCompAI — New Bid Audit Wizard Page Controller
 * Wires the wizard Run button, vault checklist, and recent audits
 * to live /api/* endpoints.
 *
 * IMPORTANT: window._wizRunScan is overridden SYNCHRONOUSLY at the bottom
 * of this file (outside any async IIFE) so it is always registered before
 * the user reaches Step 4, regardless of how quickly requireAuth resolves.
 */

/* ══════════════════════════════════════════════════════════════════════════
   SYNCHRONOUS OVERRIDE — registered immediately when script loads
   Replaces the AppState-based local scan in audit-wizard.js with a real
   API call that uploads the PDF, calls Gemini, and renders the scorecard.
   ══════════════════════════════════════════════════════════════════════════ */
window._wizRunScan = async function () {
  const modal = document.getElementById('scanExecModal');
  if (modal) modal.classList.add('open');
  document.body.style.overflow = 'hidden';

  // Reset stages and scorecard
  [1, 2, 3].forEach(n => {
    const el = document.getElementById('scan-stage-' + n);
    if (el) el.className = 'scan-stage';
  });
  const revealEl = document.getElementById('scoreReveal');
  if (revealEl) revealEl.classList.remove('visible');
  const bar = document.getElementById('scanExecBar');
  if (bar) bar.style.width = '0%';

  // Stage 1 — immediately
  const stage1 = document.getElementById('scan-stage-1');
  if (stage1) {
    stage1.classList.add('stage-active');
    const sub = stage1.querySelector('.scan-stage-sub');
    if (sub) sub.textContent = 'Verifying PAN/GSTIN cross-document consistency…';
  }
  if (bar) bar.style.width = '30%';

  try {
    // Gather what the wizard has selected
    const presetId     = window._wizardPresetId;
    const uploadedFile = window._wizardUploadedFile;

    // Build request body
    let body;
    if (uploadedFile) {
      body = new FormData();
      body.append('file', uploadedFile, uploadedFile.name);
    } else if (presetId) {
      body = { presetId };
    } else {
      // Fall back to preset A if nothing was chosen (e.g. bid ID manually entered)
      body = { presetId: 'presetA' };
    }

    // Stage 2 — certificate check
    await new Promise(r => setTimeout(r, 900));
    if (stage1) stage1.classList.replace('stage-active', 'stage-done');
    const stage2 = document.getElementById('scan-stage-2');
    if (stage2) {
      stage2.classList.add('stage-active');
      const sub = stage2.querySelector('.scan-stage-sub');
      if (sub) sub.textContent = 'Checking certificate expiry against GeM bid deadline…';
    }
    if (bar) bar.style.width = '60%';

    // ── Call the authenticated backend audit endpoint ─────────────────
    const result = await API.fetch('/api/audits/run', { method: 'POST', body });

    // Stage 3 — scoring
    if (stage2) stage2.classList.replace('stage-active', 'stage-done');
    const stage3 = document.getElementById('scan-stage-3');
    if (stage3) {
      stage3.classList.add('stage-active');
      const sub = stage3.querySelector('.scan-stage-sub');
      if (sub) sub.textContent = 'Generating compliance score and fix checklist…';
    }
    if (bar) bar.style.width = '90%';

    await new Promise(r => setTimeout(r, 500));
    if (stage3) stage3.classList.replace('stage-active', 'stage-done');
    if (bar) bar.style.width = '100%';

    // ── Render scorecard ───────────────────────────────────────────────
    const audit = result.audit;
    if (!audit) throw new Error('Backend returned no audit data');

    const score = audit.score || 0;
    sessionStorage.setItem('activeAuditId', audit._id);

    const reveal = document.getElementById('scoreReveal');
    if (reveal) {
      // Unhide the scorecard section
      reveal.classList.add('visible');

      // Animate the ring
      const ring = document.getElementById('scanResultRing');
      if (ring) {
        const circ = 2 * Math.PI * 45;
        ring.setAttribute('stroke-dasharray', circ);
        ring.setAttribute('stroke-dashoffset', circ);
        setTimeout(() => {
          ring.style.strokeDashoffset = circ * (1 - score / 100);
          ring.style.transition = 'stroke-dashoffset 1.2s ease';
        }, 100);
      }

      // Score number
      const scoreEl = document.getElementById('scanResultScore');
      if (scoreEl) scoreEl.textContent = score;

      // Status label
      const statusEl = document.getElementById('scanResultStatus');
      if (statusEl) {
        statusEl.textContent = score >= 85 ? '✓ Compliant — Ready to Submit'
          : score >= 65 ? '⚠ Warning — Review Required'
          : '✗ High Risk — Do Not Submit';
        statusEl.style.color = score >= 85 ? 'var(--emerald-600)'
          : score >= 65 ? 'var(--amber-600)' : 'var(--crimson-600)';
      }

      // Summary line
      const summEl = document.getElementById('scanResultSummary');
      if (summEl) {
        const passed   = (audit.clauses || []).filter(c => c.status === 'pass').length;
        const warnings = (audit.clauses || []).filter(c => c.status === 'warn').length;
        const failed   = (audit.clauses || []).filter(c => c.status === 'fail').length;
        summEl.textContent = `${passed} passed · ${warnings} warnings · ${failed} failures`;
      }
    }

  } catch (err) {
    // Close modal on error and show toast
    document.getElementById('scanExecModal')?.classList.remove('open');
    document.body.style.overflow = '';
    if (typeof showToast === 'function') {
      showToast('Scan failed: ' + err.message, 'error');
    } else {
      alert('Scan failed: ' + err.message);
    }
  }
};

/* ══════════════════════════════════════════════════════════════════════════
   ASYNC INIT — auth guard + sidebar data loading
   Runs after the synchronous override above, so _wizRunScan is always set.
   ══════════════════════════════════════════════════════════════════════════ */
(async function () {
  'use strict';

  // ── Auth guard ────────────────────────────────────────────────────
  const session = await API.requireAuth('bidder');
  if (!session) return;

  // ── Populate sidebar vault checklist from real API ────────────────
  async function loadVaultChecklist() {
    const el = document.getElementById('vaultChecklistRows');
    if (!el) return;
    try {
      const { docs } = await API.fetch('/api/bidder/vault');
      const REQUIRED = [
        { label: 'GST Certificate',         types: ['GST', 'GSTIN'] },
        { label: 'PAN Card',                types: ['PAN']          },
        { label: 'Udyam MSME Certificate',  types: ['UDYAM']        },
        { label: 'Audited Turnover Sheet',  types: ['TURNOVER', 'ITR'] },
        { label: 'ISO 9001 / Quality Cert', types: ['ISO']          },
      ];
      el.innerHTML = REQUIRED.map(req => {
        const doc = (docs || []).find(d => req.types.includes(d.category));
        const st  = !doc ? 'missing' : (doc.status === 'expiring' || doc.status === 'expired') ? 'warn' : 'ok';
        const ic  = { ok: 'vault-check-icon--ok', warn: 'vault-check-icon--warn', missing: 'vault-check-icon--missing' }[st];
        const txt = { ok: '✓', warn: '!', missing: '—' }[st];
        const valLine = doc
          ? `<span style="font-size:0.68rem;color:var(--slate-400);font-family:'Courier New',monospace;">${doc.extractedGstin || doc.extractedPan || doc.fileName || ''}</span>`
          : `<span style="font-size:0.68rem;color:var(--slate-400);">Not uploaded</span>`;
        return `<div class="vault-check-row">
          <div class="vault-check-icon ${ic}">${txt}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:600;color:var(--navy-900);font-size:0.82rem;">${req.label}</div>
            ${valLine}
          </div>
          ${st === 'missing' ? `<a href="bidder-vault.html" style="font-size:0.68rem;color:var(--navy-600);font-weight:700;white-space:nowrap;">Upload →</a>` : ''}
          ${st === 'warn'    ? `<span style="font-size:0.68rem;color:var(--amber-600);font-weight:700;">Expiring!</span>` : ''}
        </div>`;
      }).join('');
    } catch {}
  }

  // ── Populate recent audits sidebar from real API ──────────────────
  async function loadRecentAudits() {
    const el = document.getElementById('recentAuditsList');
    if (!el) return;
    try {
      const { audits } = await API.fetch('/api/audits');
      if (!audits || audits.length === 0) {
        el.innerHTML = '<div style="padding:1rem 1.25rem;font-size:0.82rem;color:var(--slate-400);">No audits yet.</div>';
        return;
      }
      el.innerHTML = audits.slice(0, 3).map(a => `
        <div style="display:flex;align-items:center;gap:0.75rem;padding:0.75rem 1.25rem;border-bottom:1px solid var(--slate-100);cursor:pointer;transition:background var(--transition-fast);"
             onmouseenter="this.style.background='var(--slate-50)'" onmouseleave="this.style.background=''"
             onclick="sessionStorage.setItem('activeAuditId','${a._id}');window.location.href='bidder-audit-result.html?id=${a._id}';">
          <div style="flex:1;min-width:0;">
            <div style="font-size:0.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${a.bidTitle || '—'}</div>
            <div style="font-size:0.68rem;color:var(--slate-400);">${a.bidId || '—'}</div>
          </div>
          <span style="font-size:0.82rem;font-weight:700;color:${(a.score || 0) >= 85 ? 'var(--emerald-600)' : (a.score || 0) >= 65 ? 'var(--amber-600)' : 'var(--crimson-600)'};">${a.score || 0}</span>
        </div>`).join('');
    } catch {}
  }

  loadVaultChecklist();
  loadRecentAudits();

})();

/* ── Helpers wired by audit-wizard.js click handlers ──────────────── */
window._wizGoToReport = function () {
  const id = sessionStorage.getItem('activeAuditId');
  document.getElementById('scanExecModal')?.classList.remove('open');
  document.body.style.overflow = '';
  setTimeout(() => {
    window.location.href = id ? 'bidder-audit-result.html?id=' + id : 'bidder-audit-result.html';
  }, 300);
};

window._wizCloseScanModal = function () {
  document.getElementById('scanExecModal')?.classList.remove('open');
  document.body.style.overflow = '';
};

window._wizMarkAndGoStep = function (doneStep, nextStep) {
  if (window._wizMarkStepDone) window._wizMarkStepDone(doneStep);
  if (window._wizGoToStep)     window._wizGoToStep(nextStep, true);
};
