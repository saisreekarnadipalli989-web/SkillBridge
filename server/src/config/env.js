import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 16) {
  if (nodeEnv === 'production') {
    throw new Error('JWT_SECRET must be set to a strong string (at least 16 characters) in production.');
  }
}

export const env = {
  port: Number(process.env.PORT || 5001),
  nodeEnv,
  isProd: nodeEnv === 'production',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'skillbridge_user',
    password: process.env.DB_PASSWORD || '',
    database:
      nodeEnv === 'test'
        ? process.env.DB_TEST_NAME || 'skillbridge_test'
        : process.env.DB_NAME || 'skillbridge',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  },
  jwt: {
    secret: jwtSecret || 'fallback_dev_only_secret_do_not_use_in_prod_1234',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS || 10),
  initialCredits: Number(process.env.INITIAL_CREDITS || 120),
  cancelCutoffHours: Number(process.env.CANCEL_CUTOFF_HOURS || 2),
};
