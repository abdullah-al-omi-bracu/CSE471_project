const cron = require('node-cron');
const Deadline = require('../models/Deadline');
const Alert = require('../models/Alert');
const { notify } = require('./notificationService');

const ALERT_DAYS = [30, 15, 3];

function resolveChannels(row) {
  const channels = [];
  if (row.alert_email) channels.push('email');
  if (row.alert_sms) channels.push('sms');
  return channels;
}

/**
 * Checks Pending deadlines due in exactly 30, 15, or 3 days and sends
 * multi-channel alerts if not already recorded in the `alerts` table.
 */
exports.runAlertCycle = async () => {
  let sentCount = 0;

  for (const days of ALERT_DAYS) {
    const dueList = await Deadline.dueIn(days);
    for (const d of dueList) {
      const channels = resolveChannels(d);
      if (!channels.length) continue;

      const pendingChannels = [];
      for (const ch of channels) {
        if (!(await Alert.alreadySent(d.id, days, ch))) {
          pendingChannels.push(ch);
        }
      }
      if (!pendingChannels.length) continue;

      const user = {
        id: d.user_id,
        name: d.user_name,
        email: d.user_email,
        phone: d.user_phone
      };
      const results = await notify(user, {
        subject: `Compliance deadline in ${days} days: ${d.title}`,
        message: `${d.title} (${d.type || 'Regulatory'}) is due on ${d.due_date}. Mark it Completed in LexGuard once filed to stop reminders.`,
        channels: pendingChannels
      });

      for (const ch of pendingChannels) {
        if (results[ch] && results[ch].ok) {
          await Alert.markSent(d.id, days, ch);
          sentCount += 1;
        }
      }
    }
  }

  return sentCount;
};

let started = false;
exports.start = () => {
  if (started) return;
  started = true;
  // Daily at 08:00 AM server time
  cron.schedule('0 8 * * *', () => {
    exports.runAlertCycle().catch((err) => {
      console.error('[AlertScheduler] Cycle error:', err);
    });
  });
};
