/**
 * BidCompAI — Bidder Controller
 *
 * GET  /api/bidder/profile
 * PUT  /api/bidder/profile
 * GET  /api/bidder/vault
 * POST /api/bidder/vault/upload
 * PATCH/api/bidder/vault/:id/expiry
 */

const fs            = require('fs');
const pdfParse      = require('pdf-parse');
const User          = require('../models/User');
const CompanyProfile= require('../models/CompanyProfile');
const VaultDoc      = require('../models/VaultDoc');
const { validatePdfIntegrity } = require('../middleware/upload');

/* ── helpers ─────────────────────────────────────────────────────────── */

const PAN_REGEX   = /[A-Z]{5}[0-9]{4}[A-Z]/g;
const GSTIN_REGEX = /[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}/g;

/** Derive expiry status from a validTill date */
function deriveStatus(validTill) {
  if (!validTill) return 'verified';
  const days = Math.ceil((new Date(validTill) - new Date()) / 86400000);
  if (days < 0)       return 'expired';
  if (days <= 30)     return 'expiring';
  return 'verified';
}

/* ── GET /api/bidder/profile ─────────────────────────────────────────── */
async function getProfile(req, res) {
  try {
    const profile = await CompanyProfile.findOne({ userId: req.user._id });
    return res.status(200).json({ ok: true, profile: profile || null });
  } catch (err) {
    console.error('[getProfile]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not fetch company profile' });
  }
}

/* ── PUT /api/bidder/profile ─────────────────────────────────────────── */
async function upsertProfile(req, res) {
  try {
    const {
      companyName, authorizedSignatory, address,
      pan, gstin, udyam, ifsc,
      turnoverFY1, turnoverFY2, turnoverFY3,
    } = req.body;

    // ── Field validation ─────────────────────────────────────────────
    if (!companyName || companyName.trim().length < 2) {
      return res.status(400).json({ ok: false, message: 'Company name is required (min 2 chars)' });
    }
    if (!authorizedSignatory || authorizedSignatory.trim().length < 2) {
      return res.status(400).json({ ok: false, message: 'Authorized signatory name is required' });
    }

    // PAN validation
    if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan.toUpperCase())) {
      return res.status(400).json({ ok: false, message: 'Invalid PAN format (must be AAAAA9999A)' });
    }

    // GSTIN validation
    if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/.test(gstin.toUpperCase())) {
      return res.status(400).json({ ok: false, message: 'Invalid GSTIN format (15 characters)' });
    }

    // PAN–GSTIN match guardrail
    if (pan && gstin) {
      const panUp    = pan.toUpperCase();
      const gstinUp  = gstin.toUpperCase();
      const panInGST = gstinUp.substring(2, 12);
      if (panInGST !== panUp) {
        return res.status(400).json({
          ok: false,
          guardrail: 'pan_gstin_mismatch',
          message: 'PAN & GSTIN mismatch — the middle 10 characters of GSTIN must match your PAN exactly',
        });
      }
    }

    // IFSC 5th-character guardrail
    if (ifsc) {
      const ifscUp = ifsc.toUpperCase();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscUp)) {
        return res.status(400).json({
          ok: false,
          guardrail: 'ifsc_invalid',
          message: 'Invalid IFSC — must be 11 characters with the 5th character always "0" (e.g. SBIN0001234)',
        });
      }
    }

    // ── Upsert ───────────────────────────────────────────────────────
    const profileData = {
      userId:              req.user._id,
      companyName:         companyName.trim(),
      authorizedSignatory: authorizedSignatory.trim(),
      address:             (address || '').trim(),
      pan:                 pan  ? pan.toUpperCase().trim()  : '',
      gstin:               gstin ? gstin.toUpperCase().trim() : '',
      udyam:               udyam ? udyam.toUpperCase().trim() : '',
      ifsc:                ifsc  ? ifsc.toUpperCase().trim()  : '',
      turnoverFY1: Number(turnoverFY1) || 0,
      turnoverFY2: Number(turnoverFY2) || 0,
      turnoverFY3: Number(turnoverFY3) || 0,
      // Verification flags — true only when field passes its full regex
      panVerified:   pan   ? /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan.toUpperCase())   : false,
      gstinVerified: gstin ? /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/.test(gstin.toUpperCase()) : false,
      ifscVerified:  ifsc  ? /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc.toUpperCase())   : false,
    };

    const profile = await CompanyProfile.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    // Mark user's profile as complete
    await User.findByIdAndUpdate(req.user._id, { isProfileComplete: true });

    return res.status(200).json({ ok: true, profile });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const msg = Object.values(err.errors).map((e) => e.message).join('; ');
      return res.status(400).json({ ok: false, message: msg });
    }
    console.error('[upsertProfile]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not save company profile' });
  }
}

/* ── GET /api/bidder/vault ───────────────────────────────────────────── */
async function getVault(req, res) {
  try {
    const filter = {};
    if (req.query.filter === 'expiring') {
      filter.status = { $in: ['expiring', 'expired'] };
    }
    const docs = await VaultDoc.find({ userId: req.user._id, ...filter }).sort({ createdAt: -1 });
    return res.status(200).json({ ok: true, docs });
  } catch (err) {
    console.error('[getVault]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not fetch vault documents' });
  }
}

/* ── POST /api/bidder/vault/upload ───────────────────────────────────── */
async function uploadVaultDoc(req, res) {
  try {
    // multer has already saved the file to disk at this point
    if (!req.file) {
      return res.status(400).json({ ok: false, message: 'No PDF file attached' });
    }

    // ── GeM Guardrail: validate PDF integrity ─────────────────────────
    const guardResult = validatePdfIntegrity(req.file.path);
    if (!guardResult.ok) {
      return res.status(400).json(guardResult);
    }

    // ── Required metadata ─────────────────────────────────────────────
    const { category, title, issueDate, validTill } = req.body;

    if (!category || !['GST','PAN','UDYAM','ISO','TURNOVER','OEM','STARTUP'].includes(category)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ ok: false, message: 'Valid document category is required' });
    }
    if (!title || title.trim().length < 2) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ ok: false, message: 'Document title is required' });
    }

    // ── pdf-parse: extract text for PAN/GSTIN regex scan ──────────────
    let extractedPan  = '';
    let extractedGstin = '';

    try {
      const fileBuffer = fs.readFileSync(req.file.path);
      const pdfData    = await pdfParse(fileBuffer);
      const text       = pdfData.text.toUpperCase();

      const panMatches   = text.match(PAN_REGEX)   || [];
      const gstinMatches = text.match(GSTIN_REGEX) || [];

      extractedPan   = panMatches[0]   || '';
      extractedGstin = gstinMatches[0] || '';
    } catch {
      // pdf-parse failure is non-fatal — skip extraction
    }

    // ── Cross-document PAN/GSTIN identity guardrail ───────────────────
    if (extractedPan || extractedGstin) {
      const profile = await CompanyProfile.findOne({ userId: req.user._id });

      if (profile && profile.pan) {
        // If a PAN was extracted from the PDF and it doesn't match KYC PAN
        if (extractedPan && extractedPan !== profile.pan) {
          fs.unlinkSync(req.file.path);
          return res.status(400).json({
            ok: false,
            guardrail: 'mismatch',
            message: `Cross-document identity mismatch: extracted PAN (${extractedPan}) does not match your KYC PAN (${profile.pan}). Verify you are uploading the correct company certificate.`,
          });
        }
        // GSTIN mismatch (only if profile has GSTIN set)
        if (profile.gstin && extractedGstin && extractedGstin !== profile.gstin) {
          fs.unlinkSync(req.file.path);
          return res.status(400).json({
            ok: false,
            guardrail: 'mismatch',
            message: `Cross-document identity mismatch: extracted GSTIN (${extractedGstin}) does not match your KYC GSTIN (${profile.gstin}).`,
          });
        }
      }
    }

    // ── Save VaultDoc ─────────────────────────────────────────────────
    const doc = await VaultDoc.create({
      userId:        req.user._id,
      category,
      title:         title.trim(),
      fileName:      req.file.filename,
      filePath:      req.file.path,
      fileSizeBytes: req.file.size,
      issueDate:     issueDate ? new Date(issueDate) : null,
      validTill:     validTill ? new Date(validTill) : null,
      extractedPan,
      extractedGstin,
      // status is auto-derived by VaultDoc pre-save hook
    });

    return res.status(201).json({ ok: true, doc });
  } catch (err) {
    // Clean up file on any unexpected error
    if (req.file?.path) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }
    if (err.name === 'ValidationError') {
      const msg = Object.values(err.errors).map((e) => e.message).join('; ');
      return res.status(400).json({ ok: false, message: msg });
    }
    console.error('[uploadVaultDoc]', err.message);
    return res.status(500).json({ ok: false, message: 'Upload failed — please try again' });
  }
}

/* ── PATCH /api/bidder/vault/:id/expiry ──────────────────────────────── */
async function updateExpiry(req, res) {
  try {
    const { validTill } = req.body;
    if (!validTill) {
      return res.status(400).json({ ok: false, message: 'validTill date is required' });
    }

    const doc = await VaultDoc.findOne({ _id: req.params.id, userId: req.user._id });
    if (!doc) {
      return res.status(404).json({ ok: false, message: 'Document not found in your vault' });
    }

    doc.validTill = new Date(validTill);
    // status will be re-derived by the pre-save hook
    await doc.save();

    return res.status(200).json({ ok: true, doc });
  } catch (err) {
    console.error('[updateExpiry]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not update expiry date' });
  }
}

module.exports = { getProfile, upsertProfile, getVault, uploadVaultDoc, updateExpiry };
