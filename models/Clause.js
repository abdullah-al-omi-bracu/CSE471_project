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
  } finally {
    connection.release();
  }
};
