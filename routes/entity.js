const express = require('express');
const router = express.Router();
const entityController = require('../controllers/entityController');
const requireLogin = require('../middleware/requireLogin');

router.use(requireLogin);

router.get('/', entityController.showQuiz);
router.post('/recommend', entityController.showRecommendation);
router.post('/save', entityController.saveChoice);

module.exports = router;
