const ConsultantProfile = require('../models/ConsultantProfile');

// usage: requireRole('admin')   requireRole('consultant')   requireRole('user', 'admin')
module.exports = (...roles) => async (req, res, next) => {
  const user = req.session.user;
  if (!user) return res.redirect('/login');
  if (!roles.includes(user.role)) return res.status(403).send('Not allowed');

  // consultants must be approved by an admin before they can work.
  // Check the database each time so an approval takes effect without a new login.
  if (user.role === 'consultant') {
    const profile = await ConsultantProfile.findByUserId(user.id);
    if (!profile || profile.status !== 'approved') {
      return res.status(403).send('Your consultant account is waiting for admin approval');
    }
  }
  next();
};
