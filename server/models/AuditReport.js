/**
 * BidCompAI — Audit Report Schema
 * Clause-by-clause compliance result with version history
 */

const mongoose = require('mongoose');

// ── Sub-schema: individual clause result ──
const clauseSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true, // e.g. '4.2'
      trim: true,
    },
    title: {
      type: String,
      required: true, // e.g. 'OEM Authorization Form (MAF)'
      trim: true,
    },
    requirement: {
      type: String,
      default: '', // what the tender demands
    },
    evidence: {
      type: String,
      default: '', // what the bidder provided
    },
    status: {
      type: String,
      enum: ['pass', 'warn', 'fail'],
      default: 'pass',
    },
    pageRef: {
      type: Number, // GeM bid PDF page for viewer jump
      default: 1,
    },
    fixAction: {
      type: String, // remediation hint or '' if pass
      default: '',
    },
  },
  { _id: false }
);

// ── Sub-schema: version history entry (v1 → v2 comparison) ──
const versionSchema = new mongoose.Schema(
  {
    version: {
      type: Number,
      required: true,
      min: 1,
    },
    score: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    summary: {
      type: String, // e.g. 'Fixed OEM MAF — +15 pts'
      default: '',
    },
  },
  { _id: false }
);

const auditReportSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // ── GeM Bid reference ──
    bidId: {
      type: String,
      required: [true, 'GeM Bid ID is required'],
      trim: true,
      uppercase: true,
    },

    bidTitle: {
      type: String,
      required: [true, 'Bid title is required'],
      trim: true,
    },

    department: {
      type: String,
      trim: true,
      default: '',
    },

    bidEndDate: {
      type: Date,
      default: null,
    },

    // ── Tender eligibility rules (extracted by AI) ──
    minTurnoverLakhs: {
      type: Number,
      min: 0,
      default: 0,
    },

    pastExperienceYears: {
      type: Number,
      min: 0,
      default: 0,
    },

    mseExemptionApplicable: {
      type: Boolean,
      default: false,
    },

    // ── Compliance result ──
    score: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 0,
    },

    status: {
      type: String,
      required: true,
      enum: {
        values: ['Ready', 'Needs Action', 'High Risk'],
        message: '{VALUE} is not a valid status',
      },
      default: 'Needs Action',
    },

    // ── Clause-by-clause results ──
    clauses: {
      type: [clauseSchema],
      default: [],
    },

    // ── Version history (Re-Verify After Fix) ──
    versions: {
      type: [versionSchema],
      default: [],
    },

    // ── Auto-drafted GeM declarations ──
    declarations: {
      mii: {
        type: String, // Make in India Class-I text
        default: '',
      },
      nonBlacklisting: {
        type: String, // Non-Blacklisting Undertaking text
        default: '',
      },
      emd: {
        type: String, // MSE EMD Exemption Declaration text
        default: '',
      },
    },
  },
  { timestamps: true }
);

// Compound index: one user's audits per bid, sorted newest first
auditReportSchema.index({ userId: 1, bidId: 1, createdAt: -1 });

// Auto-set status from score before save
auditReportSchema.pre('save', function (next) {
  if (this.score >= 85)       this.status = 'Ready';
  else if (this.score >= 65)  this.status = 'Needs Action';
  else                        this.status = 'High Risk';
  next();
});

module.exports = mongoose.model('AuditReport', auditReportSchema);
