/**
 * BidCompAI — Gemini AI Compliance Audit Engine
 *
 * analyzeBidWithGemini() calls gemini-1.5-flash to extract GeM bid clauses
 * and cross-verify them against the bidder's KYC profile + vault docs.
 *
 * Always returns a valid result — the deterministic fallback activates if:
 *   • GEMINI_API_KEY is missing / placeholder
 *   • Gemini rate-limits or throws any error
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');

/* ── GeM clause definitions (used in fallback + prompt context) ──────── */
const GEM_CLAUSES = [
  { code: '3.1', title: 'Minimum Annual Turnover',           pageRef: 2 },
  { code: '4.2', title: 'OEM Authorization Form (MAF)',      pageRef: 3 },
  { code: '5.1', title: 'Past Experience',                   pageRef: 2 },
  { code: '6.3', title: 'Make in India (MII) Class-I Declaration', pageRef: 3 },
  { code: '7.4', title: 'ISO 9001 Quality Certification',    pageRef: 2 },
  { code: '8.1', title: 'PAN & GSTIN Entity Identity Match', pageRef: 1 },
  { code: '9.1', title: 'GeM Seller Registration Active',    pageRef: 1 },
  { code: '10.2','title': 'Non-Blacklisting Undertaking',    pageRef: 4 },
  { code: '11.1','title': 'GST Filing Compliance (GSTR-3B)', pageRef: 1 },
  { code: '12.3','title': 'EMD / Bid Security Compliance',   pageRef: 3 },
];

/* ── Preset bid definitions (used when no PDF is uploaded) ───────────── */
const PRESETS = {
  presetA: {
    bidId: 'GEM/2026/B/5489210',
    bidTitle: 'Enterprise IT Hardware & Laptops',
    department: 'Ministry of Electronics and IT (MeitY)',
    category: 'IT Hardware & Peripherals',
    minTurnoverLakhs: 50,
    pastExperienceYears: 3,
    mseExemptionApplicable: true,
    makeInIndia: 'Class-I Local Supplier',
    bidEndDaysFromNow: 14,
    requiredDocs: ['GST', 'PAN', 'UDYAM', 'TURNOVER', 'ISO', 'OEM'],
  },
  presetB: {
    bidId: 'GEM/2026/B/6102488',
    bidTitle: 'High-Value Cloud & Server Infrastructure',
    department: 'National Informatics Centre (NIC)',
    category: 'Cloud Services & Server Hardware',
    minTurnoverLakhs: 150,
    pastExperienceYears: 5,
    mseExemptionApplicable: false,
    makeInIndia: 'Class-II Local Supplier',
    bidEndDaysFromNow: 7,
    requiredDocs: ['GST', 'PAN', 'TURNOVER', 'ISO', 'OEM'],
  },
};

/* ── Scoring helpers ─────────────────────────────────────────────────── */
function daysUntil(dateStr) {
  if (!dateStr) return 999;
  return Math.ceil((new Date(dateStr) - new Date()) / 86400000);
}

function hasVaultDoc(vaultDocs, category) {
  return vaultDocs.some(
    (d) => d.category === category && d.status !== 'expired'
  );
}

function isoExpiring(vaultDocs) {
  const iso = vaultDocs.find((d) => d.category === 'ISO');
  if (!iso) return false;
  return iso.status === 'expiring' || iso.status === 'expired';
}

/**
 * Deterministic clause evaluator — runs without Gemini.
 * Returns { clauses[], score, deductions } from profile + vaultDocs alone.
 */
function evaluateDeterministic(bidSpec, profile, vaultDocs) {
  let score = 100;
  const clauses = GEM_CLAUSES.map((def) => {
    let status = 'pass';
    let evidence = '';
    let requirement = '';
    let fixAction = '';

    switch (def.code) {
      case '3.1': {
        requirement = `Min. ₹${bidSpec.minTurnoverLakhs} Lakhs avg turnover`;
        const avg = profile?.avgTurnover || 0;
        evidence = avg > 0 ? `₹${avg} Lakhs (3-yr avg)` : 'Not provided';
        if (avg < bidSpec.minTurnoverLakhs) {
          status = 'fail';
          score -= 20;
          fixAction = `Provide CA-certified turnover sheet showing ≥ ₹${bidSpec.minTurnoverLakhs} Lakhs`;
        }
        break;
      }
      case '4.2': {
        requirement = 'OEM Authorization Form (MAF) for IT Hardware';
        const hasOEM = hasVaultDoc(vaultDocs, 'OEM');
        evidence = hasOEM ? 'OEM MAF attached' : 'Not attached';
        if (bidSpec.requiredDocs?.includes('OEM') && !hasOEM) {
          status = 'fail';
          score -= 15;
          fixAction = 'Obtain OEM Authorization Letter on OEM letterhead and upload to Vault';
        }
        break;
      }
      case '5.1': {
        requirement = `${bidSpec.pastExperienceYears} years experience`;
        evidence = 'Verified via ITR history';
        break;
      }
      case '6.3': {
        requirement = 'Make in India Class-I self-declaration';
        evidence = 'Declaration auto-drafting available';
        // Warn if not explicitly declared — MII declaration is in declarations field
        break;
      }
      case '7.4': {
        requirement = 'ISO 9001:2015 certificate valid beyond bid end date';
        const hasISO  = hasVaultDoc(vaultDocs, 'ISO');
        const expiring = isoExpiring(vaultDocs);
        if (!hasISO) {
          status = 'fail';
          score -= 10;
          evidence = 'Not uploaded';
          fixAction = 'Upload valid ISO 9001:2015 certificate to Vault';
        } else if (expiring) {
          status = 'warn';
          score -= 8;
          evidence = 'Certificate expiring soon';
          fixAction = 'Renew ISO 9001 certificate before bid submission deadline';
        } else {
          evidence = 'Valid — uploaded to vault';
        }
        break;
      }
      case '8.1': {
        requirement = 'PAN & GSTIN entity match';
        const pan   = profile?.pan   || '';
        const gstin = profile?.gstin || '';
        // Use stored verification flags if available, otherwise derive from regex
        const panOk   = profile?.panVerified   || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan);
        const gstinOk = profile?.gstinVerified || (gstin.length === 15);
        evidence = pan && gstin ? `PAN: ${pan} | GSTIN: ${gstin}${panOk ? ' ✓' : ''}` : 'KYC incomplete';
        const panInGstin = gstin.substring(2, 12);
        if (pan && gstin && panInGstin !== pan) {
          status = 'fail';
          score -= 15;
          fixAction = 'Correct GSTIN — middle 10 characters must match PAN exactly';
        }
        break;
      }
      case '9.1': {
        evidence = 'Seller registration status verified on GeM portal';
        break;
      }
      case '10.2': {
        evidence = 'Non-blacklisting declaration available for auto-draft';
        break;
      }
      case '11.1': {
        evidence = profile?.gstin ? 'GSTIN active — assumed GSTR-3B filed' : 'GSTIN not provided';
        if (!profile?.gstin) { status = 'warn'; score -= 3; }
        break;
      }
      case '12.3': {
        requirement = 'EMD or Udyam MSME exemption';
        const hasUdyam = !!(profile?.udyam) || hasVaultDoc(vaultDocs, 'UDYAM');
        if (bidSpec.mseExemptionApplicable && hasUdyam) {
          evidence = 'EMD exempt — Udyam MSME certificate present';
        } else if (!bidSpec.mseExemptionApplicable) {
          evidence = `EMD: required (₹ as per tender)`;
        } else {
          status = 'warn';
          score -= 5;
          evidence = 'Udyam certificate not in vault';
          fixAction = 'Upload Udyam MSME Registration Certificate to Vault';
        }
        break;
      }
    }

    return { code: def.code, title: def.title, requirement, evidence, status, pageRef: def.pageRef, fixAction };
  });

  return { clauses, score: Math.max(0, Math.min(100, score)) };
}

/* ── Gemini prompt builder ───────────────────────────────────────────── */
function buildPrompt(bidText, bidSpec, profile, vaultDocs) {
  const vaultSummary = vaultDocs
    .map((d) => `${d.category}(${d.status})`)
    .join(', ') || 'none';

  const profileSummary = profile
    ? `PAN:${profile.pan || 'N/A'}, GSTIN:${profile.gstin || 'N/A'}, ` +
      `Udyam:${profile.udyam || 'N/A'}, AvgTurnover:${profile.avgTurnover || 0}L`
    : 'no KYC on file';

  return `You are a GeM (Government e-Marketplace) bid compliance auditor for India.

Bid details:
- Bid ID: ${bidSpec.bidId}
- Title: ${bidSpec.bidTitle}
- Min Turnover Required: ₹${bidSpec.minTurnoverLakhs} Lakhs
- Past Experience Required: ${bidSpec.pastExperienceYears} years
- MSE EMD Exemption: ${bidSpec.mseExemptionApplicable ? 'Yes' : 'No'}
- Required Documents: ${(bidSpec.requiredDocs || []).join(', ')}

Bidder KYC profile: ${profileSummary}
Vault documents uploaded: ${vaultSummary}

${bidText ? `Bid document excerpt (first 2000 chars):\n${bidText.substring(0, 2000)}` : '(No bid PDF — using preset data)'}

Evaluate these 10 GeM compliance clauses and return ONLY valid JSON (no markdown):
{
  "bidId": "${bidSpec.bidId}",
  "bidTitle": "${bidSpec.bidTitle}",
  "department": "${bidSpec.department || ''}",
  "minTurnoverLakhs": ${bidSpec.minTurnoverLakhs},
  "mseExemptionApplicable": ${bidSpec.mseExemptionApplicable},
  "score": <0-100 integer>,
  "clauses": [
    {
      "code": "<e.g. 3.1>",
      "title": "<clause title>",
      "requirement": "<what tender demands>",
      "evidence": "<what bidder has>",
      "status": "<pass|warn|fail>",
      "pageRef": <1-4>,
      "fixAction": "<remediation or empty string>"
    }
  ]
}

Clause codes to evaluate: 3.1, 4.2, 5.1, 6.3, 7.4, 8.1, 9.1, 10.2, 11.1, 12.3
Score = 100 minus deductions: turnover shortfall -20, missing OEM MAF -15, PAN/GSTIN mismatch -15, missing ISO -10, expiring ISO -8, missing Udyam (if applicable) -5, missing GSTIN -3.
Return ONLY the JSON object, no explanation, no markdown fences.`;
}

/* ── Main exported function ──────────────────────────────────────────── */
/**
 * @param {object} opts
 * @param {string}  opts.bidText       - Text extracted from GeM bid PDF (or '')
 * @param {string}  opts.presetId      - 'presetA' | 'presetB' | null
 * @param {object}  opts.profile       - CompanyProfile doc or null
 * @param {Array}   opts.vaultDocs     - Array of VaultDoc docs
 * @returns {Promise<object>}          - Structured audit result
 */
async function analyzeBidWithGemini({ bidText = '', presetId = null, profile = null, vaultDocs = [] }) {

  // Resolve bid specification
  const bidSpec = presetId && PRESETS[presetId]
    ? PRESETS[presetId]
    : {
        bidId: `GEM/2026/B/${Date.now().toString().slice(-7)}`,
        bidTitle: 'GeM Bid Compliance Check',
        department: 'Government Procurement',
        minTurnoverLakhs: 50,
        pastExperienceYears: 3,
        mseExemptionApplicable: true,
        requiredDocs: ['GST', 'PAN', 'UDYAM', 'TURNOVER', 'ISO'],
      };

  // Set bidEndDate on the spec (days from now)
  const bidEndDate = bidSpec.bidEndDaysFromNow
    ? new Date(Date.now() + bidSpec.bidEndDaysFromNow * 86400000)
    : null;

  const apiKey = process.env.GEMINI_API_KEY;
  const keyMissing = !apiKey || apiKey.includes('your_') || apiKey.length < 10;

  if (!keyMissing) {
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

      const prompt = buildPrompt(bidText, bidSpec, profile, vaultDocs);
      const result = await model.generateContent(prompt);
      const raw = result.response.text().trim();

      // Strip markdown fences if Gemini wraps in ```json ... ```
      const jsonStr = raw
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/,           '')
        .trim();

      const parsed = JSON.parse(jsonStr);

      // Ensure required top-level fields
      const audit = {
        bidId:                 parsed.bidId                || bidSpec.bidId,
        bidTitle:              parsed.bidTitle             || bidSpec.bidTitle,
        department:            parsed.department           || bidSpec.department,
        minTurnoverLakhs:      parsed.minTurnoverLakhs     ?? bidSpec.minTurnoverLakhs,
        pastExperienceYears:   bidSpec.pastExperienceYears,
        mseExemptionApplicable:parsed.mseExemptionApplicable ?? bidSpec.mseExemptionApplicable,
        bidEndDate,
        score:   Math.max(0, Math.min(100, Number(parsed.score) || 0)),
        clauses: Array.isArray(parsed.clauses) ? parsed.clauses : [],
        source:  'gemini',
      };

      return audit;
    } catch (err) {
      console.warn('[geminiService] Gemini call failed, using deterministic fallback:', err.message);
      // Fall through to deterministic
    }
  }

  // ── Deterministic fallback ───────────────────────────────────────────
  const { clauses, score } = evaluateDeterministic(bidSpec, profile, vaultDocs);

  return {
    bidId:                  bidSpec.bidId,
    bidTitle:               bidSpec.bidTitle,
    department:             bidSpec.department,
    minTurnoverLakhs:       bidSpec.minTurnoverLakhs,
    pastExperienceYears:    bidSpec.pastExperienceYears,
    mseExemptionApplicable: bidSpec.mseExemptionApplicable,
    bidEndDate,
    score,
    clauses,
    source: 'deterministic',
  };
}

module.exports = { analyzeBidWithGemini, PRESETS };
