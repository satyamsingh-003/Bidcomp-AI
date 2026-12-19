/**
 * BidCompAI — Auth Routes
 *
 * POST /api/auth/register
 * POST /api/auth/login
 * POST /api/auth/demo-login
 * POST /api/auth/logout
 * GET  /api/auth/me        ← protected (JWT required)
 */

const express = require('express');
const router = express.Router();

const {
  register,
  login,
  demoLogin,
  logout,
  getMe,
} = require('../controllers/authController');

const { protect } = require('../middleware/auth');

// Public routes
router.post('/register',   register);
router.post('/login',      login);
router.post('/demo-login', demoLogin);
router.post('/logout',     logout);

// Protected route — JWT required
router.get('/me', protect, getMe);

module.exports = router;
