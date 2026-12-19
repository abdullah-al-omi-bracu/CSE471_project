const db = require('../config/db');

exports.create = async ({ name, email, phone, passwordHash, role = 'user' }) => {
  const [result] = await db.query(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    [name, email, phone, passwordHash, role]
  );
  return result.insertId;
};

exports.findByEmail = async (email) => {
  const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
  return rows[0];
};

exports.findById = async (id) => {
  const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [id]);
  return rows[0];
};

exports.updateAlertPreferences = async (id, { alertSms, alertEmail }) => {
  await db.query(
    'UPDATE users SET alert_sms = ?, alert_email = ? WHERE id = ?',
    [alertSms ? 1 : 0, alertEmail ? 1 : 0, id]
  );
};
