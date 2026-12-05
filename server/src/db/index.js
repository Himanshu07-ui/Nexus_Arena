import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const { Pool } = pg;

let pool = null;
let pglite = null;
let dbMode = 'unknown';

export async function initDb() {
  if (pool || pglite) return;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  const forcePglite = process.env.USE_PGLITE === 'true' || !databaseUrl;

  if (!forcePglite && databaseUrl) {
    pool = new Pool({ connectionString: databaseUrl });
    await pool.query('SELECT 1');
    dbMode = 'postgresql';
    return;
  }

  const dataDir = process.env.PGLITE_DATA_DIR
    ? path.resolve(__dirname, '../../', process.env.PGLITE_DATA_DIR)
    : path.resolve(__dirname, '../../storage/pgdata');
  fs.mkdirSync(dataDir, { recursive: true });
  pglite = new PGlite(dataDir);
  await pglite.waitReady;
  dbMode = 'pglite';
}

export function getDbMode() {
  return dbMode;
}

export async function query(text, params = []) {
  await initDb();
  if (pool) {
    return pool.query(text, params);
  }
  return pglite.query(text, params);
}

export async function exec(sql) {
  await initDb();
  if (pool) {
    return pool.query(sql);
  }
  return pglite.exec(sql);
}

export async function withTransaction(fn) {
  await initDb();
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn({
        query: (text, params = []) => client.query(text, params),
      });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  return pglite.transaction(async (tx) => {
    return fn({
      query: (text, params = []) => tx.query(text, params),
    });
  });
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (pglite) {
    await pglite.close();
    pglite = null;
  }
}
