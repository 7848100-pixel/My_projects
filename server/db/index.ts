import { readFileSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

// The app talks to PostgreSQL only and never creates a local database file.
const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
if (!databaseUrl) {
  console.warn('[db] DATABASE_URL is not set — the PostgreSQL connection will fail');
}

// sslmode is handled here rather than by the driver so the server's root
// certificate can be supplied as well. "verify-full" checks the certificate
// chain and the host name; the CA comes from PG_CA_CERT or PGSSLROOTCERT, or
// from Node's own trust store when neither is set.
const stripSslMode = (url: string) => {
  const [base, query] = url.split('?');
  if (!query) return url;
  const params = new URLSearchParams(query);
  params.delete('sslmode');
  const rest = params.toString();
  return rest ? `${base}?${rest}` : base;
};

const sslMode = (process.env.PGSSLMODE ?? 'verify-full').toLowerCase();
const verify = sslMode === 'verify-full' || sslMode === 'verify-ca';
const caInline = process.env.PG_CA_CERT?.replace(/\\n/g, '\n');
const caPath = process.env.PGSSLROOTCERT;
const ca = caInline || (caPath ? readFileSync(caPath, 'utf8') : undefined);

export const pool = new Pool({
  connectionString: databaseUrl ? stripSslMode(databaseUrl) : undefined,
  ssl: sslMode === 'disable' ? false : { rejectUnauthorized: verify, ca },
  max: 5,
  idleTimeoutMillis: 30_000,
});

export const db = drizzle(pool, { schema });
