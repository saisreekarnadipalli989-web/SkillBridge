import { query } from '../config/db.js';

export async function createReview({ sessionId, reviewerId, revieweeId, rating, comment }) {
  const res = await query(
    `INSERT INTO reviews (session_id, reviewer_id, reviewee_id, rating, comment)
     VALUES (?, ?, ?, ?, ?)`,
    [sessionId, reviewerId, revieweeId, rating, comment || null]
  );
  const rows = await query(
    `SELECT r.*, u.name AS reviewer_name, sk.name AS skill_name
     FROM reviews r
     INNER JOIN users u ON u.id = r.reviewer_id
     INNER JOIN sessions s ON s.id = r.session_id
     INNER JOIN skills sk ON sk.id = s.skill_id
     WHERE r.id = ?`,
    [res.insertId]
  );
  return rows[0];
}

export async function listReviewsForUser(revieweeId) {
  return query(
    `SELECT r.id, r.session_id, r.reviewer_id, r.reviewee_id, r.rating, r.comment, r.created_at,
            u.name AS reviewer_name,
            sk.name AS skill_name
     FROM reviews r
     INNER JOIN users u ON u.id = r.reviewer_id
     INNER JOIN sessions s ON s.id = r.session_id
     INNER JOIN skills sk ON sk.id = s.skill_id
     WHERE r.reviewee_id = ?
     ORDER BY r.created_at DESC, r.id DESC`,
    [revieweeId]
  );
}

export async function getUserRatingSummary(revieweeId) {
  const rows = await query(
    `SELECT
       COUNT(*) AS review_count,
       COALESCE(ROUND(AVG(rating), 2), 0) AS average_rating
     FROM reviews
     WHERE reviewee_id = ?`,
    [revieweeId]
  );
  return {
    reviewCount: Number(rows[0].review_count),
    averageRating: Number(rows[0].average_rating),
  };
}

export async function findSessionReviews(sessionId) {
  return query(
    `SELECT r.id, r.session_id, r.reviewer_id, r.reviewee_id, r.rating, r.comment, r.created_at,
            u.name AS reviewer_name
     FROM reviews r
     INNER JOIN users u ON u.id = r.reviewer_id
     WHERE r.session_id = ?
     ORDER BY r.created_at ASC`,
    [sessionId]
  );
}
