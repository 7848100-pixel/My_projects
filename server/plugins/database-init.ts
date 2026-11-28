import { databaseReady } from '~~/server/utils/db-init';

// Creates the PostgreSQL schema and, on the first start, moves the exported
// SQLite rows over. Every other startup task awaits the same promise.
export default defineNitroPlugin(async () => {
  await databaseReady();
});
