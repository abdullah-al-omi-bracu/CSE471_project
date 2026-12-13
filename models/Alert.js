const db = require('../config/db');

exports.alreadySent = async (deadlineId, daysBefore, channel) => {
  const [rows] = await db.query(
    'SELECT id FROM alerts WHERE deadline_id = ? AND days_before = ? AND channel = ? LIMIT 1',
    [deadlineId, daysBefore, channel]
  );
  return rows.length > 0;
};

exports.markSent = async (deadlineId, daysBefore, channel) => {
  const [result] = await db.query(
    'INSERT INTO alerts (deadline_id, days_before, channel, sent_at) VALUES (?, ?, ?, NOW())',
    [deadlineId, daysBefore, channel]
  );
  return result.insertId;
};

exports.findRecentByUser = async (userId, limit = 25) => {
  const [rows] = await db.query(
    `SELECT a.id, a.deadline_id, a.days_before, a.channel,
            DATE_FORMAT(a.sent_at, '%Y-%m-%d %H:%i:%s') AS sent_at,
            d.title AS deadline_title,
            d.type AS deadline_type,
            DATE_FORMAT(d.due_date, '%Y-%m-%d') AS due_date,
            d.status AS deadline_status
     FROM alerts a
     JOIN deadlines d ON d.id = a.deadline_id
     WHERE d.user_id = ?
     ORDER BY a.sent_at DESC, a.id DESC
     LIMIT ?`,
    [userId, limit]
  );
  return rows;
};
