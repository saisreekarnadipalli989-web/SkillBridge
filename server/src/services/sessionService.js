import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { parseUtcDate, toIsoUtc, toMySqlUtc } from '../utils/time.js';
import { lockUsersInOrder } from '../repositories/userRepository.js';
import { findSkillById, userTeachesSkill } from '../repositories/skillRepository.js';
import {
  createSession,
  findConflictingSessionsForParticipants,
  findSessionById,
  listSessionsForUser,
  lockSessionById,
  transitionSessionToAccepted,
  transitionSessionToCancelled,
  transitionSessionToCompleted,
  transitionSessionToRejected,
} from '../repositories/sessionRepository.js';
import {
  creditWallet,
  debitWalletConditional,
  findSettlementBySessionId,
  insertWalletTransaction,
  lockWalletsInOrder,
} from '../repositories/walletRepository.js';
import { findSessionReviews } from '../repositories/reviewRepository.js';

function mapSession(s) {
  return {
    id: s.id,
    teacherId: s.teacher_id,
    teacherName: s.teacher_name,
    teacherTimezone: s.teacher_timezone,
    learnerId: s.learner_id,
    learnerName: s.learner_name,
    learnerTimezone: s.learner_timezone,
    skillId: s.skill_id,
    skillName: s.skill_name,
    skillCategory: s.skill_category,
    requestedById: s.requested_by_id,
    startTime: toIsoUtc(s.start_time),
    endTime: toIsoUtc(s.end_time),
    credits: s.credits,
    status: s.status,
    notes: s.notes,
    cancelReason: s.cancel_reason,
    cancelledById: s.cancelled_by_id,
    acceptedAt: toIsoUtc(s.accepted_at),
    rejectedAt: toIsoUtc(s.rejected_at),
    cancelledAt: toIsoUtc(s.cancelled_at),
    completedAt: toIsoUtc(s.completed_at),
    createdAt: s.created_at,
    updatedAt: s.updated_at,
  };
}

function assertParticipant(session, userId) {
  if (session.teacher_id !== userId && session.learner_id !== userId) {
    throw forbidden('You are not a participant in this session.', 'SESSION_FORBIDDEN');
  }
}

/**
 * Creates a new session request inside a transaction.
 * Concurrency guarantee:
 *   1. Locks BOTH participants' `users` rows in strictly ascending ID order (`FOR UPDATE`).
 *      This serializes even empty-range inserts when two concurrent requests target the
 *      same teacher or learner from completely different pairs!
 *   2. Checks for overlapping REQUESTED/ACCEPTED sessions using a locking read (`FOR UPDATE`).
 *   3. Inserts the new REQUESTED session before releasing locks on COMMIT.
 */
export async function requestSession(currentUserId, payload) {
  const { teacherId, learnerId, skillId, startTime, endTime, credits, notes } = payload;

  if (teacherId === learnerId) {
    throw badRequest('Teacher and learner must be different users.');
  }
  if (currentUserId !== teacherId && currentUserId !== learnerId) {
    throw forbidden('You can only request sessions in which you are the teacher or learner.');
  }

  const start = parseUtcDate(startTime, 'startTime');
  const end = parseUtcDate(endTime, 'endTime');
  if (end.getTime() <= start.getTime()) {
    throw badRequest('End time must be after start time.', 'INVALID_TIME_RANGE');
  }

  const startSql = toMySqlUtc(start);
  const endSql = toMySqlUtc(end);

  const sessionId = await withTransaction(async (conn) => {
    // 1. Serialize all booking/accept operations for these two users in deadlock-safe order
    const lockedUsers = await lockUsersInOrder(conn, teacherId, learnerId);
    if (lockedUsers.length !== 2) {
      throw notFound('One or both participants do not exist.');
    }

    const skill = await findSkillById(skillId, conn);
    if (!skill) {
      throw notFound('Skill not found.');
    }

    const teaches = await userTeachesSkill(conn, teacherId, skillId);
    if (!teaches) {
      throw badRequest(
        `User ${teacherId} has not listed "${skill.name}" as a teaching skill.`,
        'SKILL_NOT_TAUGHT'
      );
    }

    // 2. Locking overlap check: existing_start < requested_end AND existing_end > requested_start
    const conflicts = await findConflictingSessionsForParticipants(conn, {
      userAId: teacherId,
      userBId: learnerId,
      startTime: startSql,
      endTime: endSql,
    });
    if (conflicts.length > 0) {
      throw conflict(
        'One of the participants already has a pending or accepted session overlapping this time slot.',
        'SLOT_CONFLICT',
        { conflictingSessionId: conflicts[0].id }
      );
    }

    // 3. Insert new session while holding locks
    return createSession(conn, {
      teacherId,
      learnerId,
      skillId,
      requestedById: currentUserId,
      startTime: startSql,
      endTime: endSql,
      credits,
      notes,
    });
  });

  const created = await findSessionById(sessionId);
  return mapSession(created);
}

export async function listMySessions(currentUserId, filters = {}) {
  const rows = await listSessionsForUser(currentUserId, filters);
  return rows.map(mapSession);
}

export async function getSessionDetails(currentUserId, sessionId) {
  const session = await findSessionById(sessionId);
  if (!session) throw notFound('Session not found.');
  assertParticipant(session, currentUserId);

  const [reviews, settlement] = await Promise.all([
    findSessionReviews(sessionId),
    session.status === 'COMPLETED' ? findSettlementBySessionId(sessionId) : Promise.resolve([]),
  ]);

  return {
    ...mapSession(session),
    reviews: reviews.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      reviewerId: r.reviewer_id,
      reviewerName: r.reviewer_name,
      revieweeId: r.reviewee_id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.created_at,
    })),
    settlement: settlement.map((tx) => ({
      id: tx.id,
      walletId: tx.wallet_id,
      txType: tx.tx_type,
      amount: tx.amount,
      balanceAfter: tx.balance_after,
      idempotencyKey: tx.idempotency_key,
      description: tx.description,
      createdAt: tx.created_at,
    })),
  };
}

export async function acceptSession(currentUserId, sessionId) {
  await withTransaction(async (conn) => {
    // Pre-read participant IDs so we ALWAYS acquire locks in strict order: users -> sessions.
    // This matches requestSession() and eliminates an AB-BA deadlock cycle between accept and book.
    const meta = await findSessionById(sessionId, conn);
    if (!meta) throw notFound('Session not found.');
    assertParticipant(meta, currentUserId);

    await lockUsersInOrder(conn, meta.teacher_id, meta.learner_id);

    const initial = await lockSessionById(conn, sessionId);
    if (!initial) throw notFound('Session not found.');
    assertParticipant(initial, currentUserId);

    if (initial.requested_by_id === currentUserId) {
      throw forbidden('Only the other participant can accept this session request.', 'SELF_ACCEPT_FORBIDDEN');
    }
    if (initial.status !== 'REQUESTED') {
      throw conflict(`Cannot accept a session in "${initial.status}" status.`, 'INVALID_STATE_TRANSITION');
    }

    const conflicts = await findConflictingSessionsForParticipants(conn, {
      userAId: initial.teacher_id,
      userBId: initial.learner_id,
      startTime: toMySqlUtc(toIsoUtc(initial.start_time)),
      endTime: toMySqlUtc(toIsoUtc(initial.end_time)),
      excludeSessionId: sessionId,
    });
    if (conflicts.length > 0) {
      throw conflict(
        'Cannot accept because one of the participants has an overlapping session.',
        'SLOT_CONFLICT',
        { conflictingSessionId: conflicts[0].id }
      );
    }

    const updatedRows = await transitionSessionToAccepted(conn, sessionId);
    if (updatedRows !== 1) {
      throw conflict('Session state changed concurrently. Please refresh.', 'INVALID_STATE_TRANSITION');
    }
  });

  const updated = await findSessionById(sessionId);
  return mapSession(updated);
}

export async function rejectSession(currentUserId, sessionId) {
  await withTransaction(async (conn) => {
    const session = await lockSessionById(conn, sessionId);
    if (!session) throw notFound('Session not found.');
    assertParticipant(session, currentUserId);

    if (session.requested_by_id === currentUserId) {
      throw forbidden('Use cancel to withdraw your own pending request.', 'SELF_REJECT_FORBIDDEN');
    }
    if (session.status !== 'REQUESTED') {
      throw conflict(`Cannot reject a session in "${session.status}" status.`, 'INVALID_STATE_TRANSITION');
    }

    const affected = await transitionSessionToRejected(conn, sessionId);
    if (affected !== 1) {
      throw conflict('Session could not be rejected due to a concurrent change.', 'INVALID_STATE_TRANSITION');
    }
  });

  const updated = await findSessionById(sessionId);
  return mapSession(updated);
}

/**
 * Cancellation policy (MVP — no escrow required because credits transfer ONLY on completion):
 *   - REQUESTED: either participant may cancel at any time.
 *   - ACCEPTED: either participant may cancel up to CANCEL_CUTOFF_HOURS (default 2h) before start_time.
 *   - COMPLETED / REJECTED / CANCELLED: cannot be cancelled again.
 */
export async function cancelSession(currentUserId, sessionId, reason) {
  await withTransaction(async (conn) => {
    const session = await lockSessionById(conn, sessionId);
    if (!session) throw notFound('Session not found.');
    assertParticipant(session, currentUserId);

    if (session.status !== 'REQUESTED' && session.status !== 'ACCEPTED') {
      throw conflict(`Cannot cancel a session in "${session.status}" status.`, 'INVALID_STATE_TRANSITION');
    }

    if (session.status === 'ACCEPTED') {
      const startMs = new Date(toIsoUtc(session.start_time)).getTime();
      const cutoffMs = env.cancelCutoffHours * 60 * 60 * 1000;
      if (startMs - Date.now() < cutoffMs) {
        throw conflict(
          `Accepted sessions can only be cancelled at least ${env.cancelCutoffHours} hours before start time.`,
          'CANCEL_CUTOFF_PASSED'
        );
      }
    }

    const affected = await transitionSessionToCancelled(conn, sessionId, currentUserId, reason);
    if (affected !== 1) {
      throw conflict('Session could not be cancelled due to a concurrent state change.', 'INVALID_STATE_TRANSITION');
    }
  });

  const updated = await findSessionById(sessionId);
  return mapSession(updated);
}

/**
 * Completes an ACCEPTED session and transfers time credits atomically.
 *
 * Concurrency & idempotency invariants:
 *   1. Locks the session row (`FOR UPDATE`).
 *   2. If already COMPLETED, returns the existing settlement idempotently (no double transfer!).
 *   3. Locks BOTH wallets in strictly ascending `user_id` order (`FOR UPDATE`) to avoid AB-BA deadlocks.
 *   4. Verifies learner has sufficient balance; fails cleanly with 409 and full ROLLBACK otherwise.
 *   5. Uses conditional UPDATEs and checks `affectedRows === 1` on session, learner wallet, and teacher wallet.
 *   6. Inserts TWO immutable ledger entries with UNIQUE idempotency keys:
 *      `session:${id}:debit` and `session:${id}:credit`.
 *   7. Any failure triggers automatic ROLLBACK inside `withTransaction`.
 */
export async function completeAndSettleSession(currentUserId, sessionId, internalOptions = {}) {
  const outcome = await withTransaction(async (conn) => {
    const session = await lockSessionById(conn, sessionId);
    if (!session) throw notFound('Session not found.');
    assertParticipant(session, currentUserId);

    // Idempotent retry path: already settled once, return success without transferring again
    if (session.status === 'COMPLETED') {
      return { alreadyCompleted: true };
    }

    if (session.status !== 'ACCEPTED') {
      throw conflict(
        `Only ACCEPTED sessions can be completed. Current status is "${session.status}".`,
        'INVALID_STATE_TRANSITION'
      );
    }

    // Lock both wallets in ascending user_id order to prevent AB-BA deadlocks
    const lockedWallets = await lockWalletsInOrder(conn, session.learner_id, session.teacher_id);
    const learnerWallet = lockedWallets.find((w) => w.user_id === session.learner_id);
    const teacherWallet = lockedWallets.find((w) => w.user_id === session.teacher_id);

    if (!learnerWallet || !teacherWallet) {
      throw conflict('Participant wallet is missing; settlement aborted.', 'WALLET_MISSING');
    }

    if (learnerWallet.balance < session.credits) {
      throw conflict(
        `Learner has insufficient credits (${learnerWallet.balance} available, ${session.credits} required).`,
        'INSUFFICIENT_CREDITS'
      );
    }

    // Step A: Transition session state atomically
    const sessionAffected = await transitionSessionToCompleted(conn, sessionId);
    if (sessionAffected !== 1) {
      throw conflict('Session state changed concurrently.', 'INVALID_STATE_TRANSITION');
    }

    // Step B: Debit learner wallet conditionally (balance >= credits)
    const debitAffected = await debitWalletConditional(conn, learnerWallet.id, session.credits);
    if (debitAffected !== 1) {
      throw conflict('Insufficient credits during atomic debit.', 'INSUFFICIENT_CREDITS');
    }

    // Optional internal test hook to verify full DB rollback on mid-transaction failure
    // (never reachable from HTTP controllers).
    if (typeof internalOptions.afterDebitHook === 'function') {
      await internalOptions.afterDebitHook(conn);
    }

    // Step C: Credit teacher wallet
    const creditAffected = await creditWallet(conn, teacherWallet.id, session.credits);
    if (creditAffected !== 1) {
      throw new Error('Failed to credit teacher wallet.');
    }

    const learnerBalanceAfter = learnerWallet.balance - session.credits;
    const teacherBalanceAfter = teacherWallet.balance + session.credits;

    // Step D: Write immutable ledger entries (unique idempotency_key enforces DB-level uniqueness)
    await insertWalletTransaction(conn, {
      walletId: learnerWallet.id,
      sessionId,
      txType: 'SESSION_DEBIT',
      amount: -session.credits,
      balanceAfter: learnerBalanceAfter,
      idempotencyKey: `session:${sessionId}:debit`,
      description: `Session #${sessionId} completed (learner debit: ${session.credits} credits)`,
    });

    await insertWalletTransaction(conn, {
      walletId: teacherWallet.id,
      sessionId,
      txType: 'SESSION_CREDIT',
      amount: session.credits,
      balanceAfter: teacherBalanceAfter,
      idempotencyKey: `session:${sessionId}:credit`,
      description: `Session #${sessionId} completed (teacher credit: ${session.credits} credits)`,
    });

    return { alreadyCompleted: false };
  });

  const [session, settlement] = await Promise.all([
    findSessionById(sessionId),
    findSettlementBySessionId(sessionId),
  ]);

  return {
    alreadyCompleted: outcome.alreadyCompleted,
    session: mapSession(session),
    settlement: settlement.map((tx) => ({
      id: tx.id,
      walletId: tx.wallet_id,
      txType: tx.tx_type,
      amount: tx.amount,
      balanceAfter: tx.balance_after,
      idempotencyKey: tx.idempotency_key,
      description: tx.description,
      createdAt: tx.created_at,
    })),
  };
}
