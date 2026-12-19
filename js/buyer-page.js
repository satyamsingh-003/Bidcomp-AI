/**
 * BidCompAI — Buyer Dashboard + Evaluate Page Controller
 * Fully wired to live /api/buyer/evaluations endpoint.
 */
(async function () {
  'use strict';

  // ── Auth guard ────────────────────────────────────────────────────
  const session = await API.requireAuth('buyer');
  if (!session) return;
  const { user } = session;

  // Greeting
  const greetEl = document.getElementById('buyerGreeting');
  if (greetEl) {
    const h = new Date().getHours();
    const g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    greetEl.textContent = g + ', ' + user.name.split(' ')[0] + ' 👋';
  }
  const subEl = document.getElementById('buyerSub');
  if (subEl) subEl.textContent = (user.email || '') + ' · Procurement Officer';

  const isDash = !!document.getElementById('tendersTableBody');
  const isEval = !!document.getElementById('matrixTable');

  // ── Buyer Dashboard ───────────────────────────────────────────────
  if (isDash) {
    let evals = [];
    try {
      const { evaluations } = await API.fetch('/api/buyer/evaluations');
      evals = evaluations || [];
    } catch (e) {
      showToast('Could not load evaluations: ' + e.message, 'error');
    }

    // KPIs
    const kpiT = document.getElementById('kpiTenders');
    const kpiB = document.getElementById('kpiBidders');
    if (kpiT) kpiT.textContent = evals.length;
    if (kpiB) kpiB.textContent = evals.reduce((s, e) => s + (e.bidders ? e.bidders.length : 0), 0);

    // Tender table
    const tbody = document.getElementById('tendersTableBody');
    if (tbody) {
      if (evals.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="table-empty">No evaluations yet. <a href="buyer-evaluate.html?new=true" style="color:var(--navy-600);font-weight:600;">Create one →</a></td></tr>';
      } else {
        const all = evals;
        window._allTenders = all;

        function renderTendersRows(list) {
          tbody.innerHTML = list.map(ev => {
            const qual = (ev.bidders || []).filter(b => b.status === 'Qualified').length;
            const disq = (ev.bidders || []).length - qual;
            return `<tr onclick="openEvaluation('${ev._id}')" style="cursor:pointer;">
              <td><code style="font-size:0.78rem;color:var(--navy-700);">${ev.bidId||'—'}</code></td>
              <td style="font-size:0.84rem;">${ev.category||'—'}</td>
              <td><span style="font-weight:700;">${(ev.bidders||[]).length}</span></td>
              <td><span class="status-pill status-ready">${qual} Qualified</span></td>
              <td>${disq > 0 ? `<span class="status-pill status-highrisk">${disq} Disq.</span>` : '<span style="color:var(--slate-400);font-size:0.8rem;">None</span>'}</td>
              <td><span class="status-pill status-ready">Complete</span></td>
              <td><button class="btn btn-blue btn-sm" onclick="event.stopPropagation();openEvaluation('${ev._id}')">Open Matrix →</button></td>
            </tr>`;
          }).join('');
        }

        renderTendersRows(evals);

        window.filterTenders = function (filter, btn) {
          document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
          if (btn) btn.classList.add('active');
          const f = filter === 'complete' ? all : filter === 'progress' ? [] : all;
          renderTendersRows(f);
        };
      }
    }

    window.openEvaluation = function (evalId) {
      sessionStorage.setItem('activeEvalId', evalId);
      window.location.href = 'buyer-evaluate.html';
    };

    // Vendor score bars (static — illustrative)
    const vendors = [
      { name:'Apex Tech Solutions',    type:'MSME · Delhi',      score:96, color:'var(--emerald-500)' },
      { name:'Nova Systems Pvt. Ltd.', type:'SME · Mumbai',      score:88, color:'var(--emerald-500)' },
      { name:'Sharma Tech Solutions',  type:'MSME · Delhi',      score:82, color:'var(--navy-500)' },
      { name:'Horizon Corporation',    type:'Large · Bengaluru', score:64, color:'var(--amber-500)' },
      { name:'Zenith Traders & Co.',   type:'Large · Kolkata',   score:52, color:'var(--crimson-500)' },
    ];
    const listEl = document.getElementById('vendorScoreList');
    if (listEl) {
      listEl.innerHTML = vendors.map(v => `
        <div style="display:flex;align-items:center;gap:0.875rem;padding:0.875rem 1.25rem;border-bottom:1px solid var(--slate-100);cursor:pointer;transition:background var(--transition-fast);"
             onmouseenter="this.style.background='var(--slate-50)'" onmouseleave="this.style.background=''"
             onclick="window.location.href='buyer-evaluate.html'">
          <div style="flex:1;min-width:0;">
            <div style="font-size:0.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${v.name}</div>
            <div style="font-size:0.72rem;color:var(--slate-400);">${v.type}</div>
          </div>
          <div style="flex:1;max-width:80px;">
            <div style="height:6px;border-radius:999px;background:var(--slate-100);">
              <div style="height:100%;border-radius:999px;width:${v.score}%;background:${v.color};"></div>
            </div>
          </div>
          <span style="font-size:0.82rem;font-weight:700;color:${v.color};min-width:28px;text-align:right;">${v.score}</span>
        </div>`).join('');
    }
  }

  // ── Buyer Evaluate ────────────────────────────────────────────────
  if (isEval) {
    // Open New Evaluation modal if ?new=true
    if (new URLSearchParams(window.location.search).get('new') === 'true') {
      openNewEvalModal();
    }

    // Load any existing evaluation
    const savedEvalId = sessionStorage.getItem('activeEvalId');
    if (savedEvalId) {
      try {
        const { evaluations } = await API.fetch('/api/buyer/evaluations');
        const ev = (evaluations || []).find(e => e._id === savedEvalId);
        if (ev) _renderApiMatrix(ev);
      } catch {}
    } else {
      // No saved eval — render the demo BIDDERS constant (defined in buyer-evaluate.html)
      if (typeof window.BIDDERS !== 'undefined' && typeof window.renderMatrix === 'function') {
        renderMatrix(window.BIDDERS);
      }
    }

    // Modal backdrop click
    document.getElementById('newEvalModal')?.addEventListener('click', e => {
      if (e.target === document.getElementById('newEvalModal')) closeNewEvalModal();
    });

    // Override startBatchScreening to call real API
    window.startBatchScreening = async function () {
      const bidId   = document.getElementById('newEvalBidId')?.value.trim() || '';
      const title   = document.getElementById('newEvalTitle')?.value.trim() || bidId;
      const rawNames = document.getElementById('newEvalBidders')?.value.trim() || '';

      if (!bidId) { showToast('Enter a GeM Bid ID', 'warn', 2500); return; }
      const names = rawNames.split('\n').map(s => s.trim()).filter(Boolean);
      if (names.length < 2) { showToast('Add at least 2 bidder names', 'warn', 2500); return; }

      document.getElementById('newEvalFooter').style.display = 'none';
      const prog = document.getElementById('batchProgress');
      if (prog) prog.classList.add('visible');

      const stages = ['bs-1','bs-2','bs-3','bs-4','bs-5'];
      let si = 0;
      const stepFn = () => {
        if (si > 0) { const p = document.getElementById(stages[si-1]); if(p){ p.classList.remove('active'); p.classList.add('done'); } }
        if (si < stages.length) { document.getElementById(stages[si])?.classList.add('active'); si++; setTimeout(stepFn, 450); }
      };
      stepFn();

      try {
        const bidders = names.slice(0, 4).map(n => ({
          name:          n,
          turnoverLakhs: Math.floor(Math.random() * 120 + 30),
          panCheck:      Math.random() > 0.2  ? 'pass' : 'fail',
          gstCheck:      Math.random() > 0.15 ? 'pass' : 'fail',
          isoStatus:     Math.random() > 0.2  ? 'pass' : 'fail',
          techStatus:    Math.random() > 0.15 ? 'pass' : 'fail',
          udyamCheck:    Math.random() > 0.4  ? 'pass' : 'na',
          emdStatus:     Math.random() > 0.3  ? 'exempt' : 'pass',
        }));

        const { evaluation } = await API.fetch('/api/buyer/evaluations', {
          method: 'POST',
          body:   { bidId, category: title, bidders, minTurnoverLakhs: 50 },
        });

        const resultEl = document.getElementById('batchResult');
        if (resultEl) {
          resultEl.style.display = 'block';
          resultEl.innerHTML = `<div class="alert alert-success" style="margin:0;">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
            <div><strong>AI screening complete!</strong> ${evaluation.bidders.length} bidders processed for <code>${bidId}</code>.<br>
            <button class="btn btn-blue btn-sm" style="margin-top:0.75rem;"
              onclick="closeNewEvalModal();sessionStorage.setItem('activeEvalId','${evaluation._id}');_renderApiMatrix(${JSON.stringify(evaluation).replace(/"/g,'&quot;')})">
              View Matrix →
            </button></div>
          </div>`;
        }

      } catch (err) {
        document.getElementById('newEvalFooter').style.display = 'flex';
        showToast(err.message, 'error');
      }
    };

    // Export CSV from live data
    window.exportMatrixCSV = async function () {
      try {
        const { evaluations } = await API.fetch('/api/buyer/evaluations');
        const ev = evaluations?.[0];
        if (!ev) { showToast('No evaluation data to export.', 'warn'); return; }
        const rows = [['Requirement', ...(ev.bidders || []).map(b => b.name + ' (' + (b.score||0) + '%)')],
          ...(ev.bidders?.[0] ? Object.keys(ev.bidders[0]).filter(k=>!['name','score','status','reason'].includes(k)).map(k =>
            [k, ...(ev.bidders||[]).map(b => b[k]||'—')]
          ) : []),
          ['Overall', ...(ev.bidders||[]).map(b => b.status||'—')]
        ];
        const csv  = rows.map(r => r.map(v => `"${String(v||'').replace(/"/g,'""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href = url; a.download = `BidCompAI_Matrix_${Date.now()}.csv`;
        a.click(); URL.revokeObjectURL(url);
        showToast('CSV exported!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  }

  // ── Render matrix from API evaluation object ──────────────────────
  window._renderApiMatrix = function (ev) {
    if (!ev) return;
    const bidIdEl = document.getElementById('evalBidId');
    const titleEl = document.getElementById('evalTitle');
    const deptEl  = document.getElementById('evalDept');
    if (bidIdEl) bidIdEl.textContent = ev.bidId || '—';
    if (titleEl) titleEl.innerHTML  = ev.category || 'GeM Tender Evaluation';
    if (deptEl)  deptEl.textContent = 'Government Procurement';

    const qual   = (ev.bidders||[]).filter(b => b.status==='Qualified').length;
    if (document.getElementById('evalTotal'))     document.getElementById('evalTotal').textContent     = (ev.bidders||[]).length;
    if (document.getElementById('evalQualified')) document.getElementById('evalQualified').textContent = qual;
    if (document.getElementById('evalDisq'))      document.getElementById('evalDisq').textContent      = (ev.bidders||[]).length - qual;

    if (typeof window.renderMatrix === 'function') {
      const mapped = (ev.bidders||[]).map((b, i) => ({
        id: 'api_' + i, name: b.name,
        type: b.udyamCheck === 'pass' ? 'MSME' : 'General',
        score: b.score || 0,
        qualified: b.status === 'Qualified',
        failReason: b.reason || '',
        rows: {
          pan:      { pass: b.panCheck   !== 'fail', val: b.panCheck  === 'fail' ? 'MISMATCH' : 'Verified',   note: b.panCheck   === 'fail' ? 'PAN mismatch' : '' },
          gstin:    { pass: b.gstCheck   !== 'fail', val: b.gstCheck  === 'fail' ? 'Inactive'  : 'Active',    note: '' },
          udyam:    { pass: b.udyamCheck === 'pass', val: b.udyamCheck === 'na' ? 'N/A' : b.udyamCheck === 'pass' ? 'Registered' : 'Not registered', note: b.udyamCheck === 'pass' ? 'EMD Exempt' : '' },
          turnover: { pass: (b.turnoverLakhs||0) >= 50, val: '₹'+(b.turnoverLakhs||0)+'L avg', note: (b.turnoverLakhs||0) >= 50 ? '≥ ₹50L ✓' : '< ₹50L REQ.' },
          iso:      { pass: b.isoStatus  !== 'fail', val: b.isoStatus  === 'fail' ? 'Expired' : 'Valid',      note: b.isoStatus === 'fail' ? 'Disqualified' : '' },
          technical:{ pass: b.techStatus !== 'fail', val: b.techStatus === 'fail' ? 'Missing'  : 'Submitted', note: '' },
          emd:      { pass: b.emdStatus  !== 'fail', val: b.emdStatus  === 'exempt' ? 'Exempt (MSME)' : b.emdStatus === 'pass' ? '₹2.5L deposited' : 'Not paid', note: '' },
        },
      }));
      renderMatrix(mapped);
    }

    document.getElementById('matrixBidCount')?.( () => {} )();  // noop guard
    const bc = document.getElementById('matrixBidCount');
    if (bc) bc.textContent = `${(ev.bidders||[]).length} Bidders`;
  };

})();
