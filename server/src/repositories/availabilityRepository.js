import { query } from '../config/db.js';

export async function listUserAvailability(userId) {
  return query(
    `SELECT id, user_id, start_time, end_time, label, created_at, updated_at
     FROM availability
     WHERE user_id = ?
     ORDER BY start_time ASC`,
    [userId]
  );
}

export async function findAvailabilityById(id) {
  const rows = await query(
    `SELECT id, user_id, start_time, end_time, label, created_at, updated_at
     FROM availability
     WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}

export async function findOverlappingAvailability(userId, startUtc, endUtc, excludeId = null) {
  if (excludeId) {
    return query(
      `SELECT id, start_time, end_time
       FROM availability
       WHERE user_id = ? AND id <> ? AND start_time < ? AND end_time > ?`,
      [userId, excludeId, endUtc, startUtc]
    );
  }
  return query(
    `SELECT id, start_time, end_time
     FROM availability
     WHERE user_id = ? AND start_time < ? AND end_time > ?`,
    [userId, endUtc, startUtc]
  );
}

export async function createAvailability({ userId, startTime, endTime, label }) {
  const res = await query(
    `INSERT INTO availability (user_id, start_time, end_time, label)
     VALUES (?, ?, ?, ?)`,
    [userId, startTime, endTime, label || null]
  );
  return findAvailabilityById(res.insertId);
}

export async function updateAvailability(id, { startTime, endTime, label }) {
  await query(
    `UPDATE availability
     SET start_time = ?, end_time = ?, label = ?
     WHERE id = ?`,
    [startTime, endTime, label ?? null, id]
  );
  return findAvailabilityById(id);
}

export async function deleteAvailability(id) {
  const res = await query('DELETE FROM availability WHERE id = ?', [id]);
  return res.affectedRows;
}
