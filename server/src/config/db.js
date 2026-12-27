import mysql from 'mysql2/promise';
import { env } from './env.js';

let pool = null;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      waitForConnections: true,
      connectionLimit: env.db.connectionLimit,
      queueLimit: 0,
      timezone: 'Z',
      dateStrings: false,
      multipleStatements: false,
      // In local dev without TLS, MySQL 8 caching_sha2_password requires public key retrieval.
      // In production, disable this and configure TLS (`ssl`) instead.
      allowPublicKeyRetrieval: !env.isProd,
    });
  }
  return pool;
}

export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

/**
 * Executes a callback inside a dedicated MySQL transaction.
 * Automatically commits on success and rolls back on any thrown error.
 */
export async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Preserve the original error if rollback itself fails (e.g. lost connection)
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function checkDbHealth() {
  const [rows] = await getPool().execute('SELECT 1 AS ok, UTC_TIMESTAMP() AS utc_now');
  return rows[0];
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
