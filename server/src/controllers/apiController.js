import { asyncHandler } from '../utils/asyncHandler.js';
import * as authService from '../services/authService.js';
import * as profileService from '../services/profileService.js';
import * as skillService from '../services/skillService.js';
import * as availabilityService from '../services/availabilityService.js';
import * as matchingService from '../services/matchingService.js';
import * as sessionService from '../services/sessionService.js';
import * as walletService from '../services/walletService.js';
import * as reviewService from '../services/reviewService.js';
import * as dashboardService from '../services/dashboardService.js';
import * as chatService from '../services/chatService.js';

// Auth
export const register = asyncHandler(async (req, res) => {
  const data = await authService.registerUser(req.body);
  res.status(201).json({ success: true, data });
});

export const login = asyncHandler(async (req, res) => {
  const data = await authService.loginUser(req.body);
  res.status(200).json({ success: true, data });
});

// Profile
export const getMe = asyncHandler(async (req, res) => {
  const data = await profileService.getMyProfile(req.user.id);
  res.status(200).json({ success: true, data });
});

export const patchMe = asyncHandler(async (req, res) => {
  const data = await profileService.updateMyProfile(req.user.id, req.body);
  res.status(200).json({ success: true, data });
});

// Dashboard
export const getDashboard = asyncHandler(async (req, res) => {
  const data = await dashboardService.getDashboardSummary(req.user.id);
  res.status(200).json({ success: true, data });
});

// Skills
export const listSkills = asyncHandler(async (req, res) => {
  const data = await skillService.getSkillsCatalog({ category: req.query.category });
  res.status(200).json({ success: true, data });
});

export const putTeachingSkills = asyncHandler(async (req, res) => {
  const data = await skillService.setTeachingSkills(req.user.id, req.body.skills);
  res.status(200).json({ success: true, data });
});

export const putLearningSkills = asyncHandler(async (req, res) => {
  const data = await skillService.setLearningSkills(req.user.id, req.body.skills);
  res.status(200).json({ success: true, data });
});

// Availability
export const listAvailability = asyncHandler(async (req, res) => {
  const data = await availabilityService.getMyAvailability(req.user.id);
  res.status(200).json({ success: true, data });
});

export const createAvailability = asyncHandler(async (req, res) => {
  const data = await availabilityService.addAvailability(req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const patchAvailability = asyncHandler(async (req, res) => {
  const data = await availabilityService.editAvailability(req.user.id, req.params.id, req.body);
  res.status(200).json({ success: true, data });
});

export const removeAvailability = asyncHandler(async (req, res) => {
  const data = await availabilityService.removeAvailability(req.user.id, req.params.id);
  res.status(200).json({ success: true, data });
});

// Matches
export const listMatches = asyncHandler(async (req, res) => {
  const data = await matchingService.getMatchesForUser(req.user.id);
  res.status(200).json({ success: true, data });
});

export const getMatch = asyncHandler(async (req, res) => {
  const data = await matchingService.getMatchDetails(req.user.id, req.params.id);
  res.status(200).json({ success: true, data });
});

// Sessions
export const createSession = asyncHandler(async (req, res) => {
  const data = await sessionService.requestSession(req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const listSessions = asyncHandler(async (req, res) => {
  const data = await sessionService.listMySessions(req.user.id, req.query);
  res.status(200).json({ success: true, data });
});

export const getSession = asyncHandler(async (req, res) => {
  const data = await sessionService.getSessionDetails(req.user.id, req.params.id);
  res.status(200).json({ success: true, data });
});

export const acceptSession = asyncHandler(async (req, res) => {
  const data = await sessionService.acceptSession(req.user.id, req.params.id);
  res.status(200).json({ success: true, data });
});

export const rejectSession = asyncHandler(async (req, res) => {
  const data = await sessionService.rejectSession(req.user.id, req.params.id);
  res.status(200).json({ success: true, data });
});

export const cancelSession = asyncHandler(async (req, res) => {
  const data = await sessionService.cancelSession(req.user.id, req.params.id, req.body?.reason);
  res.status(200).json({ success: true, data });
});

export const completeSession = asyncHandler(async (req, res) => {
  const data = await sessionService.completeAndSettleSession(req.user.id, req.params.id);
  res.status(200).json({ success: true, data });
});

// Wallet
export const getWallet = asyncHandler(async (req, res) => {
  const data = await walletService.getMyWallet(req.user.id);
  res.status(200).json({ success: true, data });
});

export const getWalletTransactions = asyncHandler(async (req, res) => {
  const data = await walletService.getMyWalletTransactions(req.user.id, req.query);
  res.status(200).json({ success: true, data });
});

// Reviews
export const createReview = asyncHandler(async (req, res) => {
  const data = await reviewService.submitReview(req.user.id, req.params.id, req.body);
  res.status(201).json({ success: true, data });
});

export const getUserReviews = asyncHandler(async (req, res) => {
  const data = await reviewService.getUserReviews(req.params.id);
  res.status(200).json({ success: true, data });
});

// Conversations & Messages (Phase 11 optional chat)
export const listConversations = asyncHandler(async (req, res) => {
  const data = await chatService.getMyConversations(req.user.id);
  res.status(200).json({ success: true, data });
});

export const openConversation = asyncHandler(async (req, res) => {
  const data = await chatService.getOrCreateConversation(req.user.id, req.body.otherUserId);
  res.status(201).json({ success: true, data });
});

export const listConversationMessages = asyncHandler(async (req, res) => {
  const data = await chatService.getConversationMessages(req.user.id, req.params.id, req.query);
  res.status(200).json({ success: true, data });
});

export const postConversationMessage = asyncHandler(async (req, res) => {
  const message = await chatService.sendMessageToConversation(req.user.id, req.params.id, req.body.body);
  const io = req.app.locals.io;
  if (io) {
    io.to(`conversation:${req.params.id}`).emit('message:new', message);
  }
  res.status(201).json({ success: true, data: message });
});
