/**
 * BidCompAI — Auth Controller
 *
 * register    POST /api/auth/register
 * login       POST /api/auth/login
 * demoLogin   POST /api/auth/demo-login
 * logout      POST /api/auth/logout
 * getMe       GET  /api/auth/me  (protected)
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const CompanyProfile = require('../models/CompanyProfile');

/* ── Shared helpers ─────────────────────────────────────────────────── */

/** Sign a 7-day JWT containing the user's _id and role */
function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/** Serialise a User document into a safe public object (no hash) */
function safeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isProfileComplete: user.isProfileComplete,
    createdAt: user.createdAt,
  };
}

/** Cookie options — HTTP-Only, 7 days */
const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production', // HTTPS-only in prod
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
};

/* ── register ───────────────────────────────────────────────────────── */
async function register(req, res) {
  try {
    const { name, email, password, role } = req.body;

    // ── Validation ──────────────────────────────────────────────────
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ ok: false, message: 'Name must be at least 2 characters' });
    }
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ ok: false, message: 'Valid email address is required' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ ok: false, message: 'Password must be at least 6 characters' });
    }
    if (!role || !['bidder', 'buyer'].includes(role)) {
      return res.status(400).json({ ok: false, message: 'Role must be "bidder" or "buyer"' });
    }

    // ── Duplicate email check ────────────────────────────────────────
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ ok: false, message: 'An account with this email already exists' });
    }

    // ── Hash & save ─────────────────────────────────────────────────
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      role,
      isProfileComplete: false,
    });

    // ── Issue token + cookie ─────────────────────────────────────────
    const token = signToken(user);
    res.cookie('bidcomp_token', token, COOKIE_OPTS);

    return res.status(201).json({ ok: true, user: safeUser(user) });
  } catch (err) {
    console.error('[register]', err.message);
    return res.status(500).json({ ok: false, message: 'Registration failed — please try again' });
  }
}

/* ── login ──────────────────────────────────────────────────────────── */
async function login(req, res) {
  try {
    const { email, password, role: expectedRole } = req.body;

    if (!email || !password) {
      return res.status(400).json({ ok: false, message: 'Email and password are required' });
    }

    // Fetch user WITH passwordHash (select: false overridden here intentionally)
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ ok: false, message: 'Invalid credentials' });
    }

    // ── Role portal check ────────────────────────────────────────────
    if (expectedRole && user.role !== expectedRole) {
      return res.status(403).json({
        ok: false,
        message: `This account is registered as a ${user.role}. Please use the ${user.role} login tab.`,
      });
    }

    // ── Password check ───────────────────────────────────────────────
    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      return res.status(401).json({ ok: false, message: 'Invalid credentials' });
    }

    // ── Issue token + cookie ─────────────────────────────────────────
    const token = signToken(user);
    res.cookie('bidcomp_token', token, COOKIE_OPTS);

    return res.status(200).json({ ok: true, user: safeUser(user) });
  } catch (err) {
    console.error('[login]', err.message);
    return res.status(500).json({ ok: false, message: 'Login failed — please try again' });
  }
}

/* ── demoLogin ──────────────────────────────────────────────────────── */
async function demoLogin(req, res) {
  try {
    const { role, firstTime } = req.body;

    if (!role || !['bidder', 'buyer'].includes(role)) {
      return res.status(400).json({ ok: false, message: 'Role must be "bidder" or "buyer"' });
    }

    // Demo account credentials — deterministic per role
    const DEMO = {
      bidder: {
        name: 'Rahul Sharma (Demo)',
        email: 'demo.bidder@bidcompai.in',
        password: 'DemoBidder@2026',
      },
      buyer: {
        name: 'Priya Verma (Demo)',
        email: 'demo.buyer@bidcompai.in',
        password: 'DemoBuyer@2026',
      },
    };

    const cred = DEMO[role];

    // ── Find or create demo user ─────────────────────────────────────
    let user = await User.findOne({ email: cred.email });

    if (!user) {
      const passwordHash = await bcrypt.hash(cred.password, 10);
      user = await User.create({
        name: cred.name,
        email: cred.email,
        passwordHash,
        role,
        isProfileComplete: role === 'buyer', // buyers skip KYC onboarding
      });
    } else {
      // For bidder: toggle isProfileComplete based on firstTime flag
      if (role === 'bidder') {
        user.isProfileComplete = firstTime === true ? false : true;
        await user.save();
      }
    }

    const token = signToken(user);
    res.cookie('bidcomp_token', token, COOKIE_OPTS);

    return res.status(200).json({ ok: true, user: safeUser(user) });
  } catch (err) {
    console.error('[demoLogin]', err.message);
    return res.status(500).json({ ok: false, message: 'Demo login failed — please try again' });
  }
}

/* ── logout ─────────────────────────────────────────────────────────── */
function logout(req, res) {
  res.clearCookie('bidcomp_token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
  return res.status(200).json({ ok: true, message: 'Logged out successfully' });
}

/* ── getMe ──────────────────────────────────────────────────────────── */
async function getMe(req, res) {
  try {
    // req.user is already populated by protect middleware
    const result = { ok: true, user: safeUser(req.user) };

    // If the user is a bidder, also attach their CompanyProfile (if it exists)
    if (req.user.role === 'bidder') {
      const profile = await CompanyProfile.findOne({ userId: req.user._id });
      result.companyProfile = profile || null;
    }

    return res.status(200).json(result);
  } catch (err) {
    console.error('[getMe]', err.message);
    return res.status(500).json({ ok: false, message: 'Could not fetch profile' });
  }
}

module.exports = { register, login, demoLogin, logout, getMe };
