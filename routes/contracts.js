const express = require('express');
const multer = require('multer');
const requireLogin = require('../middleware/requireLogin');
const certificationController = require('../controllers/certificationController');
const Contract = require('../models/Contract');

const router = express.Router();

const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowedTypes.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only PDF, JPG, or PNG files up to 5 MB are allowed.'));
  }
});

function handleUpload(req, res, next) {
  upload.single('contractFile')(req, res, async (err) => {
    if (!err) return next();
    const contracts = await Contract.findAllWithUsers().catch(() => []);
    return res.status(400).render('contracts/index', {
      title: 'Contracts & Certification',
      contracts,
      error: err.message
    });
  });
}

router.get('/verify', certificationController.showVerifyCode);
router.post('/verify', certificationController.verifyCode);
router.get('/', requireLogin, certificationController.index);
router.post('/', requireLogin, handleUpload, certificationController.create);
router.post('/:id/certify', requireLogin, certificationController.certify);

module.exports = router;
