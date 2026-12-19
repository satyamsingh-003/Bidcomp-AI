/**
 * BidCompAI — Part 4: 4-Step New Bid Audit Wizard
 * Controls step navigation, preset loading, extraction animation,
 * eligibility matching, vault doc attachment, scan execution, and state save.
 */

(function () {
  'use strict';

  /* ── Preset definitions ─────────────────────────────────────────────────── */
  const PRESETS = {
    A: {
      bidId:        'GEM/2026/B/5489210',
      title:        'Enterprise IT Hardware & Laptops',
      department:   'Ministry of Electronics and IT (MeitY)',
      category:     'IT Hardware & Peripherals',
      minTurnover:  50,          // ₹ Lakhs
      pastExp:      3,           // years
      mseExemption: true,
      emdAmount:    0,
      makeInIndia:  'Class-I Local Supplier',
      bidEndDate:   daysFromNow(14),
      requiredDocs: ['GST Certificate', 'PAN Card', 'Udyam MSME Certificate',
                     'Audited Turnover Sheet', 'ISO 9001 Certificate', 'OEM Authorization (MAF)'],
      clauses: 8
    },
    B: {
      bidId:        'GEM/2026/B/6102488',
      title:        'High-Value Cloud & Server Infrastructure',
      department:   'National Informatics Centre (NIC)',
      category:     'Cloud Services & Server Hardware',
      minTurnover:  150,         // ₹ Lakhs — intentional shortfall vs ₹82.5L avg
      pastExp:      5,
      mseExemption: false,
      emdAmount:    450000,      // ₹4.5 Lakhs
      makeInIndia:  'Class-II Local Supplier (50% Local Content)',
      bidEndDate:   daysFromNow(7),
      requiredDocs: ['GST Certificate', 'PAN Card', 'Audited Turnover Sheet',
                     'ISO 9001 Certificate', 'OEM Authorization (MAF)', 'Technical Datasheet'],
      clauses: 10
    }
  };

  function daysFromNow(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().split('T')[0];
  }

  /* ── Wizard state ───────────────────────────────────────────────────────── */
  let wiz = {
    currentStep:    1,
    completedSteps: new Set(),
    selectedPreset: null,   // 'A' | 'B' | 'custom'
    uploadedFile:   null,
    extractedBid:   null,   // built from preset or manual entry
    attachedDocs:   {},     // docId → true/false
    bidSpecificDocs: {
      oem:  false,
      tech: false
    },
    scanResult:     null
  };

  /* ── Helpers ────────────────────────────────────────────────────────────── */
  function getProfile()   { return AppState.get().companyProfile || {}; }
  function getVaultDocs() { return AppState.get().vaultDocs || []; }

  function avgTurnoverLakhs() {
    const p = getProfile();
    const t = p.annualTurnover || {};
    const vals = [t.fy2122, t.fy2223, t.fy2324].filter(v => v && v > 0);
    if (!vals.length) return 0;
    return +(vals.reduce((s, v) => s + v, 0) / vals.length / 100000).toFixed(1);
  }

  function hasUdyam() {
    return !!(getProfile().udyamNumber || getVaultDocs().find(d => d.type === 'UDYAM' && d.status === 'verified'));
  }

  function formatINR(lakhs) {
    if (lakhs >= 100) return `₹${(lakhs / 100).toFixed(2)} Crores`;
    return `₹${lakhs.toFixed(1)} Lakhs`;
  }

  function countdownStr(dateStr) {
    const ms   = new Date(dateStr) - new Date();
    if (ms <= 0) return '⚠ Deadline Passed';
    const d = Math.floor(ms / 86400000);
    const h = Math.floor((ms % 86400000) / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${d}d ${String(h).padStart(2,'0')}h ${String(m).padStart(2,'0')}m ${String(s).padStart(2,'0')}s`;
  }

  /* ── Step navigation ────────────────────────────────────────────────────── */
  function goToStep(n, force = false) {
    // Can always go back to completed steps
    if (n < wiz.currentStep) {
      // allow
    } else if (!force) {
      // Forward: check current step done
      if (!wiz.completedSteps.has(wiz.currentStep)) {
        showToast('Complete the current step first.', 'warn', 2200);
        return;
      }
    }
    wiz.currentStep = n;
    renderStepper();
    renderActivePanel();
    document.getElementById('wizardWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  window._wizGoToStep = goToStep;

  function markStepDone(step) {
    wiz.completedSteps.add(step);
    renderStepper();
  }

  /* ── Stepper render ─────────────────────────────────────────────────────── */
  function renderStepper() {
    const steps = [1, 2, 3, 4];
    steps.forEach(n => {
      const el = document.getElementById(`wiz-step-${n}`);
      if (!el) return;
      el.className = 'wiz-step';
      if (n === wiz.currentStep) el.classList.add('active');
      else if (wiz.completedSteps.has(n)) el.classList.add('completed');
      else el.classList.add('locked');
    });
    // Update connector fill
    const doneCount = wiz.completedSteps.size;
    const fill      = document.getElementById('wizConnectorFill');
    if (fill) {
      const pct = Math.min(doneCount / 3 * 100, 100);
      fill.style.width = `calc(${pct}% - 48px)`;
    }
  }

  /* ── Panel render dispatcher ────────────────────────────────────────────── */
  function renderActivePanel() {
    [1, 2, 3, 4].forEach(n => {
      const p = document.getElementById(`wiz-panel-${n}`);
      if (p) p.classList.toggle('active', n === wiz.currentStep);
    });
    if (wiz.currentStep === 2) renderStep2();
    if (wiz.currentStep === 3) renderStep3();
    if (wiz.currentStep === 4) renderStep4();
  }

  /* ══════════════════════════════════════════════════════════════════════════
     STEP 1 — Upload / Preset
  ══════════════════════════════════════════════════════════════════════════ */
  function initStep1() {
    // Drop zone click and drag-and-drop are wired by the inline <script>
    // block in bidder-audit-new.html (runs before this JS loads).
    // We only wire the file-input change handler and preset cards here.

    document.getElementById('wiz-file-input')?.addEventListener('change', function () {
      if (this.files[0]) handleStep1File(this.files[0]);
    });

    // Preset cards
    document.getElementById('preset-card-a')?.addEventListener('click', () => activatePreset('A'));
    document.getElementById('preset-card-b')?.addEventListener('click', () => activatePreset('B'));
  }

  function handleStep1File(file) {
    if (file.size > 10 * 1024 * 1024) {
      showToast(`Upload blocked: ${(file.size/1048576).toFixed(1)} MB exceeds 10 MB GeM limit.`, 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const bytes  = new Uint8Array(e.target.result);
      const header = String.fromCharCode(...bytes.slice(0, 5));
      if (!header.startsWith('%PDF-')) {
        showToast('Upload blocked: Not a valid PDF document.', 'error');
        return;
      }
      const text = String.fromCharCode(...bytes.slice(0, 2048));
      if (text.includes('/Encrypt')) {
        showToast('Upload blocked: Password-protected PDF rejected by GeM.', 'error');
        return;
      }
      // Valid file — expose globally so audit-new-page.js can read it
      wiz.uploadedFile = file;
      window._wizardUploadedFile = file;
      window._wizardPresetId     = null;  // clear any previously selected preset
      setDropZoneUploaded(file.name, `${(file.size/1024).toFixed(0)} KB`);
      startExtractionAnimation('custom', {
        bidId:    document.getElementById('wiz-bid-id-input')?.value.trim() || `GEM/2026/B/${Math.floor(Math.random()*9e6+1e6)}`,
        title:    file.name.replace(/\.[^.]+$/, ''),
        department: 'Manual Upload',
        category: 'General',
        minTurnover: 50,
        pastExp: 3,
        mseExemption: true,
        emdAmount: 0,
        makeInIndia: 'Class-I Local Supplier',
        bidEndDate: daysFromNow(21),
        requiredDocs: ['GST Certificate', 'PAN Card', 'Udyam MSME Certificate', 'Audited Turnover Sheet'],
        clauses: 8
      });
    };
    reader.readAsArrayBuffer(file.slice(0, 2048));
  }

  function activatePreset(key) {
    // Deselect both
    document.getElementById('preset-card-a')?.classList.remove('selected');
    document.getElementById('preset-card-b')?.classList.remove('selected');
    document.getElementById(`preset-card-${key.toLowerCase()}`)?.classList.add('selected');
    wiz.selectedPreset = key;
    // Expose globally so audit-new-page.js can read the selection
    window._wizardPresetId     = 'preset' + key;  // 'presetA' or 'presetB'
    window._wizardUploadedFile = null;              // clear any uploaded file

    const preset = PRESETS[key];
    // Fill manual fields too
    const bidIdEl    = document.getElementById('wiz-bid-id-input');
    const bidTitleEl = document.getElementById('wiz-bid-title-input');
    if (bidIdEl)    bidIdEl.value    = preset.bidId;
    if (bidTitleEl) bidTitleEl.value = preset.title;

    setDropZonePreset(preset.bidId, preset.title);
    startExtractionAnimation(key, preset);
  }

  function setDropZoneUploaded(name, size) {
    // Update text labels without replacing the entire drop zone DOM
    // (preserves the hidden input and browse button elements)
    const titleEl  = document.getElementById('wiz-drop-title');
    const subEl    = document.getElementById('wiz-drop-sub');
    const browseEl = document.getElementById('wiz-browse-btn');
    const iconEl   = document.getElementById('wiz-drop-icon');
    const infoEl   = document.getElementById('wiz-file-info');
    const nameEl   = document.getElementById('wiz-file-name');
    const sizeEl   = document.getElementById('wiz-file-size');

    if (titleEl)  titleEl.textContent  = 'PDF selected — ready to scan';
    if (subEl)    subEl.textContent    = size + ' · PDF validated ✓';
    if (browseEl) browseEl.textContent = '↩ Choose a different file';
    if (iconEl)   iconEl.style.opacity = '0.35';
    if (nameEl)   nameEl.textContent   = name;
    if (sizeEl)   sizeEl.textContent   = size;
    if (infoEl)   infoEl.style.display = 'flex';
  }

  function setDropZonePreset(bidId, title) {
    const titleEl  = document.getElementById('wiz-drop-title');
    const subEl    = document.getElementById('wiz-drop-sub');
    const browseEl = document.getElementById('wiz-browse-btn');
    const iconEl   = document.getElementById('wiz-drop-icon');
    const infoEl   = document.getElementById('wiz-file-info');

    if (titleEl)  titleEl.innerHTML  = `<span style="font-family:'Courier New',monospace;color:var(--navy-600);font-size:0.78rem;">${bidId}</span> · ${title}`;
    if (subEl)    subEl.textContent   = 'Sample preset loaded ✓';
    if (subEl)    subEl.style.color   = 'var(--emerald-600)';
    if (browseEl) browseEl.textContent = '↩ Upload real PDF instead';
    if (iconEl)   iconEl.style.opacity = '0.35';
    if (infoEl)   infoEl.style.display  = 'none';
  }

  function startExtractionAnimation(presetKey, bid) {
    wiz.extractedBid = bid;
    const wrap = document.getElementById('extractionProgressWrap');
    const bar  = document.getElementById('extractionBar');
    const txt  = document.getElementById('extractionStatusText');
    if (!wrap) return;

    wrap.classList.add('visible');
    if (bar) bar.style.width = '0%';
    if (txt) txt.textContent = 'Parsing GeM Bid clauses, eligibility criteria, and bid end date…';

    const phases = [
      { pct: 25,  msg: 'Identifying tender category and department…' },
      { pct: 55,  msg: 'Extracting minimum turnover & eligibility rules…' },
      { pct: 80,  msg: 'Cross-checking MSE/EMD exemption clauses…' },
      { pct: 100, msg: 'Extraction complete — advancing to AI Rules…' }
    ];
    let i = 0;
    function next() {
      if (i >= phases.length) {
        setTimeout(() => {
          markStepDone(1);
          goToStep(2, true);
        }, 450);
        return;
      }
      if (bar) bar.style.width = phases[i].pct + '%';
      if (txt) txt.textContent  = phases[i].msg;
      i++;
      setTimeout(next, 550);
    }
    setTimeout(next, 300);
  }

  /* ══════════════════════════════════════════════════════════════════════════
     STEP 2 — Extracted Rules & Live Eligibility
  ══════════════════════════════════════════════════════════════════════════ */
  function renderStep2() {
    const bid     = wiz.extractedBid;
    const profile = getProfile();
    if (!bid) return;

    const avgT   = avgTurnoverLakhs();
    const udyam  = hasUdyam();
    const meetsT = avgT >= bid.minTurnover;

    // Tender summary card
    const tsc = document.getElementById('tenderSummaryCard');
    if (tsc) {
      const endDateFmt = new Date(bid.bidEndDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      tsc.innerHTML = `
        <div class="tender-summary-header">
          <div>
            <div class="tender-bid-id">${bid.bidId}</div>
            <div class="tender-title">${bid.title}</div>
            <div class="tender-dept">${bid.department}</div>
          </div>
          <div>
            <span class="badge badge-blue" style="font-size:0.72rem;">${bid.category}</span>
          </div>
        </div>
        <div class="tender-summary-body">
          <div>
            <div class="tender-field-label">Bid End Date</div>
            <div class="tender-field-val">${endDateFmt}</div>
            <div class="deadline-chip" id="step2Countdown">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              <span>${countdownStr(bid.bidEndDate)}</span>
            </div>
          </div>
          <div>
            <div class="tender-field-label">Min. Avg. Turnover</div>
            <div class="tender-field-val ${meetsT ? 'tender-field-val--ok' : 'tender-field-val--warn'}">${formatINR(bid.minTurnover)}</div>
          </div>
          <div>
            <div class="tender-field-label">Past Experience</div>
            <div class="tender-field-val">${bid.pastExp} Years</div>
          </div>
          <div>
            <div class="tender-field-label">MSE/EMD Exemption</div>
            <div class="tender-field-val ${bid.mseExemption ? 'tender-field-val--ok' : ''}">${bid.mseExemption ? 'Applicable ✓' : `₹${(bid.emdAmount/100000).toFixed(1)} Lakhs`}</div>
          </div>
          <div>
            <div class="tender-field-label">Make in India</div>
            <div class="tender-field-val">${bid.makeInIndia}</div>
          </div>
          <div>
            <div class="tender-field-label">Required Documents</div>
            <div style="font-size:0.75rem; color:var(--slate-600); line-height:1.5; font-weight:500;">${bid.requiredDocs.join(', ')}</div>
          </div>
        </div>`;
    }

    // Live countdown ticker for step 2
    let _cdTicker = setInterval(() => {
      const el = document.getElementById('step2Countdown');
      if (!el || wiz.currentStep !== 2) { clearInterval(_cdTicker); return; }
      el.querySelector('span').textContent = countdownStr(bid.bidEndDate);
    }, 1000);

    // KYC match rows
    const kmContainer = document.getElementById('kycMatchRows');
    if (kmContainer) {
      const rows = [
        {
          label: 'Your 3-Year Avg. Annual Turnover',
          val:   formatINR(avgT),
          badge: meetsT
            ? `<span class="kyc-badge-pass">Eligible ✓</span>`
            : `<span class="kyc-badge-fail">⚠ Turnover Shortfall — Need ${formatINR(bid.minTurnover)}, Have ${formatINR(avgT)}</span>`
        },
        {
          label: 'PAN Card',
          val:   profile.pan || 'AABCS1429B',
          badge: `<span class="kyc-badge-pass">Verified ✓</span>`
        },
        {
          label: 'GSTIN Status',
          val:   profile.gstin || '07AABCS1429B1ZX',
          badge: `<span class="kyc-badge-pass">Active ✓</span>`
        },
        {
          label: 'EMD Exemption (Udyam MSME)',
          val:   udyam ? (profile.udyamNumber || 'UDYAM-DL-01-0023456') : 'Not registered',
          badge: udyam
            ? `<span class="kyc-badge-pass">EMD Exemption Active (₹2.5L Saved) ✓</span>`
            : `<span class="kyc-badge-warn">EMD Required — Register Udyam</span>`
        },
        {
          label: 'Make in India Compliance',
          val:   'Domestic Manufacturer',
          badge: `<span class="kyc-badge-pass">Class-I Supplier ✓</span>`
        },
        {
          label: 'Past Experience',
          val:   '5+ Years (ITR verified)',
          badge: bid.pastExp <= 5
            ? `<span class="kyc-badge-pass">Eligible ✓</span>`
            : `<span class="kyc-badge-fail">Need ${bid.pastExp}Y experience</span>`
        }
      ];

      kmContainer.innerHTML = rows.map(r => `
        <div class="kyc-match-row">
          <span class="kyc-match-label">${r.label}</span>
          <span class="kyc-match-val">${r.val}</span>
          <div>${r.badge}</div>
        </div>`).join('');
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     STEP 3 — Attach Vault Docs
  ══════════════════════════════════════════════════════════════════════════ */
  function renderStep3() {
    const bid    = wiz.extractedBid;
    const vdocs  = getVaultDocs();
    if (!bid) return;

    // Left column — auto-synced vault docs
    const leftList = document.getElementById('attachLeftList');
    if (leftList) {
      const autoAttach = [
        { type: 'GSTIN', label: 'GST Certificate' },
        { type: 'PAN',   label: 'PAN Card' },
        { type: 'UDYAM', label: 'Udyam MSME Certificate' },
        { type: 'ITR',   label: 'Audited Turnover Sheet (3-Year)' }
      ];

      leftList.innerHTML = autoAttach.map(item => {
        const doc    = vdocs.find(d => d.type === item.type);
        const hasDoc = !!doc;
        const isExp  = doc && (doc.status === 'expiring_soon' || doc.status === 'expired');
        // Auto-check vault docs
        if (hasDoc && !isExp) wiz.attachedDocs[item.type] = true;

        return `
          <div class="attach-doc-row" onclick="window._wizToggleAttach('${item.type}')">
            <div class="attach-checkbox ${(wiz.attachedDocs[item.type] && !isExp) ? 'checked' : ''}"
                 id="attach-chk-${item.type}"></div>
            <div class="attach-doc-info">
              <div class="attach-doc-name">${item.label}</div>
              <div class="attach-doc-sub">${doc ? doc.number : 'Not in vault'}</div>
            </div>
            <div>
              ${hasDoc && !isExp ? '<span class="badge badge-emerald" style="font-size:0.68rem;">Verified • Connected</span>' : ''}
              ${!hasDoc           ? '<span class="badge badge-slate"   style="font-size:0.68rem;">Missing</span>' : ''}
              ${isExp             ? '<span class="badge badge-amber"   style="font-size:0.68rem;">Expiring</span>' : ''}
            </div>
          </div>`;
      }).join('');
    }

    // Right column — review/action items
    const rightList = document.getElementById('attachRightList');
    if (rightList) {
      const isoDoc    = vdocs.find(d => d.type === 'ISO');
      const isExpiring = isoDoc && (isoDoc.status === 'expiring_soon' || isoDoc.status === 'expired');

      const needsOEM  = bid.requiredDocs.includes('OEM Authorization (MAF)');
      const needsTech = bid.requiredDocs.includes('Technical Datasheet');

      rightList.innerHTML = `
        ${isExpiring ? `
          <div class="upload-toggle-row" style="background:var(--amber-50);">
            <div style="flex:1;">
              <div class="attach-doc-name" style="color:var(--amber-800);">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle; margin-right:3px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>
                ISO 9001:2015 Certificate
              </div>
              <div style="font-size:0.72rem; color:var(--amber-700); margin-top:0.2rem;">Expiring Soon — renew before bid submission</div>
            </div>
            <a href="bidder-vault.html" class="btn btn-sm"
               style="background:var(--amber-500); color:white; border:none; font-size:0.72rem; white-space:nowrap;">
              Renew Date Now
            </a>
          </div>` : ''}

        ${needsOEM ? `
          <div class="upload-toggle-row" id="oem-row">
            <div style="flex:1;">
              <div class="attach-doc-name">OEM Authorization Form (MAF)</div>
              <div style="font-size:0.72rem; color:var(--slate-400); margin-top:0.1rem;">Required for IT Hardware bids</div>
            </div>
            <button class="attach-upload-btn ${wiz.bidSpecificDocs.oem ? 'attached' : ''}"
                    id="oem-attach-btn"
                    onclick="window._wizToggleBidDoc('oem', 'oem-attach-btn')">
              ${wiz.bidSpecificDocs.oem
                ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Attached'
                : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Attach MAF'}
            </button>
          </div>` : ''}

        ${needsTech ? `
          <div class="upload-toggle-row" id="tech-row">
            <div style="flex:1;">
              <div class="attach-doc-name">Technical Datasheet / Brochure</div>
              <div style="font-size:0.72rem; color:var(--slate-400); margin-top:0.1rem;">OEM product spec sheet required</div>
            </div>
            <button class="attach-upload-btn ${wiz.bidSpecificDocs.tech ? 'attached' : ''}"
                    id="tech-attach-btn"
                    onclick="window._wizToggleBidDoc('tech', 'tech-attach-btn')">
              ${wiz.bidSpecificDocs.tech
                ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Attached'
                : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Attach'}
            </button>
          </div>` : ''}

        ${!needsOEM && !needsTech && !isExpiring ? `
          <div style="padding:1.5rem; text-align:center; color:var(--slate-400); font-size:0.84rem;">
            <div style="font-size:1.5rem; margin-bottom:0.5rem;">✅</div>
            No additional documents required for this bid.
          </div>` : ''}`;
    }

    updateAttachCount();
  }

  window._wizToggleAttach = function (type) {
    wiz.attachedDocs[type] = !wiz.attachedDocs[type];
    const chk = document.getElementById(`attach-chk-${type}`);
    if (chk) chk.classList.toggle('checked', !!wiz.attachedDocs[type]);
    updateAttachCount();
  };

  window._wizToggleBidDoc = function (key, btnId) {
    wiz.bidSpecificDocs[key] = !wiz.bidSpecificDocs[key];
    const btn = document.getElementById(btnId);
    if (!btn) return;
    if (wiz.bidSpecificDocs[key]) {
      btn.classList.add('attached');
      btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Attached';
      showToast(`Document attached to this bid audit.`, 'success', 2000);
    } else {
      btn.classList.remove('attached');
      btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Attach';
    }
    updateAttachCount();
  };

  function updateAttachCount() {
    const vaultCount  = Object.values(wiz.attachedDocs).filter(Boolean).length;
    const bidDocCount = Object.values(wiz.bidSpecificDocs).filter(Boolean).length;
    const total       = vaultCount + bidDocCount;
    const lbl         = document.getElementById('attachCountLabel');
    if (lbl) lbl.textContent = `${total} document${total !== 1 ? 's' : ''} attached`;
  }

  /* ══════════════════════════════════════════════════════════════════════════
     STEP 4 — Pre-flight + Run Scan
  ══════════════════════════════════════════════════════════════════════════ */
  function renderStep4() {
    const bid     = wiz.extractedBid;
    const profile = getProfile();
    if (!bid) return;

    const vaultCount  = Object.values(wiz.attachedDocs).filter(Boolean).length;
    const bidDocCount = Object.values(wiz.bidSpecificDocs).filter(Boolean).length;
    const totalDocs   = vaultCount + bidDocCount;

    // Warnings count
    const avgT  = avgTurnoverLakhs();
    const meetsT = avgT >= bid.minTurnover;
    const isoDoc = getVaultDocs().find(d => d.type === 'ISO');
    const isExpiring = isoDoc && (isoDoc.status === 'expiring_soon' || isoDoc.status === 'expired');
    const oemNeeded  = bid.requiredDocs.includes('OEM Authorization (MAF)') && !wiz.bidSpecificDocs.oem;
    const techNeeded = bid.requiredDocs.includes('Technical Datasheet') && !wiz.bidSpecificDocs.tech;
    const warnings   = [!meetsT, isExpiring, oemNeeded, techNeeded].filter(Boolean).length;

    const pfc = document.getElementById('preflightCard');
    if (pfc) {
      const rows = [
        { label: 'GeM Bid ID',          val: bid.bidId },
        { label: 'Bid Title',            val: bid.title },
        { label: 'KYC Entity',           val: profile.companyName || 'Sharma Tech Solutions Pvt. Ltd.' },
        { label: 'PAN / GSTIN',          val: `${profile.pan || 'AABCS1429B'} · ${profile.gstin || '07AABCS1429B1ZX'}` },
        { label: 'Docs Attached',        val: `${totalDocs} documents`, highlight: totalDocs < 3 ? 'warn' : 'ok' },
        { label: 'Flagged Warnings',     val: `${warnings} issue${warnings !== 1 ? 's' : ''}`, highlight: warnings > 0 ? 'warn' : 'ok' },
        { label: 'Min. Turnover Check',  val: meetsT ? `✓ Eligible (₹${avgT}L ≥ ₹${bid.minTurnover}L)` : `⚠ Shortfall (₹${avgT}L < ₹${bid.minTurnover}L)`, highlight: meetsT ? 'ok' : 'warn' },
        { label: 'EMD Exemption',        val: hasUdyam() ? 'Active — Udyam MSME ✓' : 'Not applicable', highlight: hasUdyam() ? 'ok' : 'neutral' }
      ];

      pfc.innerHTML = `
        <div class="preflight-header">
          <div style="width:40px;height:40px;border-radius:var(--radius-lg);background:var(--navy-100);display:flex;align-items:center;justify-content:center;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--navy-700)" stroke-width="2">
              <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <div>
            <div style="font-size:0.95rem; font-weight:800; color:var(--navy-900);">Pre-Flight Verification Summary</div>
            <div style="font-size:0.8rem; color:var(--slate-500); margin-top:0.2rem;">Review before running AI Compliance Check</div>
          </div>
        </div>
        ${rows.map(r => `
          <div class="preflight-row">
            <span class="preflight-label">${r.label}</span>
            <span class="preflight-val" style="color:${r.highlight === 'warn' ? 'var(--amber-600)' : r.highlight === 'ok' ? 'var(--emerald-600)' : 'var(--navy-900)'};">${r.val}</span>
          </div>`).join('')}`;
    }

    // Store warning count for scoring
    wiz._warnings = warnings;
    wiz._meetsT   = meetsT;
  }

  /* ══════════════════════════════════════════════════════════════════════════
     SCAN EXECUTION
  ══════════════════════════════════════════════════════════════════════════ */
  window._wizRunScan = function () {
    const bid = wiz.extractedBid;
    if (!bid) return;

    // Open modal
    const modal = document.getElementById('scanExecModal');
    if (modal) modal.classList.add('open');
    document.body.style.overflow = 'hidden';

    // Reset stages
    [1, 2, 3].forEach(n => {
      const el = document.getElementById(`scan-stage-${n}`);
      if (el) el.className = 'scan-stage';
    });
    document.getElementById('scoreReveal')?.classList.remove('visible');
    const bar = document.getElementById('scanExecBar');
    if (bar) bar.style.width = '0%';

    const stages = [
      { n: 1, label: 'Verifying PAN/GSTIN cross-document consistency…',       sub: 'Checking entity match across all attached certificates…',    ms: 1400 },
      { n: 2, label: 'Checking certificate expiry against GeM bid deadline…', sub: 'Validating ISO 9001, Udyam, Turnover Sheet validity dates…',  ms: 1300 },
      { n: 3, label: 'Scoring 8 mandatory tender clauses…',                   sub: 'Generating fix checklist and compliance score…',              ms: 1200 }
    ];

    let idx = 0;
    function runStage() {
      if (idx >= stages.length) {
        finaliseScan();
        return;
      }
      const st = stages[idx];
      const el = document.getElementById(`scan-stage-${st.n}`);
      if (el) el.className = 'scan-stage stage-active';
      const subEl = el?.querySelector('.scan-stage-sub');
      if (subEl) subEl.textContent = st.sub;
      if (bar) bar.style.width = `${Math.round((idx + 0.5) / stages.length * 90)}%`;
      idx++;
      setTimeout(() => {
        if (el) el.className = 'scan-stage stage-done';
        runStage();
      }, st.ms);
    }
    runStage();
  };

  function finaliseScan() {
    const bar = document.getElementById('scanExecBar');
    if (bar) bar.style.width = '100%';

    const bid     = wiz.extractedBid;
    const profile = getProfile();
    const avgT    = avgTurnoverLakhs();
    const udyam   = hasUdyam();
    const isoDoc  = getVaultDocs().find(d => d.type === 'ISO');
    const isExpiring = isoDoc && (isoDoc.status === 'expiring_soon' || isoDoc.status === 'expired');

    // Score computation
    let score = 100;
    const deductions = [];
    const warnings   = [];
    const passed     = [];

    // Turnover
    if (avgT < bid.minTurnover) {
      score -= 20;
      deductions.push({ msg: `Turnover shortfall: ₹${avgT}L < required ₹${bid.minTurnover}L`, severity: 'fail' });
    } else {
      passed.push('Annual Turnover threshold met');
    }
    // ISO expiry
    if (isExpiring) {
      score -= 8;
      warnings.push('ISO 9001 certificate expiring soon');
    } else {
      passed.push('ISO 9001 certificate valid');
    }
    // OEM MAF
    const needsOEM = bid.requiredDocs.includes('OEM Authorization (MAF)') && !wiz.bidSpecificDocs.oem;
    if (needsOEM) {
      score -= 15;
      deductions.push({ msg: 'OEM Authorization Form (MAF) not attached', severity: 'fail' });
    } else if (bid.requiredDocs.includes('OEM Authorization (MAF)')) {
      passed.push('OEM Authorization Form attached');
    }
    // Tech datasheet
    const needsTech = bid.requiredDocs.includes('Technical Datasheet') && !wiz.bidSpecificDocs.tech;
    if (needsTech) {
      score -= 7;
      warnings.push('Technical Datasheet not attached');
    }
    // PAN/GSTIN
    passed.push('PAN & GSTIN verified and cross-matched');
    passed.push('Entity name consistent across documents');
    // Udyam
    if (udyam) passed.push('Udyam MSME — EMD Exemption active');
    else warnings.push('Udyam certificate not found');
    // Make in India
    passed.push('Make in India compliance (Class-I supplier)');

    score = Math.max(0, Math.min(100, score));

    // Build audit object
    const newAudit = {
      id:          `aud_wiz_${Date.now()}`,
      version:     'v1',
      bidTitle:    bid.title,
      gemBidId:    bid.bidId,
      department:  bid.department,
      category:    bid.category,
      status:      score >= 85 ? 'compliant' : score >= 65 ? 'warning' : 'high_risk',
      score,
      createdAt:   new Date().toISOString(),
      clauses:     bid.clauses,
      passed:      passed.length,
      failed:      deductions.length,
      warnings:    warnings.length,
      deductions,
      passedList:  passed,
      warningsList: warnings,
      minTurnover: bid.minTurnover,
      avgTurnover: avgT,
      bidEndDate:  bid.bidEndDate,
      attachedDocs: { ...wiz.attachedDocs, ...wiz.bidSpecificDocs }
    };

    // Persist to state
    const state   = AppState.get();
    const audits  = [newAudit, ...(state.audits || [])];
    AppState.set({ audits, selectedAuditId: newAudit.id, activeAuditId: newAudit.id });
    wiz.scanResult = newAudit;

    // Show score reveal
    setTimeout(() => {
      const reveal = document.getElementById('scoreReveal');
      if (reveal) {
        reveal.classList.add('visible');
        // Ring
        const ringEl = document.getElementById('scanResultRing');
        if (ringEl) {
          const r = 45, circ = 2 * Math.PI * r;
          ringEl.setAttribute('stroke-dasharray', circ);
          ringEl.setAttribute('stroke-dashoffset', circ);
          setTimeout(() => { ringEl.style.strokeDashoffset = circ * (1 - score / 100); ringEl.style.transition = 'stroke-dashoffset 1.2s var(--ease-out)'; }, 100);
        }
        document.getElementById('scanResultScore') && (document.getElementById('scanResultScore').textContent = score);
        const statusEl = document.getElementById('scanResultStatus');
        if (statusEl) {
          statusEl.textContent = score >= 85 ? '✓ Compliant — Ready to Submit' : score >= 65 ? '⚠ Warning — Review Required' : '✗ High Risk — Do Not Submit';
          statusEl.style.color = score >= 85 ? 'var(--emerald-600)' : score >= 65 ? 'var(--amber-600)' : 'var(--crimson-600)';
        }
        document.getElementById('scanResultSummary') && (document.getElementById('scanResultSummary').textContent = `${passed.length} passed · ${warnings.length} warnings · ${deductions.length} failures`);
      }
    }, 300);
  }

  window._wizGoToReport = function () {
    document.getElementById('scanExecModal')?.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(() => { window.location.href = 'bidder-audit-result.html'; }, 300);
  };

  window._wizCloseScanModal = function () {
    document.getElementById('scanExecModal')?.classList.remove('open');
    document.body.style.overflow = '';
  };

  /* ── Init ───────────────────────────────────────────────────────────────── */
  function initWizard() {
    renderStepper();
    renderActivePanel();
    initStep1();
    // Expose step marker for HTML onclick handlers
    window._wizMarkStepDone = markStepDone;

    // Backdrop click to close scan modal
    document.getElementById('scanExecModal')?.addEventListener('click', e => {
      if (e.target === document.getElementById('scanExecModal')) window._wizCloseScanModal();
    });
  }

  window.AuditWizard = { init: initWizard };

  // Auto-init on DOMContentLoaded (HTML does not need to call AuditWizard.init() manually)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWizard);
  } else {
    // DOM is already ready (script loaded in <body> after content)
    initWizard();
  }

})();
