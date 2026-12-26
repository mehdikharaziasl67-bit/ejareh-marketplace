import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env['SQL_HOST'];
const sqlDbName = process.env['SQL_DB_NAME'];
// Falls back to regular SQL_USER/SQL_PASSWORD so `npm run db:push` works
// with the same .env used by the server (local development).
const user = process.env['SQL_ADMIN_USER'] || process.env['SQL_USER'];
const password = process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'];

const databaseUrl = process.env['DATABASE_URL']?.trim() || '';
const hasValidDatabaseUrl =
  databaseUrl.startsWith('postgres://') || databaseUrl.startsWith('postgresql://');
const hasSqlVars = Boolean(sqlHost && sqlDbName && user && password);

if (!hasSqlVars && !hasValidDatabaseUrl) {
  throw new Error(
    'Set DATABASE_URL, or SQL_HOST/SQL_DB_NAME/SQL_USER/SQL_PASSWORD, in environment variables.'
  );
}

const sqlPort = Number(process.env['SQL_PORT']) || 5432;
const useSsl = process.env['SQL_SSL'] === 'true';
const sslOption = useSsl ? { rejectUnauthorized: false } : false;

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  // Non-null assertions are safe: the guard above throws unless either
  // hasSqlVars (all SQL_* present) or a valid DATABASE_URL is set.
  dbCredentials: hasSqlVars
    ? {
        host: sqlHost!,
        port: sqlPort,
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl: sslOption,
      }
    : { url: databaseUrl },
  verbose: true,
});
