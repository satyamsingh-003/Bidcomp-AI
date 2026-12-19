/**
 * BidCompAI — User Schema
 * Bidders (vendors) and Buyers (evaluators)
 */

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },

    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false, // never returned in queries by default
    },

    role: {
      type: String,
      required: true,
      enum: {
        values: ['bidder', 'buyer'],
        message: '{VALUE} is not a valid role. Must be "bidder" or "buyer"',
      },
      default: 'bidder',
    },

    isProfileComplete: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
