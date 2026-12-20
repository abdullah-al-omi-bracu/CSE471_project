const db = require('../config/db');

exports.create = async ({ userId, expertise, licenseNumber, documentUrl }) => {
  const [result] = await db.query(
    `INSERT INTO consultant_profiles (user_id, expertise, license_number, document_url)
     VALUES (?, ?, ?, ?)`,
    [userId, expertise, licenseNumber, documentUrl]
  );
  return result.insertId;
};

exports.findByUserId = async (userId) => {
  const [rows] = await db.query('SELECT * FROM consultant_profiles WHERE user_id = ?', [userId]);
  return rows[0];
};

// used by the admin panel in Sprint 2
exports.updateStatus = async (id, status) => {
  await db.query('UPDATE consultant_profiles SET status = ? WHERE id = ?', [status, id]);
};

exports.findApprovedConsultants = async () => {
  const [rows] = await db.query(
    `SELECT u.id, u.name, u.email, u.phone, cp.expertise, cp.license_number
     FROM consultant_profiles cp
     JOIN users u ON cp.user_id = u.id
     WHERE cp.status = 'approved'
     ORDER BY cp.id ASC`
  );
  return rows;
};
