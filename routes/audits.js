const express = require('express');
const router = express.Router();
const auditController = require('../controllers/auditController');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');

// Public payment gateway callbacks (SSLCommerz / bKash cross-site redirects/IPN have no session cookie;
// auditController.paymentSuccess verifies the transaction server-side against MySQL & the gateway API).
router.get('/payment/success', auditController.paymentSuccess);
router.post('/payment/success', auditController.paymentSuccess);
router.get('/payment/fail', auditController.paymentFail);
router.post('/payment/fail', auditController.paymentFail);
router.get('/payment/cancel', auditController.paymentCancel);
router.post('/payment/cancel', auditController.paymentCancel);

// Everything else requires a logged-in session
router.use(requireLogin);

// Audit Status Tracker (Kanban Board)
router.get('/', auditController.showBoard);
router.post('/:id/move', requireRole('consultant', 'admin'), auditController.move);
router.post('/:id/note', auditController.addNote);

// One-Tap Expert Escalation & Checkout
router.get('/escalate', auditController.showEscalate);
router.get('/escalate/:clauseId', auditController.showEscalate);
router.post('/escalate/:clauseId', auditController.escalate);
router.post('/seed-demo', auditController.seedDemoClause);

router.get('/payment/sandbox/:tranId', auditController.showSandboxCheckout);
router.get('/receipt/:id', auditController.showReceipt);

module.exports = router;
