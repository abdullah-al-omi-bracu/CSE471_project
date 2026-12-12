const axios = require('axios');
const smsService = require('./smsService');

async function sendEmail(to, subject, message) {
  if (!to || !String(to).trim()) {
    throw new Error('Recipient email is required');
  }

  const webhookUrl = process.env.EMAIL_WEBHOOK_URL;
  const apiKey = process.env.EMAIL_API_KEY;

  if (webhookUrl && apiKey) {
    await axios.post(
      webhookUrl,
      { to, subject, text: message },
      { headers: { Authorization: `Bearer ${apiKey}` }, timeout: 10000 }
    );
    return { ok: true, mode: 'live', to };
  }

  console.log(`[EMAIL:SIMULATED] To=${to} | Subject="${subject}" | Body=${message}`);
  return { ok: true, mode: 'simulated', to };
}

/**
 * Unified multi-channel notification wrapper used by Compliance Alerts,
 * Filing Dispatch, and Audit Status Tracker.
 */
exports.notify = async (user, { subject, message, channels = ['email', 'sms'] }) => {
  const results = {};

  for (const channel of channels) {
    if (channel === 'sms' && user.phone) {
      try {
        results.sms = await smsService.sendSms(user.phone, `${subject}: ${message}`);
      } catch (err) {
        console.error('[Notification] SMS delivery failed:', err.message);
        results.sms = { ok: false, error: err.message };
      }
    }

    if (channel === 'email' && user.email) {
      try {
        results.email = await sendEmail(user.email, subject, message);
      } catch (err) {
        console.error('[Notification] Email delivery failed:', err.message);
        results.email = { ok: false, error: err.message };
      }
    }
  }

  return results;
};
