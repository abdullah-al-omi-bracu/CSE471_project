const db = require('../config/db');
const Clause = require('./Clause');

exports.findByUserId = async (userId) => {
  const [rows] = await db.query(
    'SELECT id, user_id, title FROM contracts WHERE user_id = ? ORDER BY id DESC',
    [userId]
  );
  return rows;
};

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

exports.findByIdForUser = async (contractId, userId) => {
  const [rows] = await db.query(
    'SELECT id, user_id, title FROM contracts WHERE id = ? AND user_id = ? LIMIT 1',
    [contractId, userId]
  );
  return rows[0] || null;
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