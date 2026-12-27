import { query } from '../config/db.js';

export async function findConversationByPair(userAId, userBId, conn) {
  const sql = 'SELECT * FROM conversations WHERE user_a_id = ? AND user_b_id = ?';
  if (conn) {
    const [rows] = await conn.execute(sql, [userAId, userBId]);
    return rows[0] || null;
  }
  const rows = await query(sql, [userAId, userBId]);
  return rows[0] || null;
}

export async function createConversationWithMembers(conn, userAId, userBId) {
  const [res] = await conn.execute(
    'INSERT INTO conversations (user_a_id, user_b_id) VALUES (?, ?)',
    [userAId, userBId]
  );
  const convId = res.insertId;
  await conn.execute(
    'INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)',
    [convId, userAId, convId, userBId]
  );
  return convId;
}

export async function isConversationMember(conversationId, userId) {
  const rows = await query(
    'SELECT 1 AS is_member FROM conversation_members WHERE conversation_id = ? AND user_id = ?',
    [conversationId, userId]
  );
  return rows.length > 0;
}

export async function listConversationsForUser(userId) {
  return query(
    `SELECT
       c.id,
       c.user_a_id,
       c.user_b_id,
       c.created_at,
       c.updated_at,
       other.id AS other_user_id,
       other.name AS other_user_name,
       other.headline AS other_user_headline,
       (
         SELECT m.body
         FROM messages m
         WHERE m.conversation_id = c.id
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT 1
       ) AS last_message,
       (
         SELECT m.created_at
         FROM messages m
         WHERE m.conversation_id = c.id
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT 1
       ) AS last_message_at
     FROM conversations c
     INNER JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = ?
     INNER JOIN users other ON other.id = CASE WHEN c.user_a_id = ? THEN c.user_b_id ELSE c.user_a_id END
     ORDER BY COALESCE(last_message_at, c.updated_at) DESC, c.id DESC`,
    [userId, userId]
  );
}

export async function listMessages(conversationId, { limit = 50, offset = 0 } = {}) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  return query(
    `SELECT m.id, m.conversation_id, m.sender_id, u.name AS sender_name, m.body, m.created_at
     FROM messages m
     INNER JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = ?
     ORDER BY m.created_at ASC, m.id ASC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    [conversationId]
  );
}

export async function insertMessage({ conversationId, senderId, body }) {
  const res = await query(
    'INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)',
    [conversationId, senderId, body]
  );
  await query('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [conversationId]);
  const rows = await query(
    `SELECT m.id, m.conversation_id, m.sender_id, u.name AS sender_name, m.body, m.created_at
     FROM messages m
     INNER JOIN users u ON u.id = m.sender_id
     WHERE m.id = ?`,
    [res.insertId]
  );
  return rows[0];
}
