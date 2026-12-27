import { query } from '../config/db.js';

const SESSION_SELECT = `
  SELECT
    s.id,
    s.teacher_id,
    s.learner_id,
    s.skill_id,
    s.requested_by_id,
    s.start_time,
    s.end_time,
    s.credits,
    s.status,
    s.notes,
    s.cancel_reason,
    s.cancelled_by_id,
    s.accepted_at,
    s.rejected_at,
    s.cancelled_at,
    s.completed_at,
    s.created_at,
    s.updated_at,
    t.name AS teacher_name,
    t.timezone AS teacher_timezone,
    l.name AS learner_name,
    l.timezone AS learner_timezone,
    sk.name AS skill_name,
    sk.category AS skill_category
  FROM sessions s
  INNER JOIN users t ON t.id = s.teacher_id
  INNER JOIN users l ON l.id = s.learner_id
  INNER JOIN skills sk ON sk.id = s.skill_id
`;

export async function findSessionById(sessionId, conn) {
  const sql = `${SESSION_SELECT} WHERE s.id = ?`;
  if (conn) {
    const [rows] = await conn.execute(sql, [sessionId]);
    return rows[0] || null;
  }
  const rows = await query(sql, [sessionId]);
  return rows[0] || null;
}

export async function lockSessionById(conn, sessionId) {
  const [rows] = await conn.execute(
    'SELECT * FROM sessions WHERE id = ? FOR UPDATE',
    [sessionId]
  );
  return rows[0] || null;
}

/**
 * Finds any active (REQUESTED or ACCEPTED) session overlapping [startTime, endTime)
 * for EITHER participant (whether they are acting as teacher OR learner).
 * Always called AFTER lockUsersInOrder(conn, teacherId, learnerId) so empty-range
 * inserts cannot race past this check.
 */
export async function findConflictingSessionsForParticipants(
  conn,
  { userAId, userBId, startTime, endTime, excludeSessionId = null }
) {
  const params = [userAId, userBId, userAId, userBId, endTime, startTime];
  let sql = `
    SELECT id, teacher_id, learner_id, start_time, end_time, status
    FROM sessions
    WHERE status IN ('REQUESTED', 'ACCEPTED')
      AND (teacher_id IN (?, ?) OR learner_id IN (?, ?))
      AND start_time < ?
      AND end_time > ?
  `;
  if (excludeSessionId) {
    sql += ' AND id <> ?';
    params.push(excludeSessionId);
  }
  sql += ' FOR UPDATE';

  const [rows] = await conn.execute(sql, params);
  return rows;
}

export async function createSession(
  conn,
  { teacherId, learnerId, skillId, requestedById, startTime, endTime, credits, notes }
) {
  const [res] = await conn.execute(
    `INSERT INTO sessions
       (teacher_id, learner_id, skill_id, requested_by_id, start_time, end_time, credits, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'REQUESTED', ?)`,
    [teacherId, learnerId, skillId, requestedById, startTime, endTime, credits, notes || null]
  );
  return res.insertId;
}

export async function listSessionsForUser(userId, { status, role } = {}) {
  const conditions = [];
  const params = [];

  if (role === 'teacher') {
    conditions.push('s.teacher_id = ?');
    params.push(userId);
  } else if (role === 'learner') {
    conditions.push('s.learner_id = ?');
    params.push(userId);
  } else {
    conditions.push('(s.teacher_id = ? OR s.learner_id = ?)');
    params.push(userId, userId);
  }

  if (status) {
    conditions.push('s.status = ?');
    params.push(status);
  }

  return query(
    `${SESSION_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY s.start_time ASC`,
    params
  );
}

export async function transitionSessionToAccepted(conn, sessionId) {
  const [res] = await conn.execute(
    `UPDATE sessions
     SET status = 'ACCEPTED', accepted_at = UTC_TIMESTAMP()
     WHERE id = ? AND status = 'REQUESTED'`,
    [sessionId]
  );
  return res.affectedRows;
}

export async function transitionSessionToRejected(conn, sessionId) {
  const [res] = await conn.execute(
    `UPDATE sessions
     SET status = 'REJECTED', rejected_at = UTC_TIMESTAMP()
     WHERE id = ? AND status = 'REQUESTED'`,
    [sessionId]
  );
  return res.affectedRows;
}

export async function transitionSessionToCancelled(conn, sessionId, cancelledById, reason) {
  const [res] = await conn.execute(
    `UPDATE sessions
     SET status = 'CANCELLED',
         cancelled_at = UTC_TIMESTAMP(),
         cancelled_by_id = ?,
         cancel_reason = ?
     WHERE id = ? AND status IN ('REQUESTED', 'ACCEPTED')`,
    [cancelledById, reason || null, sessionId]
  );
  return res.affectedRows;
}

export async function transitionSessionToCompleted(conn, sessionId) {
  const [res] = await conn.execute(
    `UPDATE sessions
     SET status = 'COMPLETED', completed_at = UTC_TIMESTAMP()
     WHERE id = ? AND status = 'ACCEPTED'`,
    [sessionId]
  );
  return res.affectedRows;
}
