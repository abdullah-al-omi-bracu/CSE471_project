const User = require('../models/User');
const Alert = require('../models/Alert');
const Deadline = require('../models/Deadline');
const { runAlertCycle } = require('../services/alertScheduler');
const { notify } = require('../services/notificationService');

exports.showSettings = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const [user, alertLogs, upcoming] = await Promise.all([
      User.findById(userId),
      Alert.findRecentByUser(userId),
      Deadline.findPendingWithinDays(30)
    ]);

    const userUpcoming = upcoming.filter((d) => d.user_id === userId);

    res.render('deadlines/alert-settings', {
      prefs: {
        alert_sms: Boolean(user && user.alert_sms),
        alert_email: Boolean(user && user.alert_email),
        phone: (user && user.phone) || '',
        email: (user && user.email) || ''
      },
      alertLogs,
      upcomingDeadlines: userUpcoming,
      flash: req.query.msg || null,
      error: req.query.err || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Unable to load alert settings.');
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const alertSms = req.body.alert_sms === 'on' || req.body.alert_sms === '1';
    const alertEmail = req.body.alert_email === 'on' || req.body.alert_email === '1';

    await User.updateAlertPreferences(userId, { alertSms, alertEmail });
    res.redirect('/deadlines/alerts?msg=Notification+channel+preferences+saved');
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines/alerts?err=Failed+to+save+preferences');
  }
};

exports.triggerNow = async (req, res) => {
  try {
    const sent = await runAlertCycle();
    res.redirect(`/deadlines/alerts?msg=Alert+scan+finished.+${sent}+new+alert(s)+dispatched+for+30/15/3-day+deadlines.`);
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines/alerts?err=Alert+scan+failed');
  }
};

exports.sendTestAlert = async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    if (!user) return res.redirect('/deadlines/alerts?err=User+not+found');

    const channels = [];
    if (user.alert_email) channels.push('email');
    if (user.alert_sms) channels.push('sms');

    if (!channels.length) {
      return res.redirect('/deadlines/alerts?err=Enable+at+least+one+channel+(SMS+or+Email)+first');
    }

    const results = await notify(user, {
      subject: 'LexGuard Test Compliance Alert',
      message: `Hello ${user.name}, your Proactive Compliance Alerts are active on: ${channels.join(', ')}.`,
      channels
    });

    const failures = [];
    const summary = [];
    for (const ch of channels) {
      const r = results[ch];
      if (!r || !r.ok) {
        failures.push(`${ch}: ${(r && r.error) || 'delivery failed'}`);
      } else {
        summary.push(`${ch} (${r.mode})`);
      }
    }

    if (failures.length && !summary.length) {
      return res.redirect(`/deadlines/alerts?err=${encodeURIComponent('Test alert failed — ' + failures.join('; '))}`);
    }
    const extraErr = failures.length ? ` | Failed: ${failures.join('; ')}` : '';
    res.redirect(`/deadlines/alerts?msg=${encodeURIComponent(`Test alert sent: ${summary.join(', ')}${extraErr}`)}`);
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines/alerts?err=Failed+to+send+test+alert');
  }
};
