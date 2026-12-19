/**
 * BidCompAI — Demo Audit Route (no-auth)
 *
 * POST /api/audits/demo-run
 *
 * Public endpoint — no JWT required.
 * Accepts an optional PDF via multer field 'file', runs the AI scorecard.
 */

'use strict';

const express = require('express');
const router  = express.Router();

const { upload, multerErrorHandler } = require('../middleware/upload');
const { runDemoAudit }               = require('../controllers/demoAuditController');

// No protect/requireRole — intentionally public for demo use
router.post(
  '/demo-run',
  upload.single('file'),    // field name 'file' — matches the frontend FormData.append('file', ...)
  multerErrorHandler,
  runDemoAudit
);

module.exports = router;
