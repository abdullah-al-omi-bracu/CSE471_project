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

  const initUrl =
    process.env.SSLCOMMERZ_IS_LIVE === 'true'
      ? 'https://securepay.sslcommerz.com/gwprocess/v4/api.php'
      : 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php';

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
    product_profile: 'non-physical-goods',
    value_a: String(clause.id || ''),
    value_b: String(user.id || '')
  });

  const { data } = await axios.post(initUrl, payload.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 12000
  });

  if (data && data.status === 'SUCCESS' && data.GatewayPageURL) {
    return { mode: 'live-sandbox', gatewayUrl: data.GatewayPageURL };
  }

  throw new Error((data && data.failedreason) || 'SSLCommerz session creation failed');
}

function getBkashConfig() {
  return {
    appKey: (process.env.BKASH_APP_KEY || '').trim(),
    appSecret: (process.env.BKASH_APP_SECRET || '').trim(),
    username: (process.env.BKASH_USERNAME || '').trim(),
    password: (process.env.BKASH_PASSWORD || '').trim(),
    baseUrl: (process.env.BKASH_BASE_URL || 'https://tokenized.sandbox.bka.sh/v1.2.0-beta').replace(/\/$/, '')
  };
}

async function getBkashToken(cfg) {
  const { data } = await axios.post(
    `${cfg.baseUrl}/tokenized/checkout/token/grant`,
    { app_key: cfg.appKey, app_secret: cfg.appSecret },
    {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        username: cfg.username,
        password: cfg.password
      },
      timeout: 12000
    }
  );
  if (!data || !data.id_token) {
    throw new Error((data && data.statusMessage) || 'bKash token grant failed');
  }
  return data.id_token;
}

async function createBkashSession({ transactionId, amount, user, clause }) {
  const cfg = getBkashConfig();
  const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

  if (!cfg.appKey || !cfg.appSecret || !cfg.username || !cfg.password) {
    if (cfg.appKey || cfg.appSecret) {
      console.warn('[bKash:WARN] BKASH_USERNAME and BKASH_PASSWORD are required for live bKash sandbox; using local sandbox checkout.');
    }
    return {
      mode: 'sandbox-local',
      gatewayUrl: `/audits/payment/sandbox/${encodeURIComponent(transactionId)}`
    };
  }

  const idToken = await getBkashToken(cfg);
  const callbackURL = `${baseUrl}/audits/payment/success?tran_id=${encodeURIComponent(transactionId)}&clause_id=${encodeURIComponent(clause.id || '')}`;

  const { data } = await axios.post(
    `${cfg.baseUrl}/tokenized/checkout/create`,
    {
      mode: '0011',
      payerReference: (user && user.phone) || '01700000000',
      callbackURL,
      amount: String(amount),
      currency: 'BDT',
      intent: 'sale',
      merchantInvoiceNumber: transactionId
    },
    {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: idToken,
        'X-APP-Key': cfg.appKey
      },
      timeout: 12000
    }
  );

  if (data && data.bkashURL) {
    return { mode: 'live-sandbox', gatewayUrl: data.bkashURL, paymentID: data.paymentID };
  }

  throw new Error((data && data.statusMessage) || 'bKash payment session creation failed');
}

exports.createSession = async ({ provider, transactionId, amount, user, clause }) => {
  if (provider === 'bKash') {
    return createBkashSession({ transactionId, amount, user, clause });
  }
  return createSslCommerzSession({ transactionId, amount, user, clause });
};

function getSandboxSecret() {
  return process.env.SESSION_SECRET || 'lexguard-local-sandbox-secret';
}

exports.createSandboxToken = (transactionId) =>
  crypto.createHmac('sha256', getSandboxSecret()).update(String(transactionId)).digest('hex');

exports.verifySandboxToken = (transactionId, token) => {
  if (!transactionId || !token) return false;
  const expected = exports.createSandboxToken(transactionId);
  const a = Buffer.from(String(expected), 'utf8');
  const b = Buffer.from(String(token), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

/**
 * Server-side payment verification (never trust a redirect URL alone).
 */
exports.verifyPayment = async ({ provider, transactionId, valId, paymentID, sandboxToken, expectedAmount }) => {
  if (provider === 'bKash') {
    const cfg = getBkashConfig();
    const hasLiveBkash = Boolean(cfg.appKey && cfg.appSecret && cfg.username && cfg.password);
    if (hasLiveBkash) {
      if (!paymentID) {
        return { verified: false, mode: 'live-sandbox', reason: 'Missing bKash paymentID' };
      }
      const idToken = await getBkashToken(cfg);
      const { data } = await axios.post(
        `${cfg.baseUrl}/tokenized/checkout/execute`,
        { paymentID },
        {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: idToken,
            'X-APP-Key': cfg.appKey
          },
          timeout: 12000
        }
      );

      const valid =
        data &&
        data.transactionStatus === 'Completed' &&
        Number(data.amount) >= Number(expectedAmount);

      return { verified: Boolean(valid), mode: 'live-sandbox', raw: data };
    }

    // Local sandbox checkout requires the HMAC token from the checkout form
    const ok = exports.verifySandboxToken(transactionId, sandboxToken);
    return { verified: ok, mode: 'sandbox-local' };
  }

  const storeId = (process.env.SSLCOMMERZ_STORE_ID || '').trim();
  const storePass = (process.env.SSLCOMMERZ_STORE_PASS || '').trim();
  const hasLiveSsl = Boolean(storeId && storePass);

  if (provider === 'SSLCommerz' && hasLiveSsl) {
    if (!valId) {
      return { verified: false, mode: 'live-sandbox', reason: 'Missing SSLCommerz val_id' };
    }
    const validatorUrl =
      process.env.SSLCOMMERZ_IS_LIVE === 'true'
        ? 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php'
        : 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';

    const { data } = await axios.get(validatorUrl, {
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

  // Local sandbox checkout verification requires the signed checkout token
  const ok = exports.verifySandboxToken(transactionId, sandboxToken);
  return { verified: ok, mode: 'sandbox-local' };
};
