import { forbidden, notFound } from '../utils/errors.js';
import { normalizePair, overlapMinutes, toIsoUtc } from '../utils/time.js';
import { findPublicUserById } from '../repositories/userRepository.js';
import { listUserAvailability } from '../repositories/availabilityRepository.js';
import { getUserRatingSummary } from '../repositories/reviewRepository.js';
import {
  findMatchById,
  findReciprocalCandidates,
  findSkillExchangeDetails,
  upsertMatchRecord,
} from '../repositories/matchRepository.js';

const LEVEL_RANK = {
  BEGINNER: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  EXPERT: 4,
};

function computeProficiencyFitPoints(iTeachThem, theyTeachMe) {
  const scoreDirection = (pairs) => {
    if (!pairs.length) return 0;
    let best = 0;
    for (const p of pairs) {
      const diff = (LEVEL_RANK[p.teacher_level] || 1) - (LEVEL_RANK[p.learner_target] || 1);
      // Full fit when teacher meets or exceeds learner's target level
      const fit = diff >= 0 ? 1 : diff === -1 ? 0.6 : 0.3;
      if (fit > best) best = fit;
    }
    return best;
  };
  const d1 = scoreDirection(iTeachThem);
  const d2 = scoreDirection(theyTeachMe);
  return Math.round(((d1 + d2) / 2) * 15);
}

function computeAvailabilityOverlap(myWindows, theirWindows) {
  let totalOverlapMinutes = 0;
  const overlappingSlots = [];

  for (const mine of myWindows) {
    const aStart = new Date(toIsoUtc(mine.start_time));
    const aEnd = new Date(toIsoUtc(mine.end_time));
    for (const theirs of theirWindows) {
      const bStart = new Date(toIsoUtc(theirs.start_time));
      const bEnd = new Date(toIsoUtc(theirs.end_time));
      const mins = overlapMinutes(aStart, aEnd, bStart, bEnd);
      if (mins > 0) {
        totalOverlapMinutes += mins;
        const slotStart = new Date(Math.max(aStart.getTime(), bStart.getTime()));
        const slotEnd = new Date(Math.min(aEnd.getTime(), bEnd.getTime()));
        overlappingSlots.push({
          startTime: slotStart.toISOString(),
          endTime: slotEnd.toISOString(),
          minutes: mins,
        });
      }
    }
  }

  // Cap at 120 overlapping minutes for full 25 points (deterministic MVP heuristic)
  const score = Math.min(25, Math.round((totalOverlapMinutes / 120) * 25));
  return { score, totalOverlapMinutes, overlappingSlots: overlappingSlots.slice(0, 6) };
}

function computeProfileCompletenessScore(userA, userB, windowsA, windowsB) {
  const userPoints = (u, w) => {
    let pts = 0;
    if (u.headline && u.headline.trim().length >= 5) pts += 1.5;
    if (u.bio && u.bio.trim().length >= 15) pts += 1.5;
    if (u.timezone && u.timezone.trim().length > 0) pts += 1;
    if (w.length > 0) pts += 1;
    return pts;
  };
  return Math.min(10, Math.round(userPoints(userA, windowsA) + userPoints(userB, windowsB)));
}

function parseReasonsJson(value) {
  if (!value) return [];
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return [];
    }
  }
  return value;
}

async function computeAndPersistMatch(currentUser, candidate) {
  const [userAId, userBId] = normalizePair(currentUser.id, candidate.id);
  const [exchange, myWindows, theirWindows, ratingSummary] = await Promise.all([
    findSkillExchangeDetails(currentUser.id, candidate.id),
    listUserAvailability(currentUser.id),
    listUserAvailability(candidate.id),
    getUserRatingSummary(candidate.id),
  ]);

  const skillScore = 50; // Guaranteed reciprocal skill match by findReciprocalCandidates
  const availability = computeAvailabilityOverlap(myWindows, theirWindows);
  const proficiencyScore = computeProficiencyFitPoints(exchange.iTeachThem, exchange.theyTeachMe);
  const profileScore = computeProfileCompletenessScore(currentUser, candidate, myWindows, theirWindows);
  const score = Math.min(100, skillScore + availability.score + proficiencyScore + profileScore);

  const iTeachNames = exchange.iTeachThem.map((s) => s.name).join(', ');
  const theyTeachNames = exchange.theyTeachMe.map((s) => s.name).join(', ');

  const reasons = [
    `Reciprocal match (+50): You can teach ${iTeachNames}, and ${candidate.name} can teach ${theyTeachNames}.`,
    availability.totalOverlapMinutes > 0
      ? `Availability overlap (+${availability.score}): ${availability.totalOverlapMinutes} overlapping minutes found.`
      : 'Availability overlap (+0): No overlapping availability windows yet — add windows to coordinate times.',
    `Proficiency fit (+${proficiencyScore}): Teacher proficiency compared against learner target levels in both directions.`,
    `Profile completeness (+${profileScore}): Headlines, bios, timezones, and open availability across both profiles.`,
  ];

  const row = await upsertMatchRecord({
    userAId,
    userBId,
    score,
    skillScore,
    availabilityScore: availability.score,
    proficiencyScore,
    profileScore,
    reasons,
  });

  return {
    id: row.id,
    score: row.score,
    breakdown: {
      skillScore: row.skill_score,
      availabilityScore: row.availability_score,
      proficiencyScore: row.proficiency_score,
      profileScore: row.profile_score,
    },
    reasons,
    overlapMinutes: availability.totalOverlapMinutes,
    overlappingSlots: availability.overlappingSlots,
    exchange: {
      youTeach: exchange.iTeachThem.map((s) => ({
        skillId: s.skill_id,
        name: s.name,
        category: s.category,
        teacherLevel: s.teacher_level,
        learnerTarget: s.learner_target,
      })),
      theyTeach: exchange.theyTeachMe.map((s) => ({
        skillId: s.skill_id,
        name: s.name,
        category: s.category,
        teacherLevel: s.teacher_level,
        learnerTarget: s.learner_target,
      })),
    },
    partner: {
      id: candidate.id,
      name: candidate.name,
      headline: candidate.headline,
      bio: candidate.bio,
      timezone: candidate.timezone,
      avatarUrl: candidate.avatar_url,
      ratingSummary,
    },
    computedAt: row.computed_at,
  };
}

export async function getMatchesForUser(currentUserId) {
  const currentUser = await findPublicUserById(currentUserId);
  if (!currentUser) throw notFound('User not found.');

  const candidates = await findReciprocalCandidates(currentUserId);
  const results = [];
  for (const candidate of candidates) {
    results.push(await computeAndPersistMatch(currentUser, candidate));
  }

  results.sort((a, b) => b.score - a.score || a.partner.id - b.partner.id);
  return results;
}

export async function getMatchDetails(currentUserId, matchId) {
  const match = await findMatchById(matchId);
  if (!match) throw notFound('Match not found.');

  // Strictly prevent IDOR: only the two users in the normalized pair may inspect this match
  if (match.user_a_id !== currentUserId && match.user_b_id !== currentUserId) {
    throw forbidden('You are not a participant in this match.');
  }

  const otherUserId = match.user_a_id === currentUserId ? match.user_b_id : match.user_a_id;
  const [currentUser, otherUser] = await Promise.all([
    findPublicUserById(currentUserId),
    findPublicUserById(otherUserId),
  ]);

  if (!otherUser) throw notFound('Matched user not found.');

  const [exchange, myWindows, theirWindows, ratingSummary] = await Promise.all([
    findSkillExchangeDetails(currentUserId, otherUserId),
    listUserAvailability(currentUserId),
    listUserAvailability(otherUserId),
    getUserRatingSummary(otherUserId),
  ]);

  const isReciprocal = exchange.iTeachThem.length > 0 && exchange.theyTeachMe.length > 0;
  if (isReciprocal) {
    return computeAndPersistMatch(currentUser, otherUser);
  }

  // Fallback if skills changed since match was computed
  const availability = computeAvailabilityOverlap(myWindows, theirWindows);
  return {
    id: match.id,
    score: match.score,
    isCurrentlyReciprocal: false,
    breakdown: {
      skillScore: match.skill_score,
      availabilityScore: match.availability_score,
      proficiencyScore: match.proficiency_score,
      profileScore: match.profile_score,
    },
    reasons: parseReasonsJson(match.reasons_json),
    overlapMinutes: availability.totalOverlapMinutes,
    overlappingSlots: availability.overlappingSlots,
    exchange: {
      youTeach: exchange.iTeachThem,
      theyTeach: exchange.theyTeachMe,
    },
    partner: {
      id: otherUser.id,
      name: otherUser.name,
      headline: otherUser.headline,
      bio: otherUser.bio,
      timezone: otherUser.timezone,
      avatarUrl: otherUser.avatar_url,
      ratingSummary,
    },
    computedAt: match.computed_at,
  };
}
