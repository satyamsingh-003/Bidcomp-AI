/**
 * BidCompAI — Company KYC Page Controller
 *
 * Responsibilities:
 *  1. Auth guard (bidder only)
 *  2. Load saved profile from /api/bidder/profile → populate all boxes + badges
 *  3. Wire "Save and Continue →" to PUT /api/bidder/profile
 *  4. Wire Quick Fill's post-fill auto-save
 *
 * Note: panAPI / gstinAPI / udyamAPI / ifscAPI are declared as window globals
 *       inside bidder-profile.html's inline <script> so this file can reach them.
 */

/* ── Validation regexes (must match backend controller exactly) ─────── */
const PAN_RE   = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const IFSC_RE  = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/* ── Helper: wait for a global to exist (panAPI set by inline script) ── */
function waitForGlobal(name, maxMs) {
  return new Promise((resolve) => {
    if (window[name]) { resolve(window[name]); return; }
    const start = Date.now();
    const iv = setInterval(() => {
      if (window[name]) { clearInterval(iv); resolve(window[name]); return; }
      if (Date.now() - start > (maxMs || 3000)) { clearInterval(iv); resolve(null); }
    }, 20);
  });
}

/* ── Populate boxes + fire live validation for one API ─────────────── */
async function populateSegAPI(apiName, value) {
  if (!value) return;
  const api = await waitForGlobal(apiName, 2000);
  if (api && typeof api.setValue === 'function') {
    api.setValue(value);
  }
}

/* ── Pre-fill ALL form fields from a saved CompanyProfile doc ────────── */
async function _prefillProfile(p) {
  // Plain text inputs
  function set(id, val) {
    const el = document.getElementById(id);
    if (el && val) { el.value = val; el.dispatchEvent(new Event('input')); }
  }
  set('companyNameInput',   p.companyName);
  set('cinInput',           p.cin || '');
  set('authSignatoryInput', p.authorizedSignatory);
  set('regAddressInput',    p.address || '');

  // Segmented inputs — populate in parallel, they each wait for their API
  await Promise.all([
    populateSegAPI('panAPI',   p.pan),
    populateSegAPI('gstinAPI', p.gstin),
    populateSegAPI('udyamAPI', p.udyam
      ? p.udyam.replace(/^UDYAM-?/i, '').replace(/-/g, '').substring(0, 11)
      : ''),
    populateSegAPI('ifscAPI',  p.ifsc),
  ]);

  // Turnover
  function setNum(id, val) {
    if (!val && val !== 0) return;
    const el = document.getElementById(id);
    if (el) { el.value = val; el.dispatchEvent(new Event('input')); }
  }
  setNum('fy1Input', p.turnoverFY1 || 0);
  setNum('fy2Input', p.turnoverFY2 || 0);
  setNum('fy3Input', p.turnoverFY3 || 0);
}

/* ── Collect & PUT to /api/bidder/profile ───────────────────────────── */
async function _saveProfile(btn, silent) {
  if (btn) {
    btn.classList.add('loading');
    btn.innerHTML = '<span class="spinner"></span> Saving…';
  }

  const g = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };

  // Read segmented inputs — they expose getValue() on the global API objects
  const pan   = (window.panAPI   && window.panAPI.getValue())   || '';
  const gstin = (window.gstinAPI && window.gstinAPI.getValue()) || '';
  const udyamRaw = (window.udyamAPI && window.udyamAPI.getValue()) || '';
  const ifsc  = (window.ifscAPI  && window.ifscAPI.getValue())  || '';

  // Format Udyam: DL010023456 → UDYAM-DL-01-0023456
  let udyamFormatted = '';
  if (udyamRaw && udyamRaw.length === 11) {
    udyamFormatted = 'UDYAM-' + udyamRaw.substring(0, 2) + '-' + udyamRaw.substring(2, 4) + '-' + udyamRaw.substring(4);
  }

  const body = {
    companyName:         g('companyNameInput'),
    authorizedSignatory: g('authSignatoryInput'),
    address:             g('regAddressInput'),
    pan,
    gstin,
    udyam:    udyamFormatted,
    ifsc,
    turnoverFY1: parseFloat(document.getElementById('fy1Input')?.value) || 0,
    turnoverFY2: parseFloat(document.getElementById('fy2Input')?.value) || 0,
    turnoverFY3: parseFloat(document.getElementById('fy3Input')?.value) || 0,
  };

  try {
    const { profile } = await API.fetch('/api/bidder/profile', { method: 'PUT', body });

    // Clear session so next getSession() reloads isProfileComplete = true
    API.clearSession();

    if (!silent && typeof showToast === 'function') {
      showToast('KYC profile saved to MongoDB ✓', 'success');
    }

    if (btn) {
      btn.classList.remove('loading');
      btn.textContent   = '✓ Saved! Redirecting…';
      btn.style.background    = 'var(--emerald-500)';
      btn.style.borderColor   = 'var(--emerald-500)';
      btn.style.pointerEvents = 'none';
    }

    setTimeout(() => { window.location.href = 'bidder-vault.html'; }, 1000);
  } catch (err) {
    if (btn) {
      btn.classList.remove('loading');
      btn.innerHTML = 'Save and Continue →';
    }
    if (typeof showToast === 'function') showToast(err.message, 'error');
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   PAGE INIT
   ═══════════════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', async () => {

  /* ── Auth guard ─────────────────────────────────────────────────── */
  const session = await API.requireAuth('bidder');
  if (!session) return;

  /* ── Load profile from MongoDB → populate all boxes ──────────────── */
  try {
    const { profile } = await API.fetch('/api/bidder/profile');
    if (profile) {
      // Small delay so the inline <script> DOMContentLoaded handlers
      // (which initialise panAPI etc.) have definitely fired first.
      await new Promise(r => setTimeout(r, 80));
      await _prefillProfile(profile);
    }
  } catch {
    // empty profile is fine — user will fill manually
  }

  /* ── Save button: override in capture phase so it fires first ─────── */
  const saveBtn = document.getElementById('saveAndContinueBtn');
  if (saveBtn) {
    saveBtn.addEventListener('click', async (evt) => {
      evt.preventDefault();
      evt.stopImmediatePropagation();
      await _saveProfile(saveBtn);
    }, true);
  }

  /* ── Quick Fill: hook the success toast to auto-save ──────────────── */
  const _origToast = window.showToast;
  window.showToast = function (msg, type, dur) {
    if (_origToast) _origToast.call(this, msg, type, dur);
    if (msg && msg.includes('Sample data filled')) {
      setTimeout(() => _saveProfile(null, true), 500);
    }
  };
});
