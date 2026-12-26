const db = require('../config/db');

exports.create = async ({ userId, provider, amount, transactionId }) => {
  const [result] = await db.query(
    `INSERT INTO payments (user_id, provider, amount, status, transaction_id)
     VALUES (?, ?, ?, 'pending', ?)`,
    [userId, provider, amount, transactionId]
  );
  return result.insertId;
};

exports.findByTransactionId = async (transactionId) => {
  const [rows] = await db.query(
    'SELECT * FROM payments WHERE transaction_id = ? LIMIT 1',
    [transactionId]
  );
  return rows[0] || null;
};

exports.findById = async (id) => {
  const [rows] = await db.query('SELECT * FROM payments WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
};

exports.markStatus = async (id, status) => {
  const [result] = await db.query(
    'UPDATE payments SET status = ? WHERE id = ?',
    [status, id]
  );
  return result.affectedRows > 0;
};
