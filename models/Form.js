const db = require('../config/db');

exports.findByUserId = async (userId) => {
  const [rows] = await db.query(
    'SELECT * FROM forms WHERE user_id = ? ORDER BY id ASC LIMIT 1',
    [userId]
  );
  return rows[0] || null;
};

exports.findAllByUserId = async (userId) => {
  const [rows] = await db.query(
    'SELECT * FROM forms WHERE user_id = ? ORDER BY id DESC',
    [userId]
  );
  return rows;
};

exports.findById = async (id, userId) => {
  const [rows] = await db.query(
    'SELECT * FROM forms WHERE id = ? AND user_id = ? LIMIT 1',
    [id, userId]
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

exports.createDraft = async ({ userId, entityType, answers, fileUrl = null }) => {
  const [result] = await db.query(
    'INSERT INTO forms (user_id, entity_type, answers, status, file_url) VALUES (?, ?, ?, ?, ?)',
    [userId, entityType, JSON.stringify(answers), 'draft', fileUrl]
  );
  return result.insertId;
};

exports.updateDraft = async ({ id, userId, entityType, answers, fileUrl }) => {
  await db.query(
    'UPDATE forms SET entity_type = ?, answers = ?, file_url = COALESCE(?, file_url) WHERE id = ? AND user_id = ?',
    [entityType, JSON.stringify(answers), fileUrl, id, userId]
  );
};

exports.markSigned = async ({ id, userId, fileUrl }) => {
  await db.query(
    'UPDATE forms SET status = ?, file_url = COALESCE(?, file_url) WHERE id = ? AND user_id = ?',
    ['signed', fileUrl, id, userId]
  );
};
