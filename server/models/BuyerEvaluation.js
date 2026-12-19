/**
 * BidCompAI — Buyer Evaluation Schema
 * Multi-bidder comparison matrix for a single GeM tender
 */

const mongoose = require('mongoose');

// ── Sub-schema: one bidder column in the comparison matrix ──
const bidderRowSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Bidder name is required'],
      trim: true,
    },

    score: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },

    status: {
      type: String,
      required: true,
      enum: ['Qualified', 'Disqualified'],
      default: 'Disqualified',
    },

    reason: {
      type: String, // e.g. 'PAN Mismatch / Expired ISO'
      default: '',
    },

    // ── Per-requirement checks (matrix rows) ──
    panCheck: {
      type: String,
      enum: ['pass', 'fail', 'warn'],
      default: 'fail',
    },

    gstCheck: {
      type: String,
      enum: ['pass', 'fail', 'warn'],
      default: 'fail',
    },

    udyamCheck: {
      type: String,
      enum: ['pass', 'fail', 'warn', 'na'],
      default: 'na',
    },

    turnoverLakhs: {
      type: Number,
      min: 0,
      default: 0,
    },

    isoStatus: {
      type: String,
      enum: ['pass', 'fail', 'warn', 'na'],
      default: 'fail',
    },

    techStatus: {
      type: String,
      enum: ['pass', 'fail', 'warn'],
      default: 'fail',
    },

    emdStatus: {
      type: String,
      enum: ['pass', 'fail', 'exempt'],
      default: 'exempt', // MSME exemption is the common case
    },
  },
  { _id: false }
);

const buyerEvaluationSchema = new mongoose.Schema(
  {
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    bidId: {
      type: String,
      required: [true, 'GeM Bid ID is required'],
      trim: true,
      uppercase: true,
    },

    category: {
      type: String, // e.g. 'IT Hardware & Networking'
      trim: true,
      default: '',
    },

    // ── 2–4 bidder columns in the matrix ──
    bidders: {
      type: [bidderRowSchema],
      validate: {
        validator: (arr) => arr.length >= 2 && arr.length <= 4,
        message: 'Evaluation must include 2 to 4 bidders',
      },
      default: [],
    },
  },
  { timestamps: true }
);

// Compound index: one evaluation per buyer per bid
buyerEvaluationSchema.index({ buyerId: 1, bidId: 1 }, { unique: true });

module.exports = mongoose.model('BuyerEvaluation', buyerEvaluationSchema);
