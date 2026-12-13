const bcrypt = require('bcrypt');
const User = require('../models/User');
const ConsultantProfile = require('../models/ConsultantProfile');
const Deadline = require('../models/Deadline');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// regenerate the session on login/signup to prevent session fixation
function startSession(req, user, consultantStatus = null) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        consultantStatus
      };
      resolve();
    });
  });
}

function validateAccount({ name, email, phone, password, confirm_password }) {
  if (!name || name.trim().length < 2) return 'Please enter your full name';
  if (!email || !EMAIL_RE.test(email)) return 'Please enter a valid email address';
  if (!phone || phone.trim().length < 7) return 'Please enter a valid phone number';
  if (!password || password.length < 8) return 'Password must be at least 8 characters';
  if (password !== confirm_password) return 'Passwords do not match';
  return null;
}

// ---------- user signup ----------
exports.showSignup = (req, res) => res.render('auth/signup', { error: null, form: {} });

exports.signup = async (req, res) => {
  const form = req.body;
  try {
    const error = validateAccount(form);
    if (error) return res.status(400).render('auth/signup', { error, form });

    const email = form.email.trim().toLowerCase();
    if (await User.findByEmail(email)) {
      return res.status(400).render('auth/signup', { error: 'That email is already registered', form });
    }

    const passwordHash = await bcrypt.hash(form.password, 10);
    const id = await User.create({
      name: form.name.trim(), email, phone: form.phone.trim(), passwordHash, role: 'user'
    });
    await startSession(req, { id, name: form.name.trim(), email, role: 'user' });
    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    res.status(500).render('auth/signup', { error: 'Something went wrong. Please try again.', form });
  }
};

// ---------- consultant signup (3-step form, one submit) ----------
exports.showConsultantSignup = (req, res) =>
  res.render('auth/consultant-signup', { error: null, form: {} });

exports.consultantSignup = async (req, res) => {
  const form = req.body;
  try {
    const error = validateAccount(form);
    if (error) return res.status(400).render('auth/consultant-signup', { error, form });
    if (!form.expertise || !form.expertise.trim()) {
      return res.status(400).render('auth/consultant-signup', { error: 'Please enter your areas of legal expertise', form });
    }
    if (!form.license_number || !form.license_number.trim()) {
      return res.status(400).render('auth/consultant-signup', { error: 'Please enter your bar/license number', form });
    }
    if (!req.file) {
      return res.status(400).render('auth/consultant-signup', { error: 'Please upload a supporting document', form });
    }

    const email = form.email.trim().toLowerCase();
    if (await User.findByEmail(email)) {
      return res.status(400).render('auth/consultant-signup', { error: 'That email is already registered', form });
    }

    const passwordHash = await bcrypt.hash(form.password, 10);
    const userId = await User.create({
      name: form.name.trim(), email, phone: form.phone.trim(), passwordHash, role: 'consultant'
    });
    await ConsultantProfile.create({
      userId,
      expertise: form.expertise.trim(),
      licenseNumber: form.license_number.trim(),
      documentUrl: req.file.path
    });
    await startSession(req, { id: userId, name: form.name.trim(), email, role: 'consultant' }, 'pending');
    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    res.status(500).render('auth/consultant-signup', { error: 'Something went wrong. Please try again.', form });
  }
};

// ---------- login / logout ----------
exports.showLogin = (req, res) => res.render('auth/login', { error: null, form: {} });

exports.login = async (req, res) => {
  const form = req.body;
  try {
    const email = (form.email || '').trim().toLowerCase();
    const user = await User.findByEmail(email);
    const ok = user && (await bcrypt.compare(form.password || '', user.password_hash));
    if (!ok) {
      return res.status(401).render('auth/login', { error: 'Incorrect email or password', form: { email } });
    }

    let consultantStatus = null;
    if (user.role === 'consultant') {
      const profile = await ConsultantProfile.findByUserId(user.id);
      consultantStatus = profile ? profile.status : 'pending';
    }
    await startSession(req, user, consultantStatus);
    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    res.status(500).render('auth/login', { error: 'Something went wrong. Please try again.', form: {} });
  }
};

exports.logout = (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
};

// ---------- dashboard (one per role) ----------
exports.dashboard = async (req, res) => {
  const user = req.session.user;
  if (user.role === 'admin') return res.render('dashboards/admin');
  if (user.role === 'consultant') {
    const profile = await ConsultantProfile.findByUserId(user.id);
    return res.render('dashboards/consultant', { profile });
  }
  const deadlineSummary = await Deadline.getSummaryForUser(user.id);
  res.render('dashboards/user', { deadlineSummary });
};
