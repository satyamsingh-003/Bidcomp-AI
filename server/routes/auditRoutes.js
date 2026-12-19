/**
 * BidCompAI — Audit Routes
 *
 * All routes require: protect + requireRole('bidder')
 *
 * POST /api/audits/run
 * GET  /api/audits
 * GET  /api/audits/:id
 * POST /api/audits/:id/reverify
 * POST /api/audits/:id/declarations
 */

const express = require('express');
const router  = express.Router();

const { protect, requireRole } = require('../middleware/auth');
const { upload, multerErrorHandler } = require('../middleware/upload');
const {
  runAudit,
  listAudits,
  getAudit,
  reverify,
  saveDeclarations,
} = require('../controllers/auditController');

// All audit endpoints are bidder-only
router.use(protect, requireRole('bidder'));

// Run new audit — accepts optional PDF or presetId
router.post(
  '/run',
  upload.single('file'),   // optional GeM bid PDF
  multerErrorHandler,
  runAudit
);

// Audit history
router.get('/', listAudits);

// Single audit detail
router.get('/:id', getAudit);

// Re-verify after fixing a clause
router.post('/:id/reverify', reverify);

// Save auto-drafted GeM declarations
router.post('/:id/declarations', saveDeclarations);

module.exports = router;
