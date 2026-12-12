const express = require('express');
const router = express.Router();
const deadlineController = require('../controllers/deadlineController');
const alertSettingsController = require('../controllers/alertSettingsController');

// Regulatory Deadline Tracker (S1-5)
router.get('/', deadlineController.index);
router.post('/', deadlineController.create);
router.post('/seed', deadlineController.seedPreset);
router.post('/:id/update', deadlineController.update);
router.post('/:id/toggle', deadlineController.toggleStatus);
router.post('/:id/delete', deadlineController.remove);

// Proactive Compliance Alerts (S2-5)
router.get('/alerts', alertSettingsController.showSettings);
router.post('/alerts', alertSettingsController.updateSettings);
router.post('/alerts/run', alertSettingsController.triggerNow);
router.post('/alerts/test', alertSettingsController.sendTestAlert);

module.exports = router;
