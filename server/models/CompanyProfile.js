/**
 * BidCompAI — Company Profile (KYC) Schema
 * One-to-one with User. Holds segmented-block KYC data.
 */

const mongoose = require('mongoose');

const companyProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true, // one profile per user
    },

    companyName: {
      type: String,
      required: [true, 'Company legal name is required'],
      trim: true,
    },

    authorizedSignatory: {
      type: String,
      required: [true, 'Authorized signatory name is required'],
      trim: true,
    },

    address: {
      type: String,
      trim: true,
      default: '',
    },

    // ── 10-character PAN (segmented input) ──
    pan: {
      type: String,
      uppercase: true,
      trim: true,
      minlength: [10, 'PAN must be exactly 10 characters'],
      maxlength: [10, 'PAN must be exactly 10 characters'],
      match: [/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'PAN format must be AAAA9999A'],
      default: '',
    },

    // Derived live from PAN 4th char (P/C/F/H/T etc.)
    entityType: {
      type: String,
      trim: true,
      default: '',
    },

    // ── 15-character GSTIN (auto-synced with PAN) ──
    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      minlength: [15, 'GSTIN must be exactly 15 characters'],
      maxlength: [15, 'GSTIN must be exactly 15 characters'],
      match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/, 'Invalid GSTIN format'],
      default: '',
    },

    // ── Udyam (UDYAM-XX-00-0000000) ──
    udyam: {
      type: String,
      uppercase: true,
      trim: true,
      match: [/^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/, 'Udyam format must be UDYAM-XX-00-0000000'],
      default: '',
    },

    // ── 11-character IFSC (5th char must be 0) ──
    ifsc: {
      type: String,
      uppercase: true,
      trim: true,
      minlength: [11, 'IFSC must be exactly 11 characters'],
      maxlength: [11, 'IFSC must be exactly 11 characters'],
      match: [/^[A-Z]{4}0[A-Z0-9]{6}$/, 'IFSC format must be AAAA0BBBBBB (5th char = 0)'],
      default: '',
    },

    // ── Verification flags (set server-side after regex pass) ──
    panVerified:   { type: Boolean, default: false },
    gstinVerified: { type: Boolean, default: false },
    ifscVerified:  { type: Boolean, default: false },

    // ── 3-Year Financial Turnover (in Lakhs) ──
    turnoverFY1: { type: Number, min: 0, default: 0 }, // FY 2023-24
    turnoverFY2: { type: Number, min: 0, default: 0 }, // FY 2024-25
    turnoverFY3: { type: Number, min: 0, default: 0 }, // FY 2025-26

    // Computed average, kept in sync by server
    avgTurnover: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true }
);

// Auto-compute avgTurnover before save
companyProfileSchema.pre('save', function (next) {
  const vals = [this.turnoverFY1, this.turnoverFY2, this.turnoverFY3].filter(
    (v) => typeof v === 'number' && v > 0
  );
  this.avgTurnover = vals.length
    ? +(vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2)
    : 0;
  next();
});

// Auto-derive entityType from PAN 4th character
companyProfileSchema.pre('save', function (next) {
  const ENTITY_MAP = {
    P: 'Individual / Proprietor',
    C: 'Company (Pvt. Ltd. / Ltd.)',
    F: 'Partnership Firm / LLP',
    H: 'Hindu Undivided Family (HUF)',
    A: 'AOP / BOI',
    T: 'Trust / Institution',
    B: 'Body of Individuals',
    G: 'Government Entity',
    J: 'Artificial Juridical Person',
    L: 'Local Authority',
  };
  if (this.pan && this.pan.length === 10) {
    this.entityType = ENTITY_MAP[this.pan[3]] || '';
  }
  next();
});

module.exports = mongoose.model('CompanyProfile', companyProfileSchema);
