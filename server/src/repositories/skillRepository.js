import { query } from '../config/db.js';

export async function listAllSkills({ category } = {}) {
  if (category) {
    return query(
      'SELECT id, name, category, description FROM skills WHERE category = ? ORDER BY name ASC',
      [category]
    );
  }
  return query('SELECT id, name, category, description FROM skills ORDER BY category ASC, name ASC');
}

export async function findSkillsByIds(skillIds, conn) {
  if (!skillIds.length) return [];
  const placeholders = skillIds.map(() => '?').join(', ');
  const sql = `SELECT id, name, category, description FROM skills WHERE id IN (${placeholders})`;
  if (conn) {
    const [rows] = await conn.execute(sql, skillIds);
    return rows;
  }
  return query(sql, skillIds);
}

export async function findSkillById(skillId, conn) {
  const sql = 'SELECT id, name, category, description FROM skills WHERE id = ?';
  if (conn) {
    const [rows] = await conn.execute(sql, [skillId]);
    return rows[0] || null;
  }
  const rows = await query(sql, [skillId]);
  return rows[0] || null;
}

export async function getUserTeachingSkills(userId) {
  return query(
    `SELECT uts.skill_id, s.name, s.category, uts.proficiency_level, uts.notes, uts.created_at
     FROM user_teaching_skills uts
     INNER JOIN skills s ON s.id = uts.skill_id
     WHERE uts.user_id = ?
     ORDER BY s.name ASC`,
    [userId]
  );
}

export async function getUserLearningSkills(userId) {
  return query(
    `SELECT uls.skill_id, s.name, s.category, uls.target_level, uls.notes, uls.created_at
     FROM user_learning_skills uls
     INNER JOIN skills s ON s.id = uls.skill_id
     WHERE uls.user_id = ?
     ORDER BY s.name ASC`,
    [userId]
  );
}

export async function replaceTeachingSkills(conn, userId, items) {
  await conn.execute('DELETE FROM user_teaching_skills WHERE user_id = ?', [userId]);
  for (const item of items) {
    await conn.execute(
      `INSERT INTO user_teaching_skills (user_id, skill_id, proficiency_level, notes)
       VALUES (?, ?, ?, ?)`,
      [userId, item.skillId, item.proficiencyLevel, item.notes || null]
    );
  }
}

export async function replaceLearningSkills(conn, userId, items) {
  await conn.execute('DELETE FROM user_learning_skills WHERE user_id = ?', [userId]);
  for (const item of items) {
    await conn.execute(
      `INSERT INTO user_learning_skills (user_id, skill_id, target_level, notes)
       VALUES (?, ?, ?, ?)`,
      [userId, item.skillId, item.targetLevel, item.notes || null]
    );
  }
}

export async function userTeachesSkill(conn, userId, skillId) {
  const [rows] = await conn.execute(
    'SELECT proficiency_level FROM user_teaching_skills WHERE user_id = ? AND skill_id = ?',
    [userId, skillId]
  );
  return rows[0] || null;
}
