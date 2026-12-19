const db = require('../config/db');
const Clause = require('./Clause');

exports.findByUserId = async (userId) => {
  const [rows] = await db.query(
    'SELECT id, user_id, title FROM contracts WHERE user_id = ? ORDER BY id DESC',
    [userId]
  );
  return rows;
};

exports.findByIdForUser = async (contractId, userId) => {
  const [rows] = await db.query(
    'SELECT id, user_id, title FROM contracts WHERE id = ? AND user_id = ? LIMIT 1',
    [contractId, userId]
  );
  return rows[0] || null;
};

exports.createWithClauses = async ({ userId, fileUrl, title, clauses }) => {
  const connection = await db.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [result] = await connection.query(
      'INSERT INTO contracts (user_id, file_url, title) VALUES (?, ?, ?)',
      [userId, fileUrl, title]
    );
    const contractId = result.insertId;

    for (const clause of clauses) {
      await Clause.createForContract(connection, contractId, clause);
    }

    await connection.commit();
    return contractId;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(rollbackError);
      }
    }
    throw error;
  } finally {
    connection.release();
  }
};
