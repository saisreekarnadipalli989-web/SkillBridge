import { query } from '../config/db.js';

/**
 * Finds all distinct candidate users who have a true RECIPROCAL skill match
 * with `currentUserId`:
 *   - Candidate wants to learn a skill that currentUser teaches
 *   - AND currentUser wants to learn a skill that candidate teaches
 *   - AND candidate != currentUser
 */
export async function findReciprocalCandidates(currentUserId) {
  return query(
    `SELECT DISTINCT
       u.id,
       u.name,
       u.headline,
       u.bio,
       u.timezone,
       u.avatar_url
     FROM users u
     WHERE u.id <> ?
       AND EXISTS (
         SELECT 1
         FROM user_teaching_skills my_t
         INNER JOIN user_learning_skills their_l ON their_l.skill_id = my_t.skill_id
         WHERE my_t.user_id = ?
           AND their_l.user_id = u.id
       )
       AND EXISTS (
         SELECT 1
         FROM user_learning_skills my_l
         INNER JOIN user_teaching_skills their_t ON their_t.skill_id = my_l.skill_id
         WHERE my_l.user_id = ?
           AND their_t.user_id = u.id
       )
     ORDER BY u.id ASC`,
    [currentUserId, currentUserId, currentUserId]
  );
}

export async function findSkillExchangeDetails(currentUserId, otherUserId) {
  const iTeachThem = await query(
    `SELECT s.id AS skill_id, s.name, s.category,
            uts.proficiency_level AS teacher_level,
            uls.target_level AS learner_target
     FROM user_teaching_skills uts
     INNER JOIN user_learning_skills uls ON uls.skill_id = uts.skill_id
     INNER JOIN skills s ON s.id = uts.skill_id
     WHERE uts.user_id = ? AND uls.user_id = ?
     ORDER BY s.name ASC`,
    [currentUserId, otherUserId]
  );

  const theyTeachMe = await query(
    `SELECT s.id AS skill_id, s.name, s.category,
            uts.proficiency_level AS teacher_level,
            uls.target_level AS learner_target
     FROM user_teaching_skills uts
     INNER JOIN user_learning_skills uls ON uls.skill_id = uts.skill_id
     INNER JOIN skills s ON s.id = uts.skill_id
     WHERE uts.user_id = ? AND uls.user_id = ?
     ORDER BY s.name ASC`,
    [otherUserId, currentUserId]
  );

  return { iTeachThem, theyTeachMe };
}

export async function upsertMatchRecord({
  userAId,
  userBId,
  score,
  skillScore,
  availabilityScore,
  proficiencyScore,
  profileScore,
  reasons,
}) {
  await query(
    `INSERT INTO matches
       (user_a_id, user_b_id, score, skill_score, availability_score, proficiency_score, profile_score, reasons_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       score = VALUES(score),
       skill_score = VALUES(skill_score),
       availability_score = VALUES(availability_score),
       proficiency_score = VALUES(proficiency_score),
       profile_score = VALUES(profile_score),
       reasons_json = VALUES(reasons_json),
       computed_at = CURRENT_TIMESTAMP`,
    [
      userAId,
      userBId,
      score,
      skillScore,
      availabilityScore,
      proficiencyScore,
      profileScore,
      JSON.stringify(reasons),
    ]
  );

  const rows = await query(
    'SELECT * FROM matches WHERE user_a_id = ? AND user_b_id = ?',
    [userAId, userBId]
  );
  return rows[0];
}

export async function deleteMatchForPair(userAId, userBId) {
  await query('DELETE FROM matches WHERE user_a_id = ? AND user_b_id = ?', [userAId, userBId]);
}

export async function findMatchById(matchId) {
  const rows = await query('SELECT * FROM matches WHERE id = ?', [matchId]);
  return rows[0] || null;
}

export async function listMatchesForUser(userId) {
  return query(
    `SELECT *
     FROM matches
     WHERE user_a_id = ? OR user_b_id = ?
     ORDER BY score DESC, user_a_id ASC, user_b_id ASC`,
    [userId, userId]
  );
}
