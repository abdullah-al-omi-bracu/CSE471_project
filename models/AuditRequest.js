const db = require('../config/db');

exports.create = async ({ clauseId, userId, consultantId = null, paymentId }) => {
  const [result] = await db.query(
    `INSERT INTO audit_requests (clause_id, user_id, consultant_id, payment_id, status, note)
     VALUES (?, ?, ?, ?, 'Pending', NULL)`,
    [clauseId, userId, consultantId, paymentId]
  );
  return result.insertId;
};

exports.findByPaymentId = async (paymentId) => {
  const [rows] = await db.query(
    'SELECT * FROM audit_requests WHERE payment_id = ? LIMIT 1',
    [paymentId]
  );
  return rows[0] || null;
};

exports.findByIdWithDetails = async (id) => {
  const [rows] = await db.query(
    `SELECT ar.*,
            cl.title AS clause_title, cl.type AS clause_type,
            cl.original_text AS clause_text, cl.risk_level, cl.risk_reason,
            cl.contract_id,
            c.title AS contract_title, c.verified_by_counsel, c.verification_code,
            u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
            u.alert_sms AS owner_alert_sms, u.alert_email AS owner_alert_email,
            con.name AS consultant_name, con.email AS consultant_email,
            p.provider AS payment_provider, p.amount AS payment_amount,
            p.status AS payment_status, p.transaction_id
     FROM audit_requests ar
     JOIN clauses cl ON ar.clause_id = cl.id
     JOIN contracts c ON cl.contract_id = c.id
     JOIN users u ON ar.user_id = u.id
     LEFT JOIN users con ON ar.consultant_id = con.id
     LEFT JOIN payments p ON ar.payment_id = p.id
     WHERE ar.id = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.findAllForUser = async (currentUser) => {
  const baseSql = `
    SELECT ar.*,
           cl.title AS clause_title, cl.type AS clause_type,
           cl.original_text AS clause_text, cl.risk_level, cl.risk_reason,
           cl.contract_id,
           c.title AS contract_title, c.verified_by_counsel, c.verification_code,
           u.name AS owner_name, u.email AS owner_email,
           con.name AS consultant_name,
           p.provider AS payment_provider, p.amount AS payment_amount,
           p.status AS payment_status, p.transaction_id
    FROM audit_requests ar
    JOIN clauses cl ON ar.clause_id = cl.id
    JOIN contracts c ON cl.contract_id = c.id
    JOIN users u ON ar.user_id = u.id
    LEFT JOIN users con ON ar.consultant_id = con.id
    LEFT JOIN payments p ON ar.payment_id = p.id
  `;

  if (currentUser.role === 'admin' || currentUser.role === 'consultant') {
    const [rows] = await db.query(`${baseSql} ORDER BY ar.id DESC`);
    return rows;
  }

  const [rows] = await db.query(`${baseSql} WHERE ar.user_id = ? ORDER BY ar.id DESC`, [
    currentUser.id
  ]);
  return rows;
};

exports.updateStatus = async ({ id, consultantId = null, status, note }) => {
  const hasNote = typeof note === 'string';
  if (hasNote) {
    await db.query(
      `UPDATE audit_requests
       SET status = ?,
           consultant_id = COALESCE(consultant_id, ?),
           note = ?
       WHERE id = ?`,
      [status, consultantId, note.trim() || null, id]
    );
  } else {
    await db.query(
      `UPDATE audit_requests
       SET status = ?,
           consultant_id = COALESCE(consultant_id, ?)
       WHERE id = ?`,
      [status, consultantId, id]
    );
  }
};

exports.updateNote = async (id, note) => {
  await db.query('UPDATE audit_requests SET note = ? WHERE id = ?', [
    (note || '').trim() || null,
    id
  ]);
};
