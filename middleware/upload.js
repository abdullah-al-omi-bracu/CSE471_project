const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Temporary local storage for consultant license documents.
// In Sprint 1, once storageService.js is merged, switch to multer.memoryStorage()
// and call storageService.uploadFile() in the controller instead.
const dir = path.join(__dirname, '..', 'uploads', 'licenses');
fs.mkdirSync(dir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, dir),
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  }
});

const allowed = ['application/pdf', 'image/jpeg', 'image/png'];

module.exports = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only PDF, JPG or PNG files are allowed'));
  }
});
