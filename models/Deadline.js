const db = require('../config/db');

exports.create = async ({ userId, title, type, dueDate, status = 'Pending' }) => {
  const [result] = await db.query(
    'INSERT INTO deadlines (user_id, title, type, due_date, status) VALUES (?, ?, ?, ?, ?)',
    [userId, title, type, dueDate, status]
  );
  return result.insertId;
};

exports.findByUser = async (userId, { type = '', month = '', status = '' } = {}) => {
  let sql = `
    SELECT id, user_id, title, type,
           DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date,
           status
    FROM deadlines
    WHERE user_id = ?
  `;
  const params = [userId];

  if (type) {
    sql += ' AND type = ?';
    params.push(type);
  }
  if (month) {
    sql += " AND DATE_FORMAT(due_date, '%Y-%m') = ?";
    params.push(month);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  sql += ' ORDER BY due_date ASC, id ASC';
  const [rows] = await db.query(sql, params);
  return rows;
};

exports.findByIdForUser = async (id, userId) => {
  const [rows] = await db.query(
    `SELECT id, user_id, title, type,
            DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date,
            status
     FROM deadlines
     WHERE id = ? AND user_id = ?`,
    [id, userId]
  );
  return rows[0];
};

exports.update = async (id, userId, { title, type, dueDate, status }) => {
  const existing = await exports.findByIdForUser(id, userId);
  if (!existing) return false;

  const [result] = await db.query(
    'UPDATE deadlines SET title = ?, type = ?, due_date = ?, status = ? WHERE id = ? AND user_id = ?',
    [title, type, dueDate, status, id, userId]
  );

  // Reset dispatched alert history if the due date changed so new 30/15/3-day reminders fire
  if (existing.due_date !== dueDate) {
    await db.query('DELETE FROM alerts WHERE deadline_id = ?', [id]);
  }

  return result.affectedRows > 0;
};

exports.toggleStatus = async (id, userId) => {
  const existing = await exports.findByIdForUser(id, userId);
  if (!existing) return null;
  const nextStatus = existing.status === 'Completed' ? 'Pending' : 'Completed';
  await db.query(
    'UPDATE deadlines SET status = ? WHERE id = ? AND user_id = ?',
    [nextStatus, id, userId]
  );
  return nextStatus;
};

exports.remove = async (id, userId) => {
  // Verify ownership before removing child alert logs so another user cannot wipe alert history
  const existing = await exports.findByIdForUser(id, userId);
  if (!existing) return false;

  await db.query('DELETE FROM alerts WHERE deadline_id = ?', [id]);
  const [result] = await db.query('DELETE FROM deadlines WHERE id = ? AND user_id = ?', [id, userId]);
  return result.affectedRows > 0;
};

exports.getSummaryForUser = async (userId) => {
  const [rows] = await db.query(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
       SUM(CASE WHEN status = 'Pending' AND due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY) THEN 1 ELSE 0 END) AS due_soon
     FROM deadlines
     WHERE user_id = ?`,
    [userId]
  );
  return rows[0] || { total: 0, pending: 0, completed: 0, due_soon: 0 };
};

// Used by Proactive Compliance Alerts scheduler (30, 15, 3 days before due_date)
exports.dueIn = async (days) => {
  const [rows] = await db.query(
    `SELECT d.id, d.user_id, d.title, d.type,
            DATE_FORMAT(d.due_date, '%Y-%m-%d') AS due_date,
            d.status,
            u.name AS user_name, u.email AS user_email, u.phone AS user_phone,
            u.alert_sms, u.alert_email
     FROM deadlines d
     JOIN users u ON u.id = d.user_id
     WHERE d.status = 'Pending'
       AND d.due_date = DATE_ADD(CURDATE(), INTERVAL ? DAY)`,
    [days]
  );
  return rows;
};

// Used for manual/demo scan of upcoming deadlines within <= 30 days matching 30, 15, or 3 day tiers
exports.findPendingWithinDays = async (maxDays = 30) => {
  const [rows] = await db.query(
    `SELECT d.id, d.user_id, d.title, d.type,
            DATE_FORMAT(d.due_date, '%Y-%m-%d') AS due_date,
            DATEDIFF(d.due_date, CURDATE()) AS days_left,
            u.name AS user_name, u.email AS user_email, u.phone AS user_phone,
            u.alert_sms, u.alert_email
     FROM deadlines d
     JOIN users u ON u.id = d.user_id
     WHERE d.status = 'Pending'
       AND d.due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
     ORDER BY d.due_date ASC`,
    [maxDays]
  );
  return rows;
};

exports.seedTemplatesForUser = async (userId, templates) => {
  if (!templates.length) return 0;
  const values = templates.map((t) => [userId, t.title, t.type, t.dueDate, 'Pending']);
  const [result] = await db.query(
    'INSERT INTO deadlines (user_id, title, type, due_date, status) VALUES ?',
    [values]
  );
  return result.affectedRows;
};
