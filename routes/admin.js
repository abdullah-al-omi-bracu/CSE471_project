const express = require('express');
const adminController = require('../controllers/adminController');
const router = express.Router();

router.get('/', adminController.index);
router.post('/consultants/:id', adminController.updateDecision);

module.exports = router;
