/**
 * BidCompAI — Part 5: Auto-Drafted GeM Declarations Controller
 * Generates MII, Non-Blacklisting, and EMD/MSE declarations
 * from live state.companyProfile + active audit.
 */

(function () {
  'use strict';

  /* ── Declaration text generators ─────────────────────────────────────── */
  function getProfile()  { return AppState.get().companyProfile || {}; }
  function getActiveAudit() {
    const s = AppState.get();
    const id = s.activeAuditId || s.selectedAuditId;
    return (s.audits || []).find(a => a.id === id) || (s.audits || [])[0] || {};
  }
  function today() {
    return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  function buildMIIDeclaration() {
    const p = getProfile();
    const a = getActiveAudit();
    return `MAKE IN INDIA SELF-DECLARATION
(Class-I Local Supplier — GeM Procurement)
═══════════════════════════════════════════

Date: ${today()}
GeM Bid Reference: ${a.gemBidId || 'GEM/2026/B/5489210'}

TO,
The Procurement Authority / Buyer
Government e-Marketplace (GeM) Portal

SUBJECT: Self-Declaration of Class-I Local Supplier Status under Public Procurement (Preference to Make in India) Order, 2017

I / We, the undersigned, hereby solemnly declare and confirm as follows:

1. ENTITY DETAILS
   Company / Firm Name  : ${p.companyName || 'Sharma Tech Solutions Pvt. Ltd.'}
   PAN                  : ${p.pan        || 'AABCS1429B'}
   GSTIN                : ${p.gstin      || '07AABCS1429B1ZX'}
   Udyam Reg. Number    : ${p.udyamNumber || 'UDYAM-DL-01-0023456'}
   Registered Address   : ${p.registeredAddress || '412, Okhla Industrial Estate, Phase-III, New Delhi – 110020'}

2. LOCAL CONTENT DECLARATION
   We confirm that the goods / services offered by us in this GeM bid qualify as a
   CLASS-I LOCAL SUPPLIER, with a minimum of 50% (fifty percent) local content
   as defined under the Make in India Order 2017 and its subsequent amendments.

3. COMPLIANCE CONFIRMATION
   We understand and confirm that:
   (a) This declaration is submitted in compliance with DPIIT Order F.No.P-45021/2/2017-B.E.-II.
   (b) Any misrepresentation of local content shall render us liable for debarment from
       GeM portal and all Government procurement processes.
   (c) We consent to audit / inspection of our manufacturing facility and supply chain
       records if called upon by the Procurement Authority.

4. AUTHORIZED SIGNATORY DECLARATION
   I, ${p.companyName || 'the undersigned'}, being the Authorized Signatory / Proprietor / Partner
   of the above-mentioned entity, hereby certify that the above information is true and correct
   to the best of my knowledge and belief, and no material fact has been concealed.

Authorized Signatory:  ___________________________
Name:                  ${p.companyName?.split(' ')[0] || 'Rahul'} Sharma
Designation:           Director / Authorized Signatory
Company Seal:          [SEAL]
Date:                  ${today()}

NOTE: This declaration must be submitted on the company's official letterhead with
authorized signatory's wet signature and company seal.`;
  }

  function buildNonBlacklistingDeclaration() {
    const p = getProfile();
    const a = getActiveAudit();
    return `NON-BLACKLISTING & CLEAN TRACK RECORD UNDERTAKING
(GeM Portal — Government Procurement)
═══════════════════════════════════════════════════

Date: ${today()}
GeM Bid Reference: ${a.gemBidId || 'GEM/2026/B/5489210'}

TO,
The Procurement Authority / Buyer
Government e-Marketplace (GeM) Portal

SUBJECT: Undertaking Regarding Non-Blacklisting and Clean Track Record

I / We, ${p.companyName || 'Sharma Tech Solutions Pvt. Ltd.'} (PAN: ${p.pan || 'AABCS1429B'},
GSTIN: ${p.gstin || '07AABCS1429B1ZX'}), hereby solemnly undertake and declare:

1. DEBARMENT / BLACKLISTING
   We confirm that our entity, its directors, partners, or proprietors are NOT
   currently blacklisted / debarred by:
   (a) Government e-Marketplace (GeM) Portal
   (b) Central Vigilance Commission (CVC) database
   (c) Central Bureau of Investigation (CBI) or any law enforcement agency
   (d) Any Ministry, Department, or Public Sector Undertaking of the Government of India
   (e) Any State Government or UT Administration

2. LITIGATION DISCLOSURE
   We confirm there are no pending civil / criminal proceedings against our entity
   that may affect our eligibility to participate in Government procurement.

3. FINANCIAL HEALTH
   We are not undergoing insolvency resolution proceedings under IBC 2016.
   Our accounts have not been classified as Non-Performing Assets (NPA) by any bank.

4. TECHNICAL BID UNDERTAKING
   We certify that all documents submitted as part of this bid are authentic,
   original, and free from tampering, forgery, or misrepresentation.

5. PAST PERFORMANCE
   We confirm satisfactory past performance in similar contracts. No contract
   has been terminated for cause / default in the preceding 3 financial years.

Authorized Signatory:  ___________________________
Name:                  Authorized Signatory
Designation:           Director / Partner / Proprietor
PAN of Signatory:      ${p.pan || 'AABCS1429B'}
Company Seal:          [SEAL]
Date:                  ${today()}`;
  }

  function buildEMDDeclaration() {
    const p = getProfile();
    const a = getActiveAudit();
    return `BID SECURING / MSE EMD EXEMPTION DECLARATION
(GeM Procurement — General Financial Rules 2017, Rule 170)
══════════════════════════════════════════════════════════

Date: ${today()}
GeM Bid Reference: ${a.gemBidId || 'GEM/2026/B/5489210'}

TO,
The Procurement Authority / Buyer
Government e-Marketplace (GeM) Portal

SUBJECT: Declaration for Exemption from Bid Security (EMD) under Rule 170 of GFR 2017

I / We, the undersigned, hereby declare and certify as follows:

1. MSME REGISTRATION
   Entity Name       : ${p.companyName || 'Sharma Tech Solutions Pvt. Ltd.'}
   Udyam Reg. No.    : ${p.udyamNumber || 'UDYAM-DL-01-0023456'}
   MSME Category     : ${p.msmeCategory || 'Micro Enterprise'}
   Registration Date : 01 July 2020
   Valid Till        : 31 March 2027

2. EMD EXEMPTION BASIS
   As per Rule 170 of the General Financial Rules, 2017, and Ministry of MSME
   Office Memorandum dated 09 March 2012, Micro and Small Enterprises registered
   under the Udyam Registration scheme are EXEMPTED from payment of Bid Security
   (Earnest Money Deposit) for all Government procurement tenders.

3. CONFIRMATION
   We hereby confirm:
   (a) Our Udyam Certificate is valid and in force as on the bid submission date.
   (b) Our annual turnover does not exceed the prescribed MSME limit.
   (c) We submit this declaration in lieu of Bid Security Deposit of ₹_________
       as stipulated in the bid document.
   (d) In the event of our withdrawal of bid or non-execution of the contract,
       we shall be liable for action under applicable MSME and procurement laws.

4. ATTACHED DOCUMENT
   Udyam Registration Certificate No. ${p.udyamNumber || 'UDYAM-DL-01-0023456'} is
   attached herewith as Annexure A in support of this declaration.

Authorized Signatory:  ___________________________
Name:                  Authorized Signatory
Designation:           Director / Authorized Signatory
Date:                  ${today()}
Company Seal:          [SEAL]

(This declaration must accompany the Technical Bid and is subject to verification
by the GeM Procurement Authority.)`;
  }

  /* ── Active declaration state ─────────────────────────────────────────── */
  let activeTab     = 0;
  const DECL_TABS   = ['mii', 'nonblacklist', 'emd'];
  const DECL_LABELS = ['MII Class-I Declaration', 'Non-Blacklisting Undertaking', 'MSE EMD Exemption'];
  const DECL_FNS    = [buildMIIDeclaration, buildNonBlacklistingDeclaration, buildEMDDeclaration];

  function openTab(idx) {
    activeTab = idx;
    DECL_TABS.forEach((key, i) => {
      const tab = document.getElementById(`decl-tab-${i}`);
      const panel = document.getElementById(`decl-panel-${i}`);
      if (tab)   tab.classList.toggle('active', i === idx);
      if (panel) panel.classList.toggle('active', i === idx);
      // Regenerate text in case profile changed
      const ta = document.getElementById(`decl-text-${i}`);
      if (ta) ta.value = DECL_FNS[i]();
    });
  }

  function populateAll() {
    DECL_FNS.forEach((fn, i) => {
      const ta = document.getElementById(`decl-text-${i}`);
      if (ta) ta.value = fn();
    });
  }

  /* ── Open / Close ─────────────────────────────────────────────────────── */
  window.openDeclarationsModal = function (startTab = 0) {
    populateAll();
    openTab(startTab);
    const modal = document.getElementById('declModal');
    if (modal) { modal.classList.add('open'); document.body.style.overflow = 'hidden'; }
  };

  window.closeDeclarationsModal = function () {
    const modal = document.getElementById('declModal');
    if (modal) { modal.classList.remove('open'); document.body.style.overflow = ''; }
  };

  /* ── Tab switching ────────────────────────────────────────────────────── */
  window.switchDeclTab = function (idx) { openTab(idx); };

  /* ── Copy text ────────────────────────────────────────────────────────── */
  window.copyDeclText = function () {
    const ta = document.getElementById(`decl-text-${activeTab}`);
    if (!ta) return;
    navigator.clipboard?.writeText(ta.value).then(() => {
      showToast('Declaration text copied to clipboard!', 'success', 2500);
    }).catch(() => {
      ta.select();
      document.execCommand('copy');
      showToast('Text copied!', 'success', 2000);
    });
  };

  /* ── Download TXT ─────────────────────────────────────────────────────── */
  window.downloadDeclTxt = function () {
    const ta = document.getElementById(`decl-text-${activeTab}`);
    if (!ta) return;
    const blob = new Blob([ta.value], { type: 'text/plain' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `BidCompAI_Declaration_${DECL_TABS[activeTab].toUpperCase()}_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Declaration downloaded as .TXT file.', 'success');
  };

  /* ── Print PDF ────────────────────────────────────────────────────────── */
  window.printDeclPdf = function () {
    const ta = document.getElementById(`decl-text-${activeTab}`);
    if (!ta) return;
    const win = window.open('', '_blank');
    win.document.write(`<html><head><title>BidCompAI Declaration</title>
      <style>
        body { font-family: 'Courier New', monospace; font-size: 11pt;
               line-height: 1.6; padding: 2.5cm; color: #111; }
        pre  { white-space: pre-wrap; word-break: break-word; }
      </style></head><body><pre>${ta.value.replace(/</g,'&lt;').replace(/>/g,'&gt;')}</pre></body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); win.close(); }, 400);
    showToast('Print dialog opened.', 'success', 2000);
  };

  /* ── Attach to audit (fixes clause) ──────────────────────────────────── */
  window.attachDeclToAudit = function () {
    const ta = document.getElementById(`decl-text-${activeTab}`);
    if (!ta) return;

    const state   = AppState.get();
    const auditId = state.activeAuditId || state.selectedAuditId;
    const audits  = state.audits || [];
    const audit   = audits.find(a => a.id === auditId);

    if (!audit) {
      showToast('No active audit to attach this declaration to.', 'warn');
      return;
    }

    // Store declaration on audit
    const declKey = DECL_TABS[activeTab] + 'Declaration';
    const updated = { ...audit, [declKey]: ta.value, attachedAt: new Date().toISOString() };

    // Fix clause 6.3 (MII) if attaching MII declaration
    if (activeTab === 0) {
      if (!updated.passedList) updated.passedList = [];
      if (!updated.passedList.includes('Make in India Declaration')) {
        updated.passedList = [...updated.passedList, 'Make in India Declaration attached'];
      }
      // Remove any MII deduction
      if (updated.deductions) {
        updated.deductions = updated.deductions.filter(d => !d.msg?.includes('MII') && !d.msg?.includes('Make in India'));
      }
      showToast('MII Declaration attached — Clause 6.3 resolved ✓', 'success', 3000);
    } else {
      showToast(`${DECL_LABELS[activeTab]} attached to Audit.`, 'success', 2500);
    }

    const newAudits = audits.map(a => a.id === auditId ? updated : a);
    AppState.set({ audits: newAudits });

    closeDeclarationsModal();

    // Notify result page to re-check clause statuses
    if (typeof window._resultReRender === 'function') window._resultReRender();
  };

})();
