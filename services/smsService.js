const axios = require('axios');

/**
 * Send an SMS via configured SMS Gateway API (or simulate cleanly in local dev
 * when SMS_API_KEY / SMS_API_URL are not yet configured).
 */
exports.sendSms = async (phone, message) => {
  if (!phone || !String(phone).trim()) {
    throw new Error('Recipient phone number is required for SMS');
  }

  const apiKey = process.env.SMS_API_KEY;
  const senderId = process.env.SMS_SENDER_ID || 'LexGuard';
  const apiUrl = process.env.SMS_API_URL;

  if (apiKey && apiUrl) {
    const response = await axios.post(
      apiUrl,
      {
        api_key: apiKey,
        senderid: senderId,
        number: String(phone).trim(),
        message
      },
      { timeout: 10000 }
    );
    return { ok: true, mode: 'live', status: response.status };
  }

  // Local development / sandbox fallback when no live SMS gateway key is configured
  console.log(`[SMS:SIMULATED] To=${phone} | Sender=${senderId} | Message=${message}`);
  return { ok: true, mode: 'simulated', to: phone };
};
