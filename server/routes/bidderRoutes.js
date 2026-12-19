/**
 * BidCompAI — Bidder Routes
 *
 * All routes require: protect + requireRole('bidder')
 *
 * GET  /api/bidder/profile
 * PUT  /api/bidder/profile
 * GET  /api/bidder/vault
 * POST /api/bidder/vault/upload
 * PATCH/api/bidder/vault/:id/expiry
 */

const express = require('express');
const router  = express.Router();

const { protect, requireRole } = require('../middleware/auth');
const { upload, multerErrorHandler } = require('../middleware/upload');
const {
  getProfile,
  upsertProfile,
  getVault,
  uploadVaultDoc,
  updateExpiry,
} = require('../controllers/bidderController');

// Apply auth guards to every route in this file
router.use(protect, requireRole('bidder'));

// Company KYC profile
router.get('/profile', getProfile);
router.put('/profile', upsertProfile);

// Document Vault — list
router.get('/vault', getVault);

// Document Vault — upload PDF (multer single-file, then multer error handler)
router.post(
  '/vault/upload',
  upload.single('file'),
  multerErrorHandler,
  uploadVaultDoc
);

// Document Vault — update expiry date
router.patch('/vault/:id/expiry', updateExpiry);

module.exports = router;
