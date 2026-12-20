const db = require('../config/db');

exports.createForContract = async (connection, contractId, clause) => {
  const [result] = await connection.query(
    `INSERT INTO clauses (contract_id, title, type, original_text, plain_text, risk_level, risk_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      contractId,
      clause.title || null,
      clause.type || 'other',
      clause.original_text || null,
      clause.plain_text || null,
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

exports.findByContractId = async (contractId) => {
  const [rows] = await db.query(
    'SELECT * FROM clauses WHERE contract_id = ? ORDER BY id ASC',
    [contractId]
  );
  return rows;
};

exports.findByIdWithContract = async (clauseId) => {
  const [rows] = await db.query(
    `SELECT cl.*, c.title AS contract_title, c.user_id AS owner_id, c.file_url AS contract_file_url
     FROM clauses cl
     JOIN contracts c ON cl.contract_id = c.id
     WHERE cl.id = ?
     LIMIT 1`,
    [clauseId]
  );
  return rows[0] || null;
};

exports.findByUserId = async (userId) => {
  const [rows] = await db.query(
    `SELECT cl.*, c.title AS contract_title
     FROM clauses cl
     JOIN contracts c ON cl.contract_id = c.id
     WHERE c.user_id = ?
     ORDER BY FIELD(COALESCE(cl.risk_level, 'Low'), 'High', 'Medium', 'Low'), cl.id DESC`,
    [userId]
  );
  return rows;
};

exports.seedSampleContractWithClauses = async (userId) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [contractRes] = await connection.query(
      'INSERT INTO contracts (user_id, file_url, title) VALUES (?, ?, ?)',
      [userId, 'uploads/contracts/sample-vendor-agreement.pdf', 'Sample Vendor Service Agreement']
    );
    const contractId = contractRes.insertId;

    const samples = [
      {
        title: 'Net-120 Payment Terms',
        type: 'payment',
        original_text:
          'Client shall pay all undisputed invoices within one hundred twenty (120) days of receipt. Late fees shall not accrue.',
        risk_level: 'High',
        risk_reason: 'Unusually long payment term (Net-120) creates severe cash-flow risk for a small business.'
      },
      {
        title: 'Unilateral Termination & Unlimited Liability',
        type: 'liability',
        original_text:
          'Client may terminate this agreement immediately without cause, while Vendor assumes unlimited liability for any indirect or consequential damages.',
        risk_level: 'High',
        risk_reason: 'One-sided termination rights paired with uncapped liability expose the business to catastrophic loss.'
      }
    ];

    for (const c of samples) {
      await exports.createForContract(connection, contractId, c);
    }

    await connection.commit();
    return contractId;
  } catch (err) {
    await connection.rollback();
    throw err;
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
