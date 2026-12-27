import { notFound } from '../utils/errors.js';
import { findPublicUserById, updateUserProfile } from '../repositories/userRepository.js';
import { getUserLearningSkills, getUserTeachingSkills } from '../repositories/skillRepository.js';
import { getUserRatingSummary } from '../repositories/reviewRepository.js';

export function mapPublicUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    headline: u.headline,
    bio: u.bio,
    timezone: u.timezone,
    avatarUrl: u.avatar_url,
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
}

export async function getMyProfile(userId) {
  const user = await findPublicUserById(userId);
  if (!user) throw notFound('User not found.');

  const [teachingSkills, learningSkills, ratingSummary] = await Promise.all([
    getUserTeachingSkills(userId),
    getUserLearningSkills(userId),
    getUserRatingSummary(userId),
  ]);

  return {
    ...mapPublicUser(user),
    teachingSkills: teachingSkills.map((s) => ({
      skillId: s.skill_id,
      name: s.name,
      category: s.category,
      proficiencyLevel: s.proficiency_level,
      notes: s.notes,
    })),
    learningSkills: learningSkills.map((s) => ({
      skillId: s.skill_id,
      name: s.name,
      category: s.category,
      targetLevel: s.target_level,
      notes: s.notes,
    })),
    ratingSummary,
  };
}

export async function updateMyProfile(userId, fields) {
  const updated = await updateUserProfile(userId, fields);
  if (!updated) throw notFound('User not found.');
  return getMyProfile(userId);
}
