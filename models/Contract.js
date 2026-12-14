const db = require('../config/db');

exports.create = async ({ userId, fileUrl, title }) => {
  const [result] = await db.execute(
    'INSERT INTO contracts (user_id, file_url, title) VALUES (?, ?, ?)',
    [userId, fileUrl, title]
  );
  return result.insertId;
};

exports.findAllWithUsers = async () => {
  const [rows] = await db.execute(
    `SELECT c.*, u.name AS owner_name, v.name AS verifier_name
     FROM contracts c
     JOIN users u ON c.user_id = u.id
     LEFT JOIN users v ON c.verified_by = v.id
     ORDER BY c.id DESC`
  );
  return rows;
};

exports.findById = async (id) => {
  const [rows] = await db.execute(
    `SELECT c.*, u.name AS owner_name, v.name AS verifier_name
     FROM contracts c
     JOIN users u ON c.user_id = u.id
     LEFT JOIN users v ON c.verified_by = v.id
     WHERE c.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.markVerified = async ({ contractId, code, consultantId }) => {
  await db.execute(
    `UPDATE contracts
     SET verified_by_counsel = 1,
         verification_code = ?,
         verified_by = ?,
         verified_at = NOW()
     WHERE id = ?`,
    [code, consultantId, contractId]
  );
};

exports.findByVerificationCode = async (code) => {
  const [rows] = await db.execute(
    `SELECT c.*, u.name AS owner_name, v.name AS verifier_name
     FROM contracts c
     JOIN users u ON c.user_id = u.id
     LEFT JOIN users v ON c.verified_by = v.id
     WHERE c.verification_code = ? AND c.verified_by_counsel = 1
     LIMIT 1`,
    [code]
  );
  return rows[0] || null;
};
