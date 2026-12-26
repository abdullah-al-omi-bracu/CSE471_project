require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');
const requireLogin = require('./middleware/requireLogin');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 60 * 60 * 1000 }
}));

// make the logged-in user available in every view
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  next();
});

// ============= ROUTE MOUNTS =============
// (each feature adds ONE line here, never more, mone rakhoooo)
app.use('/', require('./routes/auth'));
app.use('/entity', require('./routes/entity'));
app.use('/deadlines', requireLogin, require('./routes/deadlines'));
app.use('/contracts', requireLogin, require('./routes/contracts'));
app.use('/forms', requireLogin, require('./routes/forms'));
app.use('/filings', requireLogin, require('./routes/filings'));
app.use('/vault', requireLogin, require('./routes/vault'));
app.use('/audits', require('./routes/audits'));
app.use('/admin', requireLogin, require('./routes/admin'));

require('./services/alertScheduler').start();

app.get('/', (req, res) => res.render('home'));

app.listen(PORT, () => {
  console.log(`LexGuard running on http://localhost:${PORT}`);
});
