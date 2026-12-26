const express = require('express');
const multer = require('multer');
const clauseController = require('../controllers/clauseController');
const requireLogin = require('../middleware/requireLogin');
const aiRateLimit = require('../middleware/aiRateLimit');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 }
});

router.use(requireLogin);

router.get('/', clauseController.index);
router.post('/:id/rescan', aiRateLimit, clauseController.rescan);
router.post('/clauses/:id/translate', aiRateLimit, clauseController.translate);
router.get('/:id', clauseController.showContract);
router.post('/upload', aiRateLimit, (req, res, next) => {
  upload.single('contract')(req, res, (error) => {
    if (!error) return next();
    if (!(error instanceof multer.MulterError)) return next(error);
    return clauseController.handleUploadError(req, res, error).catch(next);
  });
}, clauseController.upload);

module.exports = router;
