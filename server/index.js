/**
 * BidCompAI — Backend Entry Point  (Parts 1-4)
 *
 * Fix: DNS forced to 8.8.8.8 / 1.1.1.1 BEFORE dotenv so mongodb+srv://
 * SRV lookups work on mobile hotspot networks where carrier DNS blocks them.
 *
 * IMPORTANT: API routes are mounted BEFORE express.static so POST/PUT/PATCH
 * requests to /api/* are handled by Express controllers and never fall through
 * to the static-file middleware (which would return 405 or a 404 HTML page).
 */

// ── Force public DNS for MongoDB SRV resolution ──────────────────────
// Must be the very first thing — before dotenv, before mongoose.connect.
// Prevents mobile-carrier DNS failures on mongodb+srv:// connections.
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

require('dotenv').config();

const path = require('path');
const fs   = require('fs');
const express      = require('express');
const cors         = require('cors');
const cookieParser = require('cookie-parser');

const connectDB = require('./config/db');

// ── Eagerly register all Mongoose schemas ────────────────────────────
require('./models/User');
require('./models/CompanyProfile');
require('./models/VaultDoc');
require('./models/AuditReport');
require('./models/BuyerEvaluation');

// ── Route modules ────────────────────────────────────────────────────
const authRoutes       = require('./routes/authRoutes');
const bidderRoutes     = require('./routes/bidderRoutes');
const auditRoutes      = require('./routes/auditRoutes');
const buyerRoutes      = require('./routes/buyerRoutes');
const demoAuditRoutes  = require('./routes/demoAuditRoutes');  // no-auth demo

const app = express();

/* ── Core middleware ────────────────────────────────────────────────── */
app.use(express.json({ limit: '12mb' }));
app.use(cookieParser());
app.use(cors({ origin: true, credentials: true }));

/* ── Uploaded-file serving ──────────────────────────────────────────── */
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

/* ════════════════════════════════════════════════════════════════════
   API ROUTES — mounted BEFORE express.static so POST/PUT/PATCH/DELETE
   requests to /api/* never reach the static-file handler.
   ════════════════════════════════════════════════════════════════════ */

app.get('/api/health', (req, res) => {
  res.status(200).json({
    ok: true,
    message: 'BidCompAI Backend Running',
    uptime: `${Math.round(process.uptime())}s`,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth',              authRoutes);
app.use('/api/bidder',            bidderRoutes);
app.use('/api/audits',            demoAuditRoutes);  // public demo-run first (no auth)
app.use('/api/audits',            auditRoutes);       // authenticated audit routes
app.use('/api/buyer/evaluations', buyerRoutes);

// API 404 — any /api/* path not matched above
app.use('/api', (req, res) => {
  res.status(404).json({ ok: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
});

/* ════════════════════════════════════════════════════════════════════
   STATIC FRONTEND — served AFTER all /api/* routes
   Opening http://localhost:5000 serves the project root (index.html).
   ════════════════════════════════════════════════════════════════════ */
const frontendDir = path.join(__dirname, '..');
app.use(express.static(frontendDir));

// Any non-/api path that doesn't match a static file → serve index.html
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

/* ── Global error handler ───────────────────────────────────────────── */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('❌ Unhandled error:', err.message);
  res.status(err.status || 500).json({ ok: false, message: err.message || 'Internal Server Error' });
});

/* ── Start ──────────────────────────────────────────────────────────── */
const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  app.listen(PORT, '0.0.0.0', () => {
    console.log('╔══════════════════════════════════════════════════╗');
    console.log('║      BidCompAI Full-Stack App (Parts 1–4)          ║');
    console.log('╠══════════════════════════════════════════════════╣');
    console.log(`║  Open in browser : http://localhost:${PORT}`);
    console.log(`║  Health check    : http://localhost:${PORT}/api/health`);
    console.log('╚══════════════════════════════════════════════════╝');
  });
}

start();

module.exports = app;
