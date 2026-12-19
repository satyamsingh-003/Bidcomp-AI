/**
 * BidCompAI — Landing Page Interactive Controller
 */

document.addEventListener('DOMContentLoaded', () => {

  // ── Navbar scroll shadow ──────────────────────────────────────────────
  const navbar = document.getElementById('navbar');
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 10);
  }, { passive: true });

  // ── Navbar auth state ─────────────────────────────────────────────────
  // Check real session via API (no auto-redirect — just show/hide buttons)
  API.getSession().then(session => {
    updateNavbarAuthState(session ? session.user : null);
  }).catch(() => updateNavbarAuthState(null));

  function updateNavbarAuthState(user) {
    const guestActions  = document.getElementById('guestActions');
    const authActions   = document.getElementById('authActions');
    const authUserName  = document.getElementById('authUserName');
    const ctaBtn        = document.getElementById('heroCtaBtn');

    if (user) {
      guestActions.style.display  = 'none';
      authActions.style.display   = 'flex';
      authUserName.textContent    = user.name.split(' ')[0];
      if (ctaBtn) {
        ctaBtn.textContent = 'Start Compliance Check →';
        ctaBtn.href = user.role === 'bidder' ? 'bidder-dashboard.html' : 'buyer-dashboard.html';
      }
    } else {
      guestActions.style.display  = 'flex';
      authActions.style.display   = 'none';
      if (ctaBtn) {
        ctaBtn.textContent = 'Start Compliance Check →';
        ctaBtn.href = 'login.html';
      }
    }
  }

  // ── Logout button ─────────────────────────────────────────────────────
  const logoutBtn = document.getElementById('navLogoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => { API.logout(); });
  }

  // ── Dashboard redirect ────────────────────────────────────────────────
  const dashBtn = document.getElementById('navDashBtn');
  if (dashBtn) {
    dashBtn.addEventListener('click', () => {
      API.getSession().then(s => {
        if (s) API.redirectAfterLogin(s.user);
        else window.location.href = 'login.html';
      });
    });
  }

  // ── Mobile menu toggle ────────────────────────────────────────────────
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileMenu    = document.getElementById('mobileMenu');
  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => {
      const isOpen = mobileMenu.style.display === 'block';
      mobileMenu.style.display = isOpen ? 'none' : 'block';
      mobileMenuBtn.setAttribute('aria-expanded', String(!isOpen));
    });
  }

  // ── Circular gauge animation ──────────────────────────────────────────
  animateGauge();

  function animateGauge() {
    const fill = document.getElementById('gaugeFill');
    if (!fill) return;
    const r = 50;
    const circ = 2 * Math.PI * r;
    fill.setAttribute('stroke-dasharray', circ);
    fill.setAttribute('stroke-dashoffset', circ);

    setTimeout(() => {
      const pct = 0.94;
      fill.style.strokeDashoffset = circ * (1 - pct);
    }, 400);
  }

  // ── Verification row expansion ────────────────────────────────────────
  document.querySelectorAll('.verify-row').forEach(row => {
    row.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
    });
    row.addEventListener('click', () => {
      const id      = row.dataset.verifyId;
      const detail  = document.getElementById('detail-' + id);
      const isOpen  = row.classList.contains('expanded');

      // Close all
      document.querySelectorAll('.verify-row').forEach(r => r.classList.remove('expanded'));
      document.querySelectorAll('.verify-detail').forEach(d => d.classList.remove('visible'));

      // Toggle clicked
      if (!isOpen) {
        row.classList.add('expanded');
        if (detail) detail.classList.add('visible');
      }
    });
  });

  // ── Demo Modal ────────────────────────────────────────────────────────
  const demoBtn       = document.getElementById('demoBtn');
  const demoModal     = document.getElementById('demoModal');
  const demoModalClose = document.getElementById('demoModalClose');
  const demoScanBtn    = document.getElementById('demoScanBtn');

  if (demoBtn) {
    demoBtn.addEventListener('click', () => openModal(demoModal));
  }
  if (demoModalClose) {
    demoModalClose.addEventListener('click', () => closeModal(demoModal));
  }
  demoModal && demoModal.addEventListener('click', e => {
    if (e.target === demoModal) closeModal(demoModal);
  });

  if (demoScanBtn) {
    demoScanBtn.addEventListener('click', () => runDemoScan());
  }

  function openModal(modal) {
    if (!modal) return;
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('open');
    document.body.style.overflow = '';
  }

  function runDemoScan() {
    const steps = [
      { id: 'scan-step-1', label: 'Parsing GeM bid document...' },
      { id: 'scan-step-2', label: 'Extracting compliance clauses...' },
      { id: 'scan-step-3', label: 'Cross-checking KYC documents...' },
      { id: 'scan-step-4', label: 'Validating GSTIN & PAN records...' },
      { id: 'scan-step-5', label: 'Calculating EMD eligibility...' },
      { id: 'scan-step-6', label: 'Generating audit certificate...' },
    ];

    const progressBar  = document.getElementById('scanProgress');
    const scanResult   = document.getElementById('scanResult');
    const scanTime     = document.getElementById('scanTime');
    demoScanBtn.disabled = true;
    demoScanBtn.classList.add('loading');
    demoScanBtn.innerHTML = '<span class="spinner"></span> Scanning...';

    // Reset
    steps.forEach(s => {
      const el = document.getElementById(s.id);
      if (el) {
        el.classList.remove('done', 'active');
      }
    });
    if (scanResult) scanResult.style.display = 'none';
    if (progressBar) progressBar.style.width = '0%';

    let currentStep = 0;
    const totalMs = 4200;
    const stepMs  = totalMs / steps.length;
    const startTime = Date.now();

    function advance() {
      if (currentStep > 0) {
        const prev = document.getElementById(steps[currentStep - 1].id);
        if (prev) prev.classList.remove('active');
        if (prev) prev.classList.add('done');
      }
      if (currentStep < steps.length) {
        const curr = document.getElementById(steps[currentStep].id);
        if (curr) curr.classList.add('active');
        const pct = ((currentStep + 1) / steps.length) * 100;
        if (progressBar) progressBar.style.width = pct + '%';
        currentStep++;
        setTimeout(advance, stepMs);
      } else {
        // Done
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        if (scanTime) scanTime.textContent = elapsed + 's';
        if (scanResult) scanResult.style.display = 'block';
        demoScanBtn.disabled = false;
        demoScanBtn.classList.remove('loading');
        demoScanBtn.innerHTML = '↻ Run Again';
      }
    }
    advance();
  }

  // ── How It Works stepper ──────────────────────────────────────────────
  const stepItems = document.querySelectorAll('.step-item');
  const stepPreview = document.getElementById('stepPreview');

  const stepContent = {
    1: {
      icon: '📄',
      title: 'Upload Your GeM Bid',
      desc: 'Drag & drop your GeM tender document (PDF/DOCX). Our AI engine instantly parses all 18+ compliance clauses from the official GeM Procurement Manual.',
      detail: 'Supported: GeM Bid PDFs, CPPP tender docs, Ministry circulars. Max size: 50 MB.',
      tag: 'Step 1 of 4'
    },
    2: {
      icon: '🤖',
      title: 'AI Clause Extraction',
      desc: 'The compliance engine maps every GeM clause — EMD conditions, MSE quotas, turnover thresholds, document requirements — to your company profile in real time.',
      detail: '94.3% accuracy on 10,000+ GeM bid documents processed.',
      tag: 'Step 2 of 4'
    },
    3: {
      icon: '🛡️',
      title: 'KYC & Document Guardrails',
      desc: 'PAN (10-box), GSTIN (15-box), Udyam, and ITR data are auto-fetched and validated against each bid clause. Expiry dates, turnover thresholds, and EMD waivers are verified instantly.',
      detail: 'Zero manual data entry — connects directly to MCA21, GSTIN portal APIs.',
      tag: 'Step 3 of 4'
    },
    4: {
      icon: '📜',
      title: 'Download Audit Certificate',
      desc: 'Get a digitally-signed PDF Compliance Audit Certificate with clause-by-clause pass/fail breakdown, risk flags, and an overall Compliance Score (0–100).',
      detail: 'Certificates are tamper-evident and accepted by GeM portal authorities.',
      tag: 'Step 4 of 4'
    }
  };

  function activateStep(stepNum) {
    stepItems.forEach(s => {
      const n = parseInt(s.dataset.step);
      s.classList.remove('active', 'completed');
      if (n < stepNum)  s.classList.add('completed');
      if (n === stepNum) s.classList.add('active');
    });

    const content = stepContent[stepNum];
    if (stepPreview && content) {
      stepPreview.innerHTML = `
        <div style="text-align:center; padding: 1rem 0 0.5rem;">
          <div style="font-size:3rem; margin-bottom:0.75rem;">${content.icon}</div>
          <span class="badge badge-blue" style="margin-bottom:0.75rem;">${content.tag}</span>
          <h3 style="font-size:1.1rem; margin-bottom:0.5rem;">${content.title}</h3>
          <p style="color:var(--slate-500); font-size:0.875rem; margin-bottom:0.75rem; line-height:1.6;">${content.desc}</p>
          <p style="font-size:0.78rem; color:var(--slate-400); font-style:italic;">${content.detail}</p>
        </div>`;
    }
  }

  stepItems.forEach(step => {
    step.addEventListener('click', () => {
      activateStep(parseInt(step.dataset.step));
    });
    step.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step.click(); }
    });
  });
  activateStep(1);

  // ── Guardrail cards ───────────────────────────────────────────────────
  document.querySelectorAll('.guardrail-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.guardrail-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
    });
  });

  // ── Animate hero on load ──────────────────────────────────────────────
  const heroEls = document.querySelectorAll('.animate-fade-up');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.style.animationPlayState = 'running';
        observer.unobserve(e.target);
      }
    });
  }, { threshold: 0.1 });

  heroEls.forEach(el => {
    el.style.animationPlayState = 'paused';
    observer.observe(el);
  });

  // start hero immediately
  document.querySelectorAll('.hero-animate').forEach(el => {
    el.style.animationPlayState = 'running';
  });
});
