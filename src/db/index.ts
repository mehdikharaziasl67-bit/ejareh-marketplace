import dotenv from 'dotenv';
// Load .env BEFORE the pool is created at module scope. ESM evaluates all
// imports first, so calling dotenv.config() only in server.ts would be too
// late — config() here guarantees SQL_* vars exist for every entry point
// (server, seed scripts, drizzle). Existing env vars are never overridden.
dotenv.config();

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const rawDatabaseUrl = process.env['DATABASE_URL']?.trim() || '';
    const hasValidDatabaseUrl =
      rawDatabaseUrl.startsWith('postgres://') || rawDatabaseUrl.startsWith('postgresql://');
    const useSsl = process.env['SQL_SSL'] === 'true';
    const sslOption = useSsl ? { rejectUnauthorized: false } : undefined;

    if (hasValidDatabaseUrl) {
      global._postgresPool = new Pool({
        connectionString: rawDatabaseUrl,
        options: '-c timezone=UTC',
        ...(sslOption ? { ssl: sslOption } : {}),
        max: 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10_000,
      });
    } else {
      const rawPort = process.env['SQL_PORT'];
      const parsedPort = rawPort ? Number(rawPort) : undefined;
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        options: '-c timezone=UTC',
        ...(parsedPort && Number.isInteger(parsedPort) && parsedPort > 0 ? { port: parsedPort } : {}),
        ...(sslOption ? { ssl: sslOption } : {}),
        max: 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10_000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
