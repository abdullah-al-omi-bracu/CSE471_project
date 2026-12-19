const express = require('express');
const multer = require('multer');
const signatureController = require('../controllers/signatureController');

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
  upload.single('document')(req, res, (err) => {
    if (!err) return next();
    const viewName = req.path.includes('verify') ? 'vault/verify' : 'vault/sign';
    return res.status(400).render(viewName, {
      title: req.path.includes('verify') ? 'Verify Document Hash' : 'Sign Document',
      result: null,
      error: err.message
    });
  });
}

router.get('/', signatureController.index);
router.get('/sign', signatureController.showSign);
router.post('/sign', handleUpload, signatureController.sign);
router.get('/verify', signatureController.showVerify);
router.post('/verify', handleUpload, signatureController.verify);

module.exports = router;
