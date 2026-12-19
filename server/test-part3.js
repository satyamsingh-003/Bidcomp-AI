/**
 * BidCompAI — Part 3 endpoint smoke tests
 * Uses only Node built-ins. Delete after verification.
 */
const http = require('http');
const fs   = require('fs');
const path = require('path');

let cookie = '';
let bidderAuditId = '';

function req(method, urlPath, body, isMultipart) {
  return new Promise((resolve, reject) => {
    let postData, contentType, contentLength;

    if (isMultipart && body) {
      // minimal multipart/form-data for the PDF upload test
      const boundary = '----BidCompBoundary' + Date.now();
      const parts = [];
      for (const [key, val] of Object.entries(body)) {
        if (key === '__file__') {
          const fileBuf = val;
          parts.push(
            Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
            fileBuf,
            Buffer.from('\r\n')
          );
        } else {
          parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`));
        }
      }
      parts.push(Buffer.from(`--${boundary}--\r\n`));
      postData = Buffer.concat(parts);
      contentType = `multipart/form-data; boundary=${boundary}`;
      contentLength = postData.length;
    } else if (body) {
      postData = Buffer.from(JSON.stringify(body));
      contentType = 'application/json';
      contentLength = postData.length;
    }

    const opts = {
      hostname: '127.0.0.1', port: 5000, path: urlPath, method,
      headers: {
        ...(contentType   ? { 'Content-Type':   contentType }   : {}),
        ...(contentLength ? { 'Content-Length': contentLength } : {}),
        ...(cookie        ? { Cookie: cookie }                   : {}),
      },
    };

    const r = http.request(opts, (res) => {
      if (res.headers['set-cookie']) {
        cookie = res.headers['set-cookie'][0].split(';')[0];
      }
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ s: res.statusCode, b: JSON.parse(data) }); }
        catch { resolve({ s: res.statusCode, b: data }); }
      });
    });
    r.on('error', reject);
    if (postData) r.write(postData);
    r.end();
  });
}

function ok(label, cond, got) {
  if (cond) { console.log(`  ✅  ${label}`); }
  else { console.error(`  ❌  ${label} → got:`, typeof got === 'object' ? JSON.stringify(got).substring(0,120) : got); process.exitCode = 1; }
}

(async () => {
  const ts = Date.now();
  const EMAIL = `bidder.${ts}@test.com`;

  /* ── register demo bidder ──────────────────────────────────────────── */
  console.log('\n── Register bidder');
  const reg = await req('POST', '/api/auth/register', { name: 'Test Bidder', email: EMAIL, password: 'Pass123', role: 'bidder' });
  ok('201 created', reg.s === 201, reg.b);
  ok('cookie set', !!cookie, cookie);

  /* ── protect: access bidder profile without cookie (401) ─────────── */
  console.log('\n── GET /api/bidder/profile (no auth → 401)');
  const savedCookie = cookie; cookie = '';
  const noCookie = await req('GET', '/api/bidder/profile');
  ok('401 no auth', noCookie.s === 401, noCookie.b);
  cookie = savedCookie;

  /* ── GET profile (empty) ──────────────────────────────────────────── */
  console.log('\n── GET /api/bidder/profile (empty)');
  const p0 = await req('GET', '/api/bidder/profile');
  ok('200 ok', p0.s === 200, p0.b);
  ok('profile null', p0.b.profile === null, p0.b);

  /* ── PUT profile — missing name (400) ─────────────────────────────── */
  console.log('\n── PUT /api/bidder/profile (missing name → 400)');
  const pBad = await req('PUT', '/api/bidder/profile', { authorizedSignatory: 'X' });
  ok('400 validation', pBad.s === 400, pBad.b);

  /* ── PUT profile — PAN/GSTIN mismatch guardrail ───────────────────── */
  console.log('\n── PUT /api/bidder/profile (PAN-GSTIN mismatch → 400)');
  const pMismatch = await req('PUT', '/api/bidder/profile', {
    companyName: 'TestCo', authorizedSignatory: 'Alice',
    pan: 'AABCS1429B', gstin: '07XYZAB9999K1ZX' // middle 10 ≠ PAN
  });
  ok('400 mismatch guardrail', pMismatch.s === 400, pMismatch.b);
  ok('guardrail field', pMismatch.b.guardrail === 'pan_gstin_mismatch', pMismatch.b);

  /* ── PUT profile — IFSC 5th-char guardrail ───────────────────────── */
  console.log('\n── PUT /api/bidder/profile (IFSC bad 5th char → 400)');
  const pIFSC = await req('PUT', '/api/bidder/profile', {
    companyName: 'TestCo', authorizedSignatory: 'Alice',
    pan: 'AABCS1429B', gstin: '07AABCS1429B1ZX', ifsc: 'SBIN1001234' // 5th = '1' not '0'
  });
  ok('400 IFSC guardrail', pIFSC.s === 400, pIFSC.b);

  /* ── PUT profile — valid save ─────────────────────────────────────── */
  console.log('\n── PUT /api/bidder/profile (valid)');
  const pOK = await req('PUT', '/api/bidder/profile', {
    companyName: 'Sharma Tech Solutions Pvt. Ltd.',
    authorizedSignatory: 'Rahul Sharma',
    address: '412, Okhla Industrial Estate, New Delhi',
    pan: 'AABCS1429B',
    gstin: '07AABCS1429B1ZX',
    udyam: 'UDYAM-DL-01-0023456',
    ifsc: 'SBIN0001234',
    turnoverFY1: 62, turnoverFY2: 87.5, turnoverFY3: 114,
  });
  ok('200 saved', pOK.s === 200, pOK.b);
  ok('avgTurnover computed', pOK.b.profile?.avgTurnover > 0, pOK.b.profile);
  ok('entityType derived', pOK.b.profile?.entityType?.includes('Company'), pOK.b.profile);

  /* ── GET vault (empty) ────────────────────────────────────────────── */
  console.log('\n── GET /api/bidder/vault');
  const v0 = await req('GET', '/api/bidder/vault');
  ok('200 ok', v0.s === 200, v0.b);
  ok('docs array', Array.isArray(v0.b.docs), v0.b);

  /* ── POST vault upload — minimal valid PDF bytes ──────────────────── */
  console.log('\n── POST /api/bidder/vault/upload (valid minimal PDF)');
  // Minimal valid PDF that passes %PDF- check and has no /Encrypt
  const minPDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type /Catalog>>endobj\nxref\n0 0\ntrailer<</Size 1>>\nstartxref\n9\n%%EOF');
  const upOK = await req('POST', '/api/bidder/vault/upload', {
    __file__: minPDF, category: 'PAN', title: 'PAN Card Test',
    issueDate: '2020-01-01', validTill: '2030-12-31',
  }, true);
  ok('201 upload ok', upOK.s === 201, upOK.b);
  ok('doc.category = PAN', upOK.b.doc?.category === 'PAN', upOK.b.doc);
  ok('status = verified', upOK.b.doc?.status === 'verified', upOK.b.doc);

  /* ── POST vault upload — fake non-PDF bytes (400 guardrail) ───────── */
  console.log('\n── POST /api/bidder/vault/upload (not a PDF → 400)');
  const notPDF = Buffer.from('This is not a PDF file at all!');
  const upBad = await req('POST', '/api/bidder/vault/upload', {
    __file__: notPDF, category: 'GST', title: 'Bad File',
  }, true);
  ok('400 guardrail', upBad.s === 400, upBad.b);
  ok('guardrail=invalid_pdf', upBad.b.guardrail === 'invalid_pdf', upBad.b);

  /* ── POST /api/audits/run with presetA ─────────────────────────────── */
  console.log('\n── POST /api/audits/run (presetA, no PDF)');
  const ar = await req('POST', '/api/audits/run', { presetId: 'presetA' });
  ok('201 audit created', ar.s === 201, ar.b);
  ok('bidId present', !!ar.b.audit?.bidId, ar.b.audit);
  ok('score 0-100', ar.b.audit?.score >= 0 && ar.b.audit?.score <= 100, ar.b.audit);
  ok('clauses array', Array.isArray(ar.b.audit?.clauses), ar.b.audit);
  ok('versions v1', ar.b.audit?.versions?.[0]?.version === 1, ar.b.audit?.versions);
  bidderAuditId = ar.b.audit?._id;

  /* ── POST /api/audits/run — missing input (400) ─────────────────────── */
  console.log('\n── POST /api/audits/run (no input → 400)');
  const arBad = await req('POST', '/api/audits/run', {});
  ok('400 missing input', arBad.s === 400, arBad.b);

  /* ── GET /api/audits ──────────────────────────────────────────────── */
  console.log('\n── GET /api/audits');
  const auditList = await req('GET', '/api/audits');
  ok('200 ok', auditList.s === 200, auditList.b);
  ok('audits array', Array.isArray(auditList.b.audits), auditList.b);
  ok('at least 1 audit', auditList.b.audits?.length >= 1, auditList.b);

  /* ── GET /api/audits/:id ──────────────────────────────────────────── */
  console.log('\n── GET /api/audits/:id');
  const auditOne = await req('GET', `/api/audits/${bidderAuditId}`);
  ok('200 ok', auditOne.s === 200, auditOne.b);
  ok('audit._id matches', auditOne.b.audit?._id === bidderAuditId, auditOne.b.audit);

  /* ── POST /api/audits/:id/reverify ───────────────────────────────── */
  console.log('\n── POST /api/audits/:id/reverify');
  const rv = await req('POST', `/api/audits/${bidderAuditId}/reverify`, {
    fixedClauseCode: '4.2', summary: 'Attached OEM MAF',
  });
  ok('200 ok', rv.s === 200, rv.b);
  ok('score improved', rv.b.audit?.score >= auditOne.b.audit?.score, rv.b.audit);
  ok('v2 in versions', rv.b.audit?.versions?.length >= 2, rv.b.audit?.versions);

  /* ── POST /api/audits/:id/declarations ───────────────────────────── */
  console.log('\n── POST /api/audits/:id/declarations');
  const decl = await req('POST', `/api/audits/${bidderAuditId}/declarations`, {
    mii: 'MII Declaration text here',
    nonBlacklisting: 'Non-blacklisting text',
    emd: 'EMD exemption text',
  });
  ok('200 ok', decl.s === 200, decl.b);
  ok('mii saved', !!decl.b.audit?.declarations?.mii, decl.b.audit?.declarations);

  /* ── BUYER flow ───────────────────────────────────────────────────── */
  console.log('\n── Buyer demo login');
  const buyerCookieSave = cookie;
  cookie = '';
  const buyerLogin = await req('POST', '/api/auth/demo-login', { role: 'buyer' });
  ok('200 buyer login', buyerLogin.s === 200, buyerLogin.b);

  /* ── buyer: access bidder route (403) ────────────────────────────── */
  console.log('\n── Buyer accessing bidder route → 403');
  const wrongRole = await req('GET', '/api/bidder/profile');
  ok('403 role denied', wrongRole.s === 403, wrongRole.b);

  /* ── POST /api/buyer/evaluations ─────────────────────────────────── */
  console.log('\n── POST /api/buyer/evaluations');
  const eval1 = await req('POST', '/api/buyer/evaluations', {
    bidId: 'GEM/2026/B/5489210',
    category: 'IT Hardware',
    minTurnoverLakhs: 50,
    bidders: [
      { name: 'Apex Tech Solutions',  turnoverLakhs: 142, panCheck: 'pass', gstCheck: 'pass', isoStatus: 'pass', techStatus: 'pass', udyamCheck: 'pass', emdStatus: 'exempt' },
      { name: 'Nova Systems Pvt. Ltd',turnoverLakhs: 92,  panCheck: 'pass', gstCheck: 'pass', isoStatus: 'pass', techStatus: 'pass', udyamCheck: 'na',   emdStatus: 'pass' },
      { name: 'Zenith Traders & Co.', turnoverLakhs: 68,  panCheck: 'fail', gstCheck: 'fail', isoStatus: 'fail', techStatus: 'pass', udyamCheck: 'fail',  emdStatus: 'fail' },
      { name: 'Horizon Corporation',  turnoverLakhs: 32,  panCheck: 'pass', gstCheck: 'pass', isoStatus: 'pass', techStatus: 'pass', udyamCheck: 'na',    emdStatus: 'pass' },
    ],
  });
  ok('201 evaluation created', eval1.s === 201, eval1.b);
  ok('4 bidders screened',    eval1.b.evaluation?.bidders?.length === 4, eval1.b.evaluation);
  ok('Apex qualified',        eval1.b.evaluation?.bidders?.[0]?.status === 'Qualified', eval1.b.evaluation?.bidders?.[0]);
  ok('Zenith disqualified',   eval1.b.evaluation?.bidders?.[2]?.status === 'Disqualified', eval1.b.evaluation?.bidders?.[2]);
  ok('Horizon disqualified (turnover)', eval1.b.evaluation?.bidders?.[3]?.status === 'Disqualified', eval1.b.evaluation?.bidders?.[3]);

  /* ── GET /api/buyer/evaluations ──────────────────────────────────── */
  console.log('\n── GET /api/buyer/evaluations');
  const evals = await req('GET', '/api/buyer/evaluations');
  ok('200 ok', evals.s === 200, evals.b);
  ok('evaluations array', Array.isArray(evals.b.evaluations), evals.b);

  /* ── POST evaluations — only 1 bidder (400) ──────────────────────── */
  console.log('\n── POST /api/buyer/evaluations (1 bidder → 400)');
  const evalBad = await req('POST', '/api/buyer/evaluations', {
    bidId: 'GEM/2026/B/0000001', bidders: [{ name: 'OnlyOne', turnoverLakhs: 50 }],
  });
  ok('400 too few bidders', evalBad.s === 400, evalBad.b);

  console.log('\n' + '═'.repeat(55));
  if (process.exitCode === 1) {
    console.log('⚠️  Some assertions failed — see ❌ above');
  } else {
    console.log('✅  All Part 3 endpoint tests passed!');
  }
})();
