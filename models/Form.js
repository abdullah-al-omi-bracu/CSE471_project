const db = require('../config/db');

exports.findByUserId = async (userId) => {
  const [rows] = await db.query(
    'SELECT * FROM forms WHERE user_id = ? ORDER BY id ASC LIMIT 1',
    [userId]
  );
  return rows[0] || null;
};

exports.saveEntityType = async (userId, entityType, answers) => {
  const existingForm = await exports.findByUserId(userId);
  const serializedAnswers = JSON.stringify(answers);

  if (existingForm) {
    await db.query(
      'UPDATE forms SET entity_type = ?, answers = ? WHERE id = ?',
      [entityType, serializedAnswers, existingForm.id]
    );
    return existingForm.id;
  }

  const [result] = await db.query(
    'INSERT INTO forms (user_id, entity_type, answers) VALUES (?, ?, ?)',
    [userId, entityType, serializedAnswers]
  );
  return result.insertId;
};
