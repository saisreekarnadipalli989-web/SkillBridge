import { conflict, forbidden, notFound } from '../utils/errors.js';
import { findSessionById } from '../repositories/sessionRepository.js';
import { findPublicUserById } from '../repositories/userRepository.js';
import {
  createReview,
  getUserRatingSummary,
  listReviewsForUser,
} from '../repositories/reviewRepository.js';

export async function submitReview(currentUserId, sessionId, { rating, comment }) {
  const session = await findSessionById(sessionId);
  if (!session) throw notFound('Session not found.');

  if (session.teacher_id !== currentUserId && session.learner_id !== currentUserId) {
    throw forbidden('Only participants of this session can leave a review.');
  }

  if (session.status !== 'COMPLETED') {
    throw conflict('Reviews can only be submitted after a session is completed.', 'SESSION_NOT_COMPLETED');
  }

  const revieweeId = session.teacher_id === currentUserId ? session.learner_id : session.teacher_id;

  try {
    const created = await createReview({
      sessionId,
      reviewerId: currentUserId,
      revieweeId,
      rating,
      comment,
    });
    return {
      id: created.id,
      sessionId: created.session_id,
      reviewerId: created.reviewer_id,
      reviewerName: created.reviewer_name,
      revieweeId: created.reviewee_id,
      skillName: created.skill_name,
      rating: created.rating,
      comment: created.comment,
      createdAt: created.created_at,
    };
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      throw conflict('You have already submitted a review for this session.', 'REVIEW_ALREADY_EXISTS');
    }
    throw err;
  }
}

export async function getUserReviews(targetUserId) {
  const user = await findPublicUserById(targetUserId);
  if (!user) throw notFound('User not found.');

  const [reviews, summary] = await Promise.all([
    listReviewsForUser(targetUserId),
    getUserRatingSummary(targetUserId),
  ]);

  return {
    user: {
      id: user.id,
      name: user.name,
      headline: user.headline,
      timezone: user.timezone,
    },
    summary,
    reviews: reviews.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      reviewerId: r.reviewer_id,
      reviewerName: r.reviewer_name,
      revieweeId: r.reviewee_id,
      skillName: r.skill_name,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.created_at,
    })),
  };
}
