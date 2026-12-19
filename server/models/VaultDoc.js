/**
 * BidCompAI — Vault Document Schema
 * Uploaded KYC certificates with AI-extracted identity data
 */

const mongoose = require('mongoose');

const DOC_CATEGORIES = ['GST', 'PAN', 'UDYAM', 'ISO', 'TURNOVER', 'OEM', 'STARTUP'];

const vaultDocSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    category: {
      type: String,
      required: [true, 'Document category is required'],
      enum: {
        values: DOC_CATEGORIES,
        message: '{VALUE} is not a valid category. Must be one of: ' + DOC_CATEGORIES.join(', '),
      },
    },

    title: {
      type: String,
      required: [true, 'Document title is required'],
      trim: true,
    },

    // ── File metadata (multer upload) ──
    fileName: {
      type: String,
      required: true,
      trim: true,
    },

    filePath: {
      type: String,
      required: true, // relative path under /uploads
    },

    fileSizeBytes: {
      type: Number,
      required: true,
      max: [10 * 1024 * 1024, 'File exceeds GeM portal 10MB limit'],
    },

    // ── Validity window ──
    issueDate: {
      type: Date,
      default: null,
    },

    validTill: {
      type: Date,
      default: null,
    },

    // ── AI-extracted identity fields (cross-doc PAN/GST matching) ──
    extractedPan: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: 10,
      default: '',
    },

    extractedGstin: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: 15,
      default: '',
    },

    // ── Expiry Gatekeeper status ──
    status: {
      type: String,
      required: true,
      enum: {
        values: ['verified', 'expiring', 'expired'],
        message: '{VALUE} is not a valid status',
      },
      default: 'verified',
    },
  },
  { timestamps: true }
);

// Auto-derive status from validTill before save (Expiry Gatekeeper)
vaultDocSchema.pre('save', function (next) {
  if (this.validTill) {
    const daysLeft = Math.ceil(
      (new Date(this.validTill) - new Date()) / (1000 * 60 * 60 * 24)
    );
    if (daysLeft < 0)        this.status = 'expired';
    else if (daysLeft <= 30) this.status = 'expiring';
    else                     this.status = 'verified';
  } else {
    this.status = 'verified'; // no expiry = always valid (PAN, ITR)
  }
  next();
});

module.exports = mongoose.model('VaultDoc', vaultDocSchema);
