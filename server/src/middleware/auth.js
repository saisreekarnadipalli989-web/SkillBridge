import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { unauthorized } from '../utils/errors.js';

/**
 * Verifies the Bearer JWT signature and expiration.
 * Identity is ALWAYS taken from the verified token payload (req.user.id),
 * never from a user_id field sent in the request body or query string.
 */
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(unauthorized('Missing or malformed Authorization header.', 'AUTH_MISSING'));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(unauthorized('Missing bearer token.', 'AUTH_MISSING'));
  }

  try {
    const payload = jwt.verify(token, env.jwt.secret, { algorithms: ['HS256'] });
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      return next(unauthorized('Invalid token subject.', 'AUTH_INVALID'));
    }
    req.user = { id: userId, email: payload.email };
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(unauthorized('Session token has expired. Please log in again.', 'AUTH_EXPIRED'));
    }
    return next(unauthorized('Invalid authentication token.', 'AUTH_INVALID'));
  }
}

export function verifySocketToken(token) {
  if (!token || typeof token !== 'string') {
    throw unauthorized('Missing socket authentication token.', 'AUTH_MISSING');
  }
  const payload = jwt.verify(token, env.jwt.secret, { algorithms: ['HS256'] });
  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw unauthorized('Invalid socket token subject.', 'AUTH_INVALID');
  }
  return { id: userId, email: payload.email };
}
