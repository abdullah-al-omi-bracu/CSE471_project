const db = require('../config/db');

exports.create = async ({ userId, fileUrl, sha256 }) => {
  const [result] = await db.execute(
    'INSERT INTO signed_documents (user_id, file_url, sha256_hash) VALUES (?, ?, ?)',
    [userId, fileUrl, sha256]
  );
  return result.insertId;
};

exports.findByUserId = async (userId) => {
  const [rows] = await db.execute(
    'SELECT id, user_id, file_url, sha256_hash, signed_at FROM signed_documents WHERE user_id = ? ORDER BY signed_at DESC',
    [userId]
  );
  return rows;
};

exports.findByHash = async (sha256) => {
  const [rows] = await db.execute(
    'SELECT id, user_id, file_url, sha256_hash, signed_at FROM signed_documents WHERE sha256_hash = ? LIMIT 1',
    [sha256]
  );
  return rows[0] || null;
};
