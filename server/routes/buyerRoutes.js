/**
 * BidCompAI — Buyer Routes
 *
 * All routes require: protect + requireRole('buyer')
 *
 * GET  /api/buyer/evaluations
 * POST /api/buyer/evaluations
 */

const express = require('express');
const router  = express.Router();

const { protect, requireRole } = require('../middleware/auth');
const { listEvaluations, createEvaluation } = require('../controllers/buyerController');

router.use(protect, requireRole('buyer'));

router.get('/',  listEvaluations);
router.post('/', createEvaluation);

module.exports = router;
