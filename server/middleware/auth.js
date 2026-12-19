/**
 * BidCompAI — Auth Middleware
 *
 * protect        — verifies JWT from cookie or Authorization header,
 *                  attaches req.user (without passwordHash)
 * requireRole()  — restricts a route to a specific role
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');

/* ── Helper: extract raw token string from request ─────────────────── */
function extractToken(req) {
  // 1. HTTP-Only cookie (primary)
  if (req.cookies && req.cookies.bidcomp_token) {
    return req.cookies.bidcomp_token;
  }

  // 2. Authorization: Bearer <token> (fallback for API clients / testing)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }

  return null;
}

/* ── protect middleware ─────────────────────────────────────────────── */
async function protect(req, res, next) {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({ ok: false, message: 'Not authorized — no token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Load fresh user from DB, explicitly exclude passwordHash
    const user = await User.findById(decoded.id).select('-passwordHash');

    if (!user) {
      return res.status(401).json({ ok: false, message: 'Not authorized — user no longer exists' });
    }

    req.user = user;
    next();
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      ok: false,
      message: isExpired ? 'Not authorized — token expired' : 'Not authorized — invalid token',
    });
  }
}

/* ── requireRole middleware factory ─────────────────────────────────── */
function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      // protect should always run before requireRole
      return res.status(401).json({ ok: false, message: 'Not authorized' });
    }

    if (req.user.role !== role) {
      return res.status(403).json({
        ok: false,
        message: `Access denied for this role — ${role} only`,
      });
    }

    next();
  };
}

module.exports = { protect, requireRole };
