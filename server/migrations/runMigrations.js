import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../src/config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Runs all .sql migration files in lexical order and records applied filenames
 * in schema_migrations so re-running migrations is safe and idempotent.
 */
export async function runMigrations({ database = env.db.database, verbose = true } = {}) {
  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database,
    timezone: 'Z',
    multipleStatements: true,
    allowPublicKeyRetrieval: !env.isProd,
  });

  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_schema_migrations_filename (filename)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [appliedRows] = await conn.query('SELECT filename FROM schema_migrations');
    const appliedSet = new Set(appliedRows.map((r) => r.filename));

    const entries = await fs.readdir(__dirname);
    const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();

    for (const filename of sqlFiles) {
      if (appliedSet.has(filename)) {
        if (verbose) console.log(`[migrate] Skipping already applied: ${filename}`);
        continue;
      }

      const sql = await fs.readFile(path.join(__dirname, filename), 'utf8');
      if (verbose) console.log(`[migrate] Applying: ${filename}`);
      await conn.query(sql);
      await conn.execute('INSERT INTO schema_migrations (filename) VALUES (?)', [filename]);
    }

    if (verbose) console.log(`[migrate] Done on database "${database}".`);
  } finally {
    await conn.end();
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  runMigrations().catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exit(1);
  });
}
