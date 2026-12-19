/**
 * BidCompAI — Buyer Controller
 *
 * GET  /api/buyer/evaluations
 * POST /api/buyer/evaluations
 */

const BuyerEvaluation      = require('../models/BuyerEvaluation');
const { analyzeBidWithGemini } = require('../services/geminiService');

/* ── Deterministic bidder screener ───────────────────────────────────── */
/**
 * Scores a single bidder row using rule-based logic when Gemini is unavailable.
 * Mirrors the frontend BIDDERS constant in buyer-evaluate.html.
 */
function screenBidder(bidder, minTurnoverLakhs = 50) {
  let score = 100;
  const checks = {
    panCheck:     'pass',
    gstCheck:     'pass',
    udyamCheck:   'na',
    isoStatus:    'pass',
    techStatus:   'pass',
    emdStatus:    'pass',
  };
  let status = 'Qualified';
  const reasons = [];

  const t = Number(bidder.turnoverLakhs) || 0;

  // Turnover check
  if (t > 0 && t < minTurnoverLakhs) {
    score -= 20;
    reasons.push(`Turnover shortfall (₹${t}L < ₹${minTurnoverLakhs}L)`);
  }

  // Explicit overrides from submitted bidder data
  if (bidder.panCheck   === 'fail') { score -= 15; checks.panCheck  = 'fail'; reasons.push('PAN mismatch'); }
  if (bidder.gstCheck   === 'fail') { score -= 10; checks.gstCheck  = 'fail'; reasons.push('GSTIN inactive'); }
  if (bidder.isoStatus  === 'fail') { score -= 10; checks.isoStatus = 'fail'; reasons.push('ISO expired'); }
  if (bidder.isoStatus  === 'warn') { score -=  8; checks.isoStatus = 'warn'; reasons.push('ISO expiring'); }
  if (bidder.techStatus === 'fail') { score -= 15; checks.techStatus= 'fail'; reasons.push('MAF not submitted'); }
  if (bidder.udyamCheck === 'fail') { score -=  5; checks.udyamCheck= 'fail'; }
  if (bidder.emdStatus  === 'fail') { score -=  5; checks.emdStatus = 'fail'; reasons.push('EMD not paid'); }

  score = Math.max(0, Math.min(100, score));
  if (score < 65) status = 'Disqualified';

  return {
    name:          bidder.name,
    score,
    status,
    reason:        reasons.join(' / '),
    turnoverLakhs: t,
    ...checks,
  };
}

/* ── GET /api/buyer/evaluations ──────────────────────────────────────── */
async function listEvaluations(req, res) {
  try {
    const evals = await BuyerEvaluation.find({ buyerId: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json({ ok: true, evaluations: evals });
  } catch (err) {
    console.error('[listEvaluations]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not fetch evaluations' });
  }
}

/* ── POST /api/buyer/evaluations ─────────────────────────────────────── */
async function createEvaluation(req, res) {
  try {
    const { bidId, category, bidders, minTurnoverLakhs } = req.body;

    if (!bidId || typeof bidId !== 'string' || bidId.trim().length < 3) {
      return res.status(400).json({ ok: false, message: 'GeM Bid ID is required' });
    }
    if (!Array.isArray(bidders) || bidders.length < 2 || bidders.length > 4) {
      return res.status(400).json({
        ok: false,
        message: 'Provide 2 to 4 bidder objects in the "bidders" array',
      });
    }
    for (const b of bidders) {
      if (!b.name || typeof b.name !== 'string' || b.name.trim().length < 2) {
        return res.status(400).json({ ok: false, message: 'Each bidder must have a "name" field' });
      }
    }

    const minT = Number(minTurnoverLakhs) || 50;

    // ── Screen each bidder (deterministic; Gemini per-bidder would be an enhancement) ──
    const screenedBidders = bidders.map((b) => screenBidder(b, minT));

    // ── Upsert (overwrite existing matrix for same buyer+bid) ─────────
    const evaluation = await BuyerEvaluation.findOneAndUpdate(
      { buyerId: req.user._id, bidId: bidId.toUpperCase().trim() },
      {
        buyerId:  req.user._id,
        bidId:    bidId.toUpperCase().trim(),
        category: (category || '').trim(),
        bidders:  screenedBidders,
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    return res.status(201).json({ ok: true, evaluation });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const msg = Object.values(err.errors).map((e) => e.message).join('; ');
      return res.status(400).json({ ok: false, message: msg });
    }
    console.error('[createEvaluation]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not create evaluation' });
  }
}

module.exports = { listEvaluations, createEvaluation };
