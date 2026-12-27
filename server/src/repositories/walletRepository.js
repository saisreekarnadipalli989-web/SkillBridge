import { query } from '../config/db.js';

export async function createWallet(conn, userId, initialBalance) {
  const [res] = await conn.execute(
    'INSERT INTO wallets (user_id, balance) VALUES (?, ?)',
    [userId, initialBalance]
  );
  return res.insertId;
}

export async function findWalletByUserId(userId) {
  const rows = await query(
    'SELECT id, user_id, balance, created_at, updated_at FROM wallets WHERE user_id = ?',
    [userId]
  );
  return rows[0] || null;
}

/**
 * Locks both wallets in strictly ascending user_id order to prevent AB-BA deadlocks
 * when two users simultaneously complete reciprocal sessions against each other.
 */
export async function lockWalletsInOrder(conn, userIdA, userIdB) {
  const first = Math.min(Number(userIdA), Number(userIdB));
  const second = Math.max(Number(userIdA), Number(userIdB));
  const [rows] = await conn.execute(
    `SELECT id, user_id, balance
     FROM wallets
     WHERE user_id IN (?, ?)
     ORDER BY user_id ASC
     FOR UPDATE`,
    [first, second]
  );
  return rows;
}

export async function debitWalletConditional(conn, walletId, amount) {
  const [res] = await conn.execute(
    'UPDATE wallets SET balance = balance - ? WHERE id = ? AND balance >= ?',
    [amount, walletId, amount]
  );
  return res.affectedRows;
}

export async function creditWallet(conn, walletId, amount) {
  const [res] = await conn.execute(
    'UPDATE wallets SET balance = balance + ? WHERE id = ?',
    [amount, walletId]
  );
  return res.affectedRows;
}

export async function insertWalletTransaction(
  conn,
  { walletId, sessionId = null, txType, amount, balanceAfter, idempotencyKey, description }
) {
  const [res] = await conn.execute(
    `INSERT INTO wallet_transactions
       (wallet_id, session_id, tx_type, amount, balance_after, idempotency_key, description)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [walletId, sessionId, txType, amount, balanceAfter, idempotencyKey, description]
  );
  return res.insertId;
}

export async function listWalletTransactions(walletId, { limit = 50, offset = 0 } = {}) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  // MySQL prepared statements require numeric literal or integer binding for LIMIT/OFFSET in some configs
  return query(
    `SELECT id, wallet_id, session_id, tx_type, amount, balance_after, idempotency_key, description, created_at
     FROM wallet_transactions
     WHERE wallet_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    [walletId]
  );
}

export async function getWalletLedgerSum(walletId) {
  const rows = await query(
    'SELECT COALESCE(SUM(amount), 0) AS ledger_sum, COUNT(*) AS tx_count FROM wallet_transactions WHERE wallet_id = ?',
    [walletId]
  );
  return rows[0];
}

export async function findSettlementBySessionId(sessionId) {
  return query(
    `SELECT id, wallet_id, session_id, tx_type, amount, balance_after, idempotency_key, description, created_at
     FROM wallet_transactions
     WHERE session_id = ?
     ORDER BY id ASC`,
    [sessionId]
  );
}
