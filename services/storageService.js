const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function saveLocally(buffer, originalName) {
  const ext = path.extname(originalName || '').toLowerCase() || '.bin';
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const uploadDir = path.join(__dirname, '..', 'uploads', 'receipts');
  fs.mkdirSync(uploadDir, { recursive: true });
  fs.writeFileSync(path.join(uploadDir, safeName), buffer);
  return { filename: safeName, url: `/uploads/receipts/${safeName}`, provider: 'local' };
}

exports.uploadFile = async (buffer, originalName) => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    return saveLocally(buffer, originalName);
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'lexguard/receipts';
  const signature = crypto
    .createHash('sha1')
    .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
    .digest('hex');

  const form = new FormData();
  form.append('file', new Blob([buffer]), originalName || 'receipt.bin');
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
      method: 'POST',
      body: form
    });
    if (!res.ok) return saveLocally(buffer, originalName);
    const data = await res.json();
    return {
      filename: data.public_id || originalName,
      url: data.secure_url || data.url,
      provider: 'cloudinary'
    };
  } catch (err) {
    console.error('Cloudinary upload failed, using local fallback:', err.message);
    return saveLocally(buffer, originalName);
  }
};
