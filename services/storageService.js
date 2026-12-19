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

const vaultDir = path.join(__dirname, '..', 'uploads', 'vault');
fs.mkdirSync(vaultDir, { recursive: true });

async function uploadFile(buffer, filename) {
  const safeName = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const fullPath = path.join(vaultDir, safeName);
  await fs.promises.writeFile(fullPath, buffer);
  return {
    key: safeName,
    url: `/uploads/vault/${safeName}`
  };
}

function getFileUrl(key) {
  return `/uploads/vault/${key}`;
}

async function deleteFile(key) {
  const fullPath = path.join(vaultDir, path.basename(key));
  if (fs.existsSync(fullPath)) {
    await fs.promises.unlink(fullPath);
  }
}

module.exports = { uploadFile, getFileUrl, deleteFile };
