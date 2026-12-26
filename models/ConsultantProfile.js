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

exports.findAllWithUsers = async () => {
  const [rows] = await db.query(
    `SELECT cp.*, u.name, u.email, u.role
     FROM consultant_profiles cp
     JOIN users u ON cp.user_id = u.id
     ORDER BY FIELD(cp.status, 'pending', 'approved', 'rejected'), cp.id DESC`
  );
  return rows;
};

exports.updateStatus = async (id, status) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      'SELECT user_id FROM consultant_profiles WHERE id = ? LIMIT 1',
      [id]
    );
    if (!rows.length) {
      await conn.rollback();
      return false;
    }

    await conn.query(
      'UPDATE consultant_profiles SET status = ? WHERE id = ?',
      [status, id]
    );

    if (status === 'approved') {
      await conn.query(
        "UPDATE users SET role = 'consultant' WHERE id = ? AND role = 'user'",
        [rows[0].user_id]
      );
    }

    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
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
