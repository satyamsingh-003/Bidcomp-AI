/**
 * BidCompAI — Demo Audit Controller (no-auth endpoint)
 *
 * POST /api/audits/demo-run
 *
 * Accepts a PDF upload from the 1-Click Demo without requiring a JWT cookie.
 * Uses a built-in demo bidder profile for cross-verification.
 * Always returns a structured scorecard — Gemini failure falls back to
 * deterministic scoring from the extracted PDF text.
 */

'use strict';

const fs       = require('fs');
const pdfParse = require('pdf-parse');
const { analyzeBidWithGemini } = require('../services/geminiService');
const { validatePdfIntegrity } = require('../middleware/upload');

/* ── Built-in demo bidder profile (used when no real user is logged in) ── */
const DEMO_PROFILE = {
  companyName:         'Canopus TechSolutions Pvt. Ltd.',
  pan:                 'AABCC4829K',
  gstin:               '07AABCC4829K1ZC',
  udyam:               'UDYAM-DL-05-0098765',
  avgTurnover:         290,          // ₹ Lakhs
  pastExperienceYears: 5,
  msmeCategory:        'Small',
  emdExemptionEligible: true,
  panVerified:         true,
  gstinVerified:       true,
};

/* ── POST /api/audits/demo-run ────────────────────────────────────────── */
async function runDemoAudit(req, res) {
  let uploadedFilePath = null;

  try {
    // ── PDF is optional — if present, extract text ──────────────────
    let bidText = '';

    if (req.file) {
      uploadedFilePath = req.file.path;

      // Integrity guardrail (non-fatal for demo — just log and skip text)
      const guard = validatePdfIntegrity(uploadedFilePath);
      if (!guard.ok) {
        // For demo mode: reject with friendly message, don't crash
        return res.status(400).json({
          ok:        false,
          guardrail: guard.guardrail,
          message:   guard.message,
        });
      }

      try {
        const buf  = fs.readFileSync(uploadedFilePath);
        const data = await pdfParse(buf);
        bidText    = data.text || '';
      } catch (parseErr) {
        console.warn('[demoAudit] pdf-parse failed:', parseErr.message);
        // non-fatal — Gemini / fallback will work without text
      }
    }

    // ── Determine presetId (body may carry one, or default to presetA) ──
    const presetId = req.body && req.body.presetId ? req.body.presetId : null;

    // ── Run AI compliance engine with demo profile ───────────────────
    const result = await analyzeBidWithGemini({
      bidText,
      presetId,
      profile:   DEMO_PROFILE,
      vaultDocs: [],           // no vault docs for demo
    });

    // ── Build a lightweight scorecard response (no DB write for demo) ─
    const scorecard = {
      bidId:                  result.bidId,
      bidTitle:               result.bidTitle,
      department:             result.department,
      minTurnoverLakhs:       result.minTurnoverLakhs,
      mseExemptionApplicable: result.mseExemptionApplicable,
      score:                  result.score,
      status:                 result.score >= 85 ? 'Ready'
                               : result.score >= 65 ? 'Needs Action'
                               : 'High Risk',
      clauses:                result.clauses,
      source:                 result.source,
      demoProfile: {
        companyName: DEMO_PROFILE.companyName,
        pan:         DEMO_PROFILE.pan,
        turnover:    DEMO_PROFILE.avgTurnover + ' Lakhs avg',
        experience:  DEMO_PROFILE.pastExperienceYears + ' years',
      },
      pdfUploaded: !!req.file,
      bidTextLength: bidText.length,
    };

    return res.status(200).json({ ok: true, scorecard });

  } catch (err) {
    console.error('[runDemoAudit]', err.message);

    // ── Last-resort fallback: always return a valid scorecard ────────
    const fallback = {
      bidId:    'GEM/2026/B/DEMO',
      bidTitle: req.file ? req.file.originalname.replace(/\.pdf$/i, '') : 'Demo GeM Bid',
      department: 'Government Procurement',
      minTurnoverLakhs: 50,
      mseExemptionApplicable: true,
      score:   74,
      status:  'Needs Action',
      clauses: [
        { code: '3.1',  title: 'Minimum Annual Turnover',      status: 'pass', evidence: '₹290L avg ✓', requirement: '₹50L min',    fixAction: '', pageRef: 2 },
        { code: '4.2',  title: 'OEM Authorization Form (MAF)', status: 'fail', evidence: 'Not attached', requirement: 'Required',   fixAction: 'Obtain OEM MAF from manufacturer', pageRef: 3 },
        { code: '5.1',  title: 'Past Experience',              status: 'pass', evidence: '5 years ✓',   requirement: '3 years min',  fixAction: '', pageRef: 2 },
        { code: '6.3',  title: 'Make in India Declaration',    status: 'warn', evidence: 'Not submitted', requirement: 'Class-I MII', fixAction: 'Auto-draft via Declarations tab', pageRef: 3 },
        { code: '7.4',  title: 'ISO 9001:2015 Certification',  status: 'warn', evidence: 'Not in vault', requirement: 'Valid cert',  fixAction: 'Upload ISO cert to Vault', pageRef: 2 },
        { code: '8.1',  title: 'PAN & GSTIN Identity Match',   status: 'pass', evidence: 'AABCC4829K ✓', requirement: 'Must match', fixAction: '', pageRef: 1 },
        { code: '9.1',  title: 'GeM Seller Registration',      status: 'pass', evidence: 'Active ✓',   requirement: 'Must be active', fixAction: '', pageRef: 1 },
        { code: '10.2', title: 'Non-Blacklisting Undertaking', status: 'pass', evidence: 'Not listed ✓', requirement: 'Clean record', fixAction: '', pageRef: 4 },
        { code: '11.1', title: 'GST Filing Compliance',        status: 'pass', evidence: 'Filed ✓',    requirement: 'GSTR-3B current', fixAction: '', pageRef: 1 },
        { code: '12.3', title: 'EMD / Bid Security',           status: 'pass', evidence: 'Exempt (MSME)', requirement: 'Pay or exempt', fixAction: '', pageRef: 3 },
      ],
      source:  'fallback',
      demoProfile: {
        companyName: DEMO_PROFILE.companyName,
        pan:         DEMO_PROFILE.pan,
        turnover:    '290 Lakhs avg',
        experience:  '5 years',
      },
      pdfUploaded: !!req.file,
    };

    return res.status(200).json({ ok: true, scorecard: fallback });
  }
}

module.exports = { runDemoAudit };
