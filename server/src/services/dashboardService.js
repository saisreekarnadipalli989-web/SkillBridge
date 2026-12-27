import { getMyWallet, getMyWalletTransactions } from './walletService.js';
import { getMatchesForUser } from './matchingService.js';
import { listMySessions } from './sessionService.js';
import { getUserRatingSummary } from '../repositories/reviewRepository.js';

export async function getDashboardSummary(userId) {
  const [wallet, recentTransactions, matches, sessions, ratingSummary] = await Promise.all([
    getMyWallet(userId),
    getMyWalletTransactions(userId, { limit: 6, offset: 0 }),
    getMatchesForUser(userId),
    listMySessions(userId),
    getUserRatingSummary(userId),
  ]);

  return {
    wallet,
    ratingSummary,
    recommendedMatches: matches.slice(0, 4),
    pendingSessions: sessions.filter((s) => s.status === 'REQUESTED'),
    upcomingSessions: sessions.filter((s) => s.status === 'ACCEPTED'),
    completedSessions: sessions.filter((s) => s.status === 'COMPLETED').slice(-5).reverse(),
    recentTransactions,
  };
}
