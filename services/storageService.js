const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

exports.uploadFile = async (buffer, originalName) => {
  const uploadDir = path.join(__dirname, '..', 'uploads', 'receipts');
  fs.mkdirSync(uploadDir, { recursive: true });

  const ext = path.extname(originalName || '').toLowerCase() || '.bin';
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = path.join(uploadDir, safeName);

  fs.writeFileSync(fullPath, buffer);
  return {
    filename: safeName,
    url: `/uploads/receipts/${safeName}`
  };
};
