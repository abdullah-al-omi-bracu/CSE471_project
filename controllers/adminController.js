const ConsultantProfile = require('../models/ConsultantProfile');

const ALLOWED_STATUSES = ['pending', 'approved', 'rejected'];

exports.index = async (req, res) => {
  try {
    if (!req.session.user || req.session.user.role !== 'admin') {
      return res.status(403).redirect('/dashboard');
    }
    const profiles = await ConsultantProfile.findAllWithUsers();
    res.render('admin/index', { title: 'Admin Approval Panel', profiles, error: null });
  } catch (err) {
    console.error('Admin panel error:', err);
    res.status(500).render('admin/index', { title: 'Admin Approval Panel', profiles: [], error: 'Could not load consultant approval requests.' });
  }
};

exports.updateDecision = async (req, res) => {
  try {
    if (!req.session.user || req.session.user.role !== 'admin') {
      return res.status(403).redirect('/dashboard');
    }
    const status = req.body.status;
    if (!ALLOWED_STATUSES.includes(status)) return res.status(400).redirect('/admin');
    await ConsultantProfile.updateStatus(Number(req.params.id), status);
    res.redirect('/admin');
  } catch (err) {
    console.error('Admin decision error:', err);
    res.status(500).redirect('/admin');
  }
};
