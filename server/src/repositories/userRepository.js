import { query } from '../config/db.js';

export async function findUserByEmail(email, conn) {
  const executor = conn || { execute: (s, p) => query(s, p).then((r) => [r]) };
  const [rows] = await executor.execute(
    `SELECT id, name, email, password_hash, headline, bio, timezone, avatar_url, created_at, updated_at
     FROM users
     WHERE email = ?`,
    [email]
  );
  return rows[0] || null;
}

export async function findPublicUserById(userId, conn) {
  const sql = `
    SELECT id, name, email, headline, bio, timezone, avatar_url, created_at, updated_at
    FROM users
    WHERE id = ?
  `;
  if (conn) {
    const [rows] = await conn.execute(sql, [userId]);
    return rows[0] || null;
  }
  const rows = await query(sql, [userId]);
  return rows[0] || null;
}

export async function createUser({ name, email, passwordHash, timezone }, conn) {
  const [result] = await conn.execute(
    `INSERT INTO users (name, email, password_hash, timezone)
     VALUES (?, ?, ?, ?)`,
    [name, email, passwordHash, timezone]
  );
  return result.insertId;
}

export async function updateUserProfile(userId, fields) {
  const updates = [];
  const params = [];

  if (fields.name !== undefined) {
    updates.push('name = ?');
    params.push(fields.name);
  }
  if (fields.headline !== undefined) {
    updates.push('headline = ?');
    params.push(fields.headline);
  }
  if (fields.bio !== undefined) {
    updates.push('bio = ?');
    params.push(fields.bio);
  }
  if (fields.timezone !== undefined) {
    updates.push('timezone = ?');
    params.push(fields.timezone);
  }
  if (fields.avatarUrl !== undefined) {
    updates.push('avatar_url = ?');
    params.push(fields.avatarUrl || null);
  }

  if (updates.length === 0) return findPublicUserById(userId);

  params.push(userId);
  await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
  return findPublicUserById(userId);
}

/**
 * Locks two user rows in strictly ascending ID order to serialize concurrent
 * booking creation/acceptance and eliminate AB-BA deadlocks.
 */
export async function lockUsersInOrder(conn, userIdA, userIdB) {
  const first = Math.min(Number(userIdA), Number(userIdB));
  const second = Math.max(Number(userIdA), Number(userIdB));
  const [rows] = await conn.execute(
    `SELECT id, name, email, timezone
     FROM users
     WHERE id IN (?, ?)
     ORDER BY id ASC
     FOR UPDATE`,
    [first, second]
  );
  return rows;
}
