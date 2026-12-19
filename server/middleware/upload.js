/**
 * BidCompAI — Multer PDF Upload Middleware + GeM Guardrail Validator
 *
 * Guardrails enforced:
 *  1. .pdf extension + application/pdf MIME only
 *  2. 10 MB hard cap (GeM portal limit)
 *  3. Valid %PDF- file header (magic bytes check)
 *  4. /Encrypt dictionary absent (no password-protected PDFs)
 */

const multer = require('multer');
const path   = require('path');
const fs     = require('fs');

/* ── Storage engine ─────────────────────────────────────────────────── */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dest = path.join(__dirname, '..', 'uploads');
    fs.mkdirSync(dest, { recursive: true }); // ensure it exists
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    // e.g. 1748123456789-GST_Registration.pdf
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  },
});

/* ── MIME + size filter ──────────────────────────────────────────────── */
function fileFilter(req, file, cb) {
  const isPDF =
    file.mimetype === 'application/pdf' ||
    path.extname(file.originalname).toLowerCase() === '.pdf';

  if (!isPDF) {
    const err = new Error('Only PDF files are accepted by the GeM portal guardrail');
    err.code  = 'NOT_PDF';
    return cb(err, false);
  }
  cb(null, true);
}

/* ── Configured multer instance ──────────────────────────────────────── */
const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

/* ── Post-upload PDF integrity validator ─────────────────────────────── */
/**
 * Call this AFTER multer has saved the file.
 * Reads the first 2 KB of the uploaded file and blocks:
 *   - Non-PDF (missing %PDF- header)
 *   - Password-protected / encrypted PDFs (/Encrypt dictionary)
 *
 * @param {string} filePath  Absolute path to the uploaded file
 * @returns {{ ok: boolean, guardrail?: string, message?: string }}
 */
function validatePdfIntegrity(filePath) {
  try {
    const buf  = fs.readFileSync(filePath);
    const head = buf.slice(0, 5).toString('ascii');

    // 1. Magic bytes check
    if (head !== '%PDF-') {
      fs.unlinkSync(filePath);
      return {
        ok: false,
        guardrail: 'invalid_pdf',
        message: 'File does not appear to be a valid PDF — rejected by GeM guardrail',
      };
    }

    // 2. Encryption check — scan first 2 KB for /Encrypt dictionary
    const sample = buf.slice(0, Math.min(2048, buf.length)).toString('latin1');
    if (sample.includes('/Encrypt')) {
      fs.unlinkSync(filePath);
      return {
        ok: false,
        guardrail: 'encrypted',
        message:
          'Password-protected or encrypted PDFs are rejected by the GeM portal guardrail. Remove password protection and re-upload.',
      };
    }

    return { ok: true };
  } catch (err) {
    // If we can't read it, treat as invalid
    try { fs.unlinkSync(filePath); } catch {}
    return {
      ok: false,
      guardrail: 'read_error',
      message: 'Could not read uploaded file — please try again',
    };
  }
}

/* ── Multer error handler (for Express use) ──────────────────────────── */
/**
 * Express error-handling middleware to convert multer errors into clean JSON.
 * Place AFTER the route that uses upload.single() / upload.array().
 */
function multerErrorHandler(err, req, res, next) {
  if (!err) return next();

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      ok: false,
      guardrail: 'size',
      message: 'Upload blocked: file exceeds the GeM portal 10 MB limit',
    });
  }
  if (err.code === 'NOT_PDF') {
    return res.status(400).json({
      ok: false,
      guardrail: 'not_pdf',
      message: err.message,
    });
  }

  next(err); // let global handler deal with anything else
}

module.exports = { upload, validatePdfIntegrity, multerErrorHandler };
