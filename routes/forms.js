const express = require('express');
const formController = require('../controllers/formController');

const router = express.Router();

router.get('/', formController.index);
router.post('/', formController.createDraft);
router.get('/:id', formController.show);
router.post('/:id', formController.update);
router.post('/:id/sign', formController.sign);

module.exports = router;
