import { withTransaction } from '../config/db.js';
import { badRequest } from '../utils/errors.js';
import {
  findSkillsByIds,
  getUserLearningSkills,
  getUserTeachingSkills,
  listAllSkills,
  replaceLearningSkills,
  replaceTeachingSkills,
} from '../repositories/skillRepository.js';

function assertNoDuplicateSkills(items, listLabel) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.skillId)) {
      throw badRequest(
        `Duplicate skill ID ${item.skillId} found in your ${listLabel} list.`,
        'DUPLICATE_SKILL'
      );
    }
    seen.add(item.skillId);
  }
}

async function assertSkillsExist(items) {
  if (!items.length) return;
  const ids = items.map((i) => i.skillId);
  const found = await findSkillsByIds(ids);
  if (found.length !== ids.length) {
    const foundSet = new Set(found.map((f) => f.id));
    const missing = ids.filter((id) => !foundSet.has(id));
    throw badRequest(`Unknown skill ID(s): ${missing.join(', ')}.`, 'SKILL_NOT_FOUND');
  }
}

export async function getSkillsCatalog({ category } = {}) {
  return listAllSkills({ category });
}

export async function setTeachingSkills(userId, skills) {
  assertNoDuplicateSkills(skills, 'teaching skills');
  await assertSkillsExist(skills);

  await withTransaction(async (conn) => {
    await replaceTeachingSkills(conn, userId, skills);
  });

  const rows = await getUserTeachingSkills(userId);
  return rows.map((s) => ({
    skillId: s.skill_id,
    name: s.name,
    category: s.category,
    proficiencyLevel: s.proficiency_level,
    notes: s.notes,
  }));
}

export async function setLearningSkills(userId, skills) {
  assertNoDuplicateSkills(skills, 'learning skills');
  await assertSkillsExist(skills);

  await withTransaction(async (conn) => {
    await replaceLearningSkills(conn, userId, skills);
  });

  const rows = await getUserLearningSkills(userId);
  return rows.map((s) => ({
    skillId: s.skill_id,
    name: s.name,
    category: s.category,
    targetLevel: s.target_level,
    notes: s.notes,
  }));
}
