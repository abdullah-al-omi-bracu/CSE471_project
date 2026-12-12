const express = require('express');
const router = express.Router();
const auth = require('../controllers/authController');
const requireLogin = require('../middleware/requireLogin');
const upload = require('../middleware/upload');

router.get('/signup', auth.showSignup);
router.post('/signup', auth.signup);

router.get('/signup/consultant', auth.showConsultantSignup);
router.post('/signup/consultant', (req, res, next) => {
  upload.single('license_document')(req, res, (err) => {
    if (err) {
      return res.status(400).render('auth/consultant-signup', { error: err.message, form: req.body || {} });
    }
    next();
  });
}, auth.consultantSignup);

router.get('/login', auth.showLogin);
router.post('/login', auth.login);
router.post('/logout', auth.logout);

router.get('/dashboard', requireLogin, auth.dashboard);

module.exports = router;
