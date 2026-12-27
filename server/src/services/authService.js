import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { conflict, unauthorized } from '../utils/errors.js';
import { createUser, findPublicUserById, findUserByEmail } from '../repositories/userRepository.js';
import { createWallet, insertWalletTransaction } from '../repositories/walletRepository.js';

function signToken(user) {
  return jwt.sign({ email: user.email }, env.jwt.secret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: env.jwt.expiresIn,
  });
}

function formatUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    headline: u.headline,
    bio: u.bio,
    timezone: u.timezone,
    avatarUrl: u.avatar_url,
    createdAt: u.created_at,
  };
}

export async function registerUser({ name, email, password, timezone = 'UTC' }) {
  const existing = await findUserByEmail(email);
  if (existing) {
    throw conflict('An account with this email already exists.', 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds);

  // Create user, wallet, and opening ledger entry atomically in one transaction
  const userId = await withTransaction(async (conn) => {
    const newUserId = await createUser({ name, email, passwordHash, timezone }, conn);
    const walletId = await createWallet(conn, newUserId, env.initialCredits);

    if (env.initialCredits > 0) {
      await insertWalletTransaction(conn, {
        walletId,
        sessionId: null,
        txType: 'OPENING_GRANT',
        amount: env.initialCredits,
        balanceAfter: env.initialCredits,
        idempotencyKey: `user:${newUserId}:opening-grant`,
        description: `Welcome starter credit grant (${env.initialCredits} credits)`,
      });
    }
    return newUserId;
  });

  const user = await findPublicUserById(userId);
  const token = signToken(user);

  return {
    token,
    expiresIn: env.jwt.expiresIn,
    user: formatUser(user),
    walletBalance: env.initialCredits,
  };
}

export async function loginUser({ email, password }) {
  const user = await findUserByEmail(email);
  // Return identical error message whether email or password is wrong to avoid user enumeration
  if (!user) {
    throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const token = signToken(user);
  return {
    token,
    expiresIn: env.jwt.expiresIn,
    user: formatUser(user),
  };
}
