import { notFound } from '../utils/errors.js';
import {
  findWalletByUserId,
  getWalletLedgerSum,
  listWalletTransactions,
} from '../repositories/walletRepository.js';

export async function getMyWallet(userId) {
  const wallet = await findWalletByUserId(userId);
  if (!wallet) throw notFound('Wallet not found.');

  const audit = await getWalletLedgerSum(wallet.id);
  const ledgerSum = Number(audit.ledger_sum);

  return {
    id: wallet.id,
    userId: wallet.user_id,
    balance: wallet.balance,
    ledgerSum,
    isReconciled: wallet.balance === ledgerSum,
    transactionCount: Number(audit.tx_count),
    updatedAt: wallet.updated_at,
  };
}

export async function getMyWalletTransactions(userId, { limit = 50, offset = 0 } = {}) {
  const wallet = await findWalletByUserId(userId);
  if (!wallet) throw notFound('Wallet not found.');

  const rows = await listWalletTransactions(wallet.id, { limit, offset });
  return rows.map((tx) => ({
    id: tx.id,
    walletId: tx.wallet_id,
    sessionId: tx.session_id,
    txType: tx.tx_type,
    amount: tx.amount,
    balanceAfter: tx.balance_after,
    idempotencyKey: tx.idempotency_key,
    description: tx.description,
    createdAt: tx.created_at,
  }));
}
