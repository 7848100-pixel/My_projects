import { readFileSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// The server requires TLS with a verified chain, so the root certificate is
// passed to drizzle-kit exactly as server/db/index.ts does.
const caPath = process.env.PGSSLROOTCERT;
const ca = caPath ? readFileSync(caPath, 'utf8') : undefined;

export default defineConfig({
  schema: './server/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
    ssl: { rejectUnauthorized: true, ca },
  },
});
