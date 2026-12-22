const axios = require('axios');

function detectProvider(apiUrl, explicitProvider) {
  if (explicitProvider) return explicitProvider.trim().toLowerCase();
  const lower = (apiUrl || '').toLowerCase();
  if (lower.includes('bulksmsbd')) return 'bulksmsbd';
  if (lower.includes('greenweb')) return 'greenweb';
  return 'generic';
}

/**
 * Send an SMS via configured SMS Gateway API (BulkSMSBD, GreenWeb, or generic REST).
 * Falls back cleanly to simulated console logging in local dev when SMS_API_URL / SMS_API_KEY are unset.
 */
exports.sendSms = async (phone, message) => {
  if (!phone || !String(phone).trim()) {
    throw new Error('Recipient phone number is required for SMS');
  }

  const apiKey = (process.env.SMS_API_KEY || '').trim();
  const senderId = (process.env.SMS_SENDER_ID || 'LexGuard').trim();
  const apiUrl = (process.env.SMS_API_URL || '').trim();
  const number = String(phone).trim();

  if (apiKey && !apiUrl) {
    console.warn('[SMS:WARN] SMS_API_KEY is set without SMS_API_URL in .env; running in simulated mode.');
  }

  if (apiKey && apiUrl) {
    const provider = detectProvider(apiUrl, process.env.SMS_PROVIDER);

    if (provider === 'bulksmsbd') {
      const params = new URLSearchParams({
        api_key: apiKey,
        type: 'text',
        number,
        senderid: senderId,
        message
      });
      const { data, status } = await axios.post(apiUrl, params.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000
      });
      if (data && typeof data.response_code === 'number' && data.response_code !== 202) {
        throw new Error(data.error_message || `BulkSMSBD error code ${data.response_code}`);
      }
      return { ok: true, mode: 'live', provider: 'bulksmsbd', status, data };
    }

    if (provider === 'greenweb') {
      const params = new URLSearchParams({
        token: apiKey,
        to: number,
        message
      });
      const { data, status } = await axios.post(apiUrl, params.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000
      });
      if (typeof data === 'string' && data.toLowerCase().includes('error')) {
        throw new Error(data);
      }
      return { ok: true, mode: 'live', provider: 'greenweb', status, data };
    }

    const { data, status } = await axios.post(
      apiUrl,
      { api_key: apiKey, senderid: senderId, number, message },
      { timeout: 10000 }
    );
    if (data && (data.error || data.status === 'error')) {
      throw new Error(data.error || data.message || 'SMS gateway returned an error');
    }
    return { ok: true, mode: 'live', provider: 'generic', status };
  }

  // Local development / sandbox fallback when no live SMS gateway key is configured
  console.log(`[SMS:SIMULATED] To=${number} | Sender=${senderId} | Message=${message}`);
  return { ok: true, mode: 'simulated', to: number };
};
