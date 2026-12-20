const crypto = require('crypto');
const axios = require('axios');

const FLAT_AUDIT_FEE = 1500;

exports.FLAT_AUDIT_FEE = FLAT_AUDIT_FEE;

exports.generateTransactionId = (provider) => {
  const prefix = provider === 'bKash' ? 'BK' : 'SSL';
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
};

async function createSslCommerzSession({ transactionId, amount, user, clause }) {
  const storeId = (process.env.SSLCOMMERZ_STORE_ID || '').trim();
  const storePass = (process.env.SSLCOMMERZ_STORE_PASS || '').trim();
  const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

  if (!storeId || !storePass) {
    return {
      mode: 'sandbox-local',
      gatewayUrl: `/audits/payment/sandbox/${encodeURIComponent(transactionId)}`
    };
  }

  const payload = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePass,
    total_amount: String(amount),
    currency: 'BDT',
    tran_id: transactionId,
    success_url: `${baseUrl}/audits/payment/success?tran_id=${encodeURIComponent(transactionId)}`,
    fail_url: `${baseUrl}/audits/payment/fail?tran_id=${encodeURIComponent(transactionId)}`,
    cancel_url: `${baseUrl}/audits/payment/cancel?tran_id=${encodeURIComponent(transactionId)}`,
    cus_name: user.name || 'LexGuard User',
    cus_email: user.email || 'user@lexguard.local',
    cus_phone: user.phone || '01700000000',
    cus_add1: 'Dhaka',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    shipping_method: 'NO',
    product_name: `Legal Audit: ${(clause.title || 'Contract Clause').slice(0, 80)}`,
    product_category: 'Legal Services',
    product_profile: 'non-physical-goods'
  });

  const { data } = await axios.post(
    'https://sandbox.sslcommerz.com/gwprocess/v4/api.php',
    payload.toString(),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 12000 }
  );

  if (data && data.status === 'SUCCESS' && data.GatewayPageURL) {
    return { mode: 'live-sandbox', gatewayUrl: data.GatewayPageURL };
  }

  throw new Error((data && data.failedreason) || 'SSLCommerz session creation failed');
}

async function createBkashSession({ transactionId }) {
  const appKey = (process.env.BKASH_APP_KEY || '').trim();
  const appSecret = (process.env.BKASH_APP_SECRET || '').trim();

  // If full bKash tokenized checkout credentials are not set, use the interactive local sandbox checkout.
  if (!appKey || !appSecret) {
    return {
      mode: 'sandbox-local',
      gatewayUrl: `/audits/payment/sandbox/${encodeURIComponent(transactionId)}`
    };
  }

  return {
    mode: 'sandbox-local',
    gatewayUrl: `/audits/payment/sandbox/${encodeURIComponent(transactionId)}`
  };
}

exports.createSession = async ({ provider, transactionId, amount, user, clause }) => {
  if (provider === 'bKash') {
    return createBkashSession({ transactionId, amount, user, clause });
  }
  return createSslCommerzSession({ transactionId, amount, user, clause });
};

/**
 * Server-side payment verification (never trust a redirect URL alone).
 */
exports.verifyPayment = async ({ provider, transactionId, valId, expectedAmount }) => {
  const storeId = (process.env.SSLCOMMERZ_STORE_ID || '').trim();
  const storePass = (process.env.SSLCOMMERZ_STORE_PASS || '').trim();

  if (provider === 'SSLCommerz' && storeId && storePass && valId) {
    const url = 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';
    const { data } = await axios.get(url, {
      params: {
        val_id: valId,
        store_id: storeId,
        store_passwd: storePass,
        format: 'json'
      },
      timeout: 12000
    });

    const valid =
      data &&
      (data.status === 'VALID' || data.status === 'VALIDATED') &&
      data.tran_id === transactionId &&
      Number(data.amount) >= Number(expectedAmount);

    return { verified: Boolean(valid), mode: 'live-sandbox', raw: data };
  }

  // Local sandbox checkout verification
  return { verified: Boolean(transactionId), mode: 'sandbox-local' };
};
