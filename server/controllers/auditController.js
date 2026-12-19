/**
 * BidCompAI — Audit Controller
 *
 * POST /api/audits/run
 * GET  /api/audits
 * GET  /api/audits/:id
 * POST /api/audits/:id/reverify
 * POST /api/audits/:id/declarations
 */

const fs       = require('fs');
const pdfParse = require('pdf-parse');

const AuditReport  = require('../models/AuditReport');
const CompanyProfile = require('../models/CompanyProfile');
const VaultDoc     = require('../models/VaultDoc');
const { analyzeBidWithGemini } = require('../services/geminiService');
const { validatePdfIntegrity } = require('../middleware/upload');

/* ── POST /api/audits/run ────────────────────────────────────────────── */
async function runAudit(req, res) {
  let uploadedFilePath = null;

  try {
    const { presetId, attachedExtraDocs } = req.body;

    // ── Validate input: either a PDF upload or a preset ID ────────────
    if (!req.file && !presetId) {
      return res.status(400).json({
        ok: false,
        message: 'Provide a GeM Bid PDF file or a presetId (presetA / presetB)',
      });
    }

    // ── PDF path and guardrail check ──────────────────────────────────
    let bidText = '';

    if (req.file) {
      uploadedFilePath = req.file.path;

      const guard = validatePdfIntegrity(uploadedFilePath);
      if (!guard.ok) {
        return res.status(400).json(guard);
      }

      try {
        const buf  = fs.readFileSync(uploadedFilePath);
        const data = await pdfParse(buf);
        bidText    = data.text || '';
      } catch {
        // non-fatal — Gemini / fallback will work without text
      }
    }

    // ── Load bidder context ───────────────────────────────────────────
    const [profile, vaultDocs] = await Promise.all([
      CompanyProfile.findOne({ userId: req.user._id }),
      VaultDoc.find({ userId: req.user._id }),
    ]);

    // ── Run AI compliance engine ──────────────────────────────────────
    const result = await analyzeBidWithGemini({
      bidText,
      presetId: presetId || null,
      profile,
      vaultDocs,
    });

    // ── Persist AuditReport ───────────────────────────────────────────
    const audit = await AuditReport.create({
      userId:                 req.user._id,
      bidId:                  result.bidId,
      bidTitle:               result.bidTitle,
      department:             result.department || '',
      bidEndDate:             result.bidEndDate || null,
      minTurnoverLakhs:       result.minTurnoverLakhs,
      pastExperienceYears:    result.pastExperienceYears,
      mseExemptionApplicable: result.mseExemptionApplicable,
      score:                  result.score,
      clauses:                result.clauses,
      versions: [
        { version: 1, score: result.score, timestamp: new Date(), summary: 'Initial audit (v1)' },
      ],
    });

    return res.status(201).json({ ok: true, audit, source: result.source });
  } catch (err) {
    console.error('[runAudit]', err.message);
    return res.status(500).json({ ok: false, message: 'Audit engine failed — please try again' });
  }
}

/* ── GET /api/audits ─────────────────────────────────────────────────── */
async function listAudits(req, res) {
  try {
    const audits = await AuditReport.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .select('-clauses'); // omit heavy clause array from list view
    return res.status(200).json({ ok: true, audits });
  } catch (err) {
    console.error('[listAudits]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not fetch audits' });
  }
}

/* ── GET /api/audits/:id ─────────────────────────────────────────────── */
async function getAudit(req, res) {
  try {
    const audit = await AuditReport.findOne({ _id: req.params.id, userId: req.user._id });
    if (!audit) {
      return res.status(404).json({ ok: false, message: 'Audit not found' });
    }
    return res.status(200).json({ ok: true, audit });
  } catch (err) {
    console.error('[getAudit]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not fetch audit' });
  }
}

/* ── POST /api/audits/:id/reverify ───────────────────────────────────── */
async function reverify(req, res) {
  try {
    const audit = await AuditReport.findOne({ _id: req.params.id, userId: req.user._id });
    if (!audit) {
      return res.status(404).json({ ok: false, message: 'Audit not found' });
    }

    const { fixedClauseCode, summary } = req.body;

    if (!fixedClauseCode) {
      return res.status(400).json({ ok: false, message: 'fixedClauseCode is required' });
    }

    // Recalculate score: find the failing clause and flip it to 'pass'
    const DEDUCTIONS = { '3.1': 20, '4.2': 15, '8.1': 15, '7.4': 10, '12.3': 5, '11.1': 3 };
    const boost = DEDUCTIONS[fixedClauseCode] || 10;

    const updatedClauses = audit.clauses.map((c) =>
      c.code === fixedClauseCode
        ? { ...c.toObject(), status: 'pass', fixAction: '', evidence: 'Fixed — document attached' }
        : c.toObject()
    );

    const newScore = Math.min(100, audit.score + boost);
    const nextVersion = (audit.versions.length || 0) + 1;

    audit.score   = newScore;
    audit.clauses = updatedClauses;
    audit.versions.push({
      version:   nextVersion,
      score:     newScore,
      timestamp: new Date(),
      summary:   summary || `Fixed clause ${fixedClauseCode} — +${boost} pts (v${nextVersion})`,
    });

    await audit.save(); // triggers status auto-update via pre-save hook

    return res.status(200).json({ ok: true, audit });
  } catch (err) {
    console.error('[reverify]', err.message);
    return res.status(500).json({ ok: false, message: 'Re-verify failed' });
  }
}

/* ── POST /api/audits/:id/declarations ───────────────────────────────── */
async function saveDeclarations(req, res) {
  try {
    const audit = await AuditReport.findOne({ _id: req.params.id, userId: req.user._id });
    if (!audit) {
      return res.status(404).json({ ok: false, message: 'Audit not found' });
    }

    const { mii, nonBlacklisting, emd } = req.body;

    if (mii            !== undefined) audit.declarations.mii            = mii;
    if (nonBlacklisting !== undefined) audit.declarations.nonBlacklisting = nonBlacklisting;
    if (emd            !== undefined) audit.declarations.emd            = emd;

    // If MII declaration is attached, it fixes clause 6.3
    if (mii) {
      audit.clauses = audit.clauses.map((c) =>
        c.code === '6.3'
          ? { ...c.toObject(), status: 'pass', evidence: 'MII Declaration attached', fixAction: '' }
          : c.toObject()
      );
    }

    await audit.save();

    return res.status(200).json({ ok: true, audit });
  } catch (err) {
    console.error('[saveDeclarations]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not save declarations' });
  }
}

module.exports = { runAudit, listAudits, getAudit, reverify, saveDeclarations };
