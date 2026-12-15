const db = require('../config/db');

exports.findSignedDocumentsByUserId = async (userId) => {
  const [rows] = await db.query(
    'SELECT * FROM signed_documents WHERE user_id = ? ORDER BY id DESC',
    [userId]
  );
  return rows;
};

exports.findAllWithDetails = async (currentUser) => {
  if (currentUser.role === 'admin' || currentUser.role === 'consultant') {
    const [rows] = await db.query(
      `SELECT fr.*, sd.file_url AS document_url, sd.sha256_hash,
              u.name AS requester_name, c.name AS consultant_name
       FROM filing_requests fr
       JOIN signed_documents sd ON fr.document_id = sd.id
       JOIN users u ON fr.user_id = u.id
       LEFT JOIN users c ON fr.consultant_id = c.id
       ORDER BY fr.id DESC`
    );
    return rows;
  }

  const [rows] = await db.query(
    `SELECT fr.*, sd.file_url AS document_url, sd.sha256_hash,
            u.name AS requester_name, c.name AS consultant_name
     FROM filing_requests fr
     JOIN signed_documents sd ON fr.document_id = sd.id
     JOIN users u ON fr.user_id = u.id
     LEFT JOIN users c ON fr.consultant_id = c.id
     WHERE fr.user_id = ?
     ORDER BY fr.id DESC`,
    [currentUser.id]
  );
  return rows;
};

exports.create = async ({ userId, documentId, reason }) => {
  const [result] = await db.query(
    `INSERT INTO filing_requests (user_id, document_id, status, reason)
     VALUES (?, ?, 'Submitted', ?)`,
    [userId, documentId, reason || null]
  );
  return result.insertId;
};

exports.updateStatus = async ({ id, consultantId, status, reason, receiptUrl }) => {
  await db.query(
    `UPDATE filing_requests
     SET status = ?,
         consultant_id = COALESCE(?, consultant_id),
         reason = COALESCE(?, reason),
         receipt_url = COALESCE(?, receipt_url)
     WHERE id = ?`,
    [status, consultantId, reason, receiptUrl, id]
  );
};
