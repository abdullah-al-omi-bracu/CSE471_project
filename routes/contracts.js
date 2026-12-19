const express = require('express');
const multer = require('multer');
const requireLogin = require('../middleware/requireLogin');
const clauseController = require('../controllers/clauseController');
const certificationController = require('../controllers/certificationController');
const Contract = require('../models/Contract');

const router = express.Router();

// ---- Upload handling ----
// Two upload fields exist:
//   - 'contract'     → clause extraction (omi)   : 10 MB, any type
//   - 'contractFile' → certification (main)      : 5 MB, PDF/JPG/PNG
const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];

const clauseUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 }
});

const certUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (allowedTypes.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only PDF, JPG, or PNG files up to 5 MB are allowed.'));
  }
});

// Wrap the clause upload so MulterError is handled by the controller
function handleClauseUpload(req, res, next) {
  clauseUpload.single('contract')(req, res, (error) => {
    if (!error) return next();
    if (!(error instanceof multer.MulterError)) return next(error);
    return clauseController.handleUploadError(req, res, error).catch(next);
  });
}

// Wrap the certification upload so errors render the contracts index
function handleCertUpload(req, res, next) {
  certUpload.single('contractFile')(req, res, async (err) => {
    if (!err) return next();
    const contracts = await Contract.findAllWithUsers().catch(() => []);
    return res.status(400).render('contracts/index', {
      title: 'Contracts & Certification',
      contracts,
      error: err.message
    });
  });
}

// ---- Auth ----
// omi used router.use(requireLogin) globally; main applied it per-route.
// The only public routes on main are /verify (GET+POST).
// We keep those public and protect everything else.
router.get('/verify', certificationController.showVerifyCode);
router.post('/verify', certificationController.verifyCode);

router.use(requireLogin);

// ---- Certification routes (main) ----
router.get('/', certificationController.index);
router.post('/', handleCertUpload, certificationController.create);
router.post('/:id/certify', certificationController.certify);

// ---- Clause routes (omi) ----
router.get('/clauses', clauseController.index);
router.post('/upload', handleClauseUpload, clauseController.upload);
router.get('/clauses/:id', clauseController.showContract);

module.exports = router;