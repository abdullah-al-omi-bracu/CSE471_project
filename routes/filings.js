const express = require('express');
const multer = require('multer');
const filingController = require('../controllers/filingController');

const router = express.Router();

const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowedTypes.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only PDF, JPG, or PNG receipts up to 5 MB are allowed.'));
  }
});

router.get('/', filingController.index);
router.post('/', filingController.create);
router.post('/:id/status', upload.single('receiptFile'), filingController.updateStatus);

module.exports = router;
