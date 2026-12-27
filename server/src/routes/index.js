import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authRateLimiter, sensitiveActionLimiter } from '../middleware/rateLimit.js';
import {
  availabilityCreateSchema,
  availabilityUpdateSchema,
  cancelSessionSchema,
  createConversationSchema,
  createMessageSchema,
  createReviewSchema,
  createSessionSchema,
  idParamSchema,
  learningSkillsSchema,
  listSessionsQuerySchema,
  loginSchema,
  paginationQuerySchema,
  registerSchema,
  teachingSkillsSchema,
  updateProfileSchema,
} from '../validators/schemas.js';
import * as ctrl from '../controllers/apiController.js';
import { checkDbHealth } from '../config/db.js';

const router = Router();

// Health check
router.get('/health', async (_req, res) => {
  try {
    const db = await checkDbHealth();
    res.status(200).json({
      success: true,
      data: { status: 'ok', database: 'connected', utcNow: db.utc_now },
    });
  } catch {
    res.status(503).json({
      success: false,
      error: { code: 'DB_UNAVAILABLE', message: 'Database connection check failed.' },
    });
  }
});

// Auth
router.post('/auth/register', authRateLimiter, validate(registerSchema), ctrl.register);
router.post('/auth/login', authRateLimiter, validate(loginSchema), ctrl.login);

// Profile & Dashboard
router.get('/users/me', requireAuth, ctrl.getMe);
router.patch('/users/me', requireAuth, validate(updateProfileSchema), ctrl.patchMe);
router.get('/dashboard', requireAuth, ctrl.getDashboard);

// Skills
router.get('/skills', ctrl.listSkills);
router.put('/users/me/teaching-skills', requireAuth, validate(teachingSkillsSchema), ctrl.putTeachingSkills);
router.put('/users/me/learning-skills', requireAuth, validate(learningSkillsSchema), ctrl.putLearningSkills);

// Availability
router.get('/availability/me', requireAuth, ctrl.listAvailability);
router.post('/availability', requireAuth, validate(availabilityCreateSchema), ctrl.createAvailability);
router.patch(
  '/availability/:id',
  requireAuth,
  validate(idParamSchema, 'params'),
  validate(availabilityUpdateSchema),
  ctrl.patchAvailability
);
router.delete(
  '/availability/:id',
  requireAuth,
  validate(idParamSchema, 'params'),
  ctrl.removeAvailability
);

// Matches
router.get('/matches', requireAuth, ctrl.listMatches);
router.get('/matches/:id', requireAuth, validate(idParamSchema, 'params'), ctrl.getMatch);

// Sessions
router.post('/sessions', requireAuth, sensitiveActionLimiter, validate(createSessionSchema), ctrl.createSession);
router.get('/sessions', requireAuth, validate(listSessionsQuerySchema, 'query'), ctrl.listSessions);
router.get('/sessions/:id', requireAuth, validate(idParamSchema, 'params'), ctrl.getSession);
router.patch(
  '/sessions/:id/accept',
  requireAuth,
  sensitiveActionLimiter,
  validate(idParamSchema, 'params'),
  ctrl.acceptSession
);
router.patch(
  '/sessions/:id/reject',
  requireAuth,
  sensitiveActionLimiter,
  validate(idParamSchema, 'params'),
  ctrl.rejectSession
);
router.patch(
  '/sessions/:id/cancel',
  requireAuth,
  sensitiveActionLimiter,
  validate(idParamSchema, 'params'),
  validate(cancelSessionSchema),
  ctrl.cancelSession
);
router.post(
  '/sessions/:id/complete',
  requireAuth,
  sensitiveActionLimiter,
  validate(idParamSchema, 'params'),
  ctrl.completeSession
);

// Wallet
router.get('/wallet', requireAuth, ctrl.getWallet);
router.get('/wallet/transactions', requireAuth, validate(paginationQuerySchema, 'query'), ctrl.getWalletTransactions);

// Reviews
router.post(
  '/sessions/:id/reviews',
  requireAuth,
  validate(idParamSchema, 'params'),
  validate(createReviewSchema),
  ctrl.createReview
);
router.get('/users/:id/reviews', requireAuth, validate(idParamSchema, 'params'), ctrl.getUserReviews);

// Conversations & Messages (Phase 11 optional real-time chat backed by MySQL)
router.get('/conversations', requireAuth, ctrl.listConversations);
router.post('/conversations', requireAuth, validate(createConversationSchema), ctrl.openConversation);
router.get(
  '/conversations/:id/messages',
  requireAuth,
  validate(idParamSchema, 'params'),
  validate(paginationQuerySchema, 'query'),
  ctrl.listConversationMessages
);
router.post(
  '/conversations/:id/messages',
  requireAuth,
  validate(idParamSchema, 'params'),
  validate(createMessageSchema),
  ctrl.postConversationMessage
);

export default router;
