const db = require('../config/db');

exports.findByContractId = async (contractId) => {
  const [rows] = await db.query(
    'SELECT id, contract_id, title, type, original_text, plain_text, risk_level, risk_reason FROM clauses WHERE contract_id = ? ORDER BY id ASC',
    [contractId]
  );
  return rows;
};

exports.findByIdForUser = async (id, userId) => {
  const [rows] = await db.query(
    `SELECT c.id, c.contract_id, c.original_text, c.plain_text
     FROM clauses c
     JOIN contracts co ON co.id = c.contract_id
     WHERE c.id = ? AND co.user_id = ?
     LIMIT 1`,
    [id, userId]
  );
  return rows[0] || null;
};

exports.createForContract = async (connection, contractId, clause) => {
  const [result] = await connection.query(
    'INSERT INTO clauses (contract_id, title, type, original_text, risk_level, risk_reason) VALUES (?, ?, ?, ?, ?, ?)',
    [
      contractId,
      clause.title,
      clause.type,
      clause.original_text,
      clause.risk_level || null,
      clause.risk_reason || null
    ]
  );
  return result.insertId;
};

exports.savePlainText = async (id, text) => {
  const [result] = await db.query(
    'UPDATE clauses SET plain_text = ? WHERE id = ? AND plain_text IS NULL',
    [text, id]
  );
  return result.affectedRows === 1;
};

async function updateRiskWithConnection(connection, clauseId, level, reason) {
  await connection.query(
    'UPDATE clauses SET risk_level = ?, risk_reason = ? WHERE id = ?',
    [level, reason, clauseId]
  );
}

exports.updateRisk = async (id, level, reason) => {
  await db.query(
    'UPDATE clauses SET risk_level = ?, risk_reason = ? WHERE id = ?',
    [level, reason, id]
  );
};

exports.replaceRisksForContract = async (contractId, risks) => {
  const connection = await db.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    await connection.query(
      'UPDATE clauses SET risk_level = NULL, risk_reason = NULL WHERE contract_id = ?',
      [contractId]
    );
    for (const risk of risks) {
      await updateRiskWithConnection(connection, risk.id, risk.level, risk.reason);
    }
    await connection.commit();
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
