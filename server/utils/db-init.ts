import dump from '~~/server/db/import/sqlite-dump.json';
import { pool } from '~~/server/db';

// Everything that must happen before the first query: create the tables and, on
// the very first start, move the rows exported from the old SQLite file into
// PostgreSQL. Both run once per process; every plugin that touches the database
// awaits the same promise, so the order can never race.
type Row = Record<string, unknown>;

// Mirrors server/db/schema.ts; `drizzle-kit push` / `generate` remain the
// canonical way to evolve the schema.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS "users" (
    "id" serial PRIMARY KEY NOT NULL,
    "username" text NOT NULL,
    "password_hash" text NOT NULL,
    "role" text DEFAULT 'member' NOT NULL,
    "created_at" text NOT NULL,
    CONSTRAINT "users_username_unique" UNIQUE("username")
  )`,
  `CREATE TABLE IF NOT EXISTS "products" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" text NOT NULL,
    "name" text NOT NULL,
    "margin" double precision DEFAULT 0 NOT NULL,
    "annual_demand" double precision DEFAULT 0 NOT NULL,
    "max_demand" double precision DEFAULT 0 NOT NULL,
    "orders" text DEFAULT '{}' NOT NULL,
    "inclusion" text DEFAULT '{}' NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "products_key_unique" UNIQUE("key")
  )`,
  `CREATE TABLE IF NOT EXISTS "resources" (
    "id" serial PRIMARY KEY NOT NULL,
    "kind" text NOT NULL,
    "name" text NOT NULL,
    "area" text DEFAULT '' NOT NULL,
    "capacity" double precision DEFAULT 0 NOT NULL,
    "setup_time" double precision DEFAULT 0 NOT NULL,
    "load_limit" double precision DEFAULT 100 NOT NULL,
    "unit" text DEFAULT 'min' NOT NULL,
    "note" text DEFAULT '' NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "components" (
    "id" serial PRIMARY KEY NOT NULL,
    "designation" text,
    "name" text NOT NULL,
    "min_batch" double precision DEFAULT 1 NOT NULL,
    "min_batch_applies" boolean DEFAULT false NOT NULL,
    "times" text DEFAULT '{}' NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "scenarios" (
    "id" serial PRIMARY KEY NOT NULL,
    "created_at" text NOT NULL,
    "quantities" text DEFAULT '{}' NOT NULL,
    "total_margin" double precision DEFAULT 0 NOT NULL,
    "total_units" double precision DEFAULT 0 NOT NULL
  )`,
];

const COLUMNS: Record<string, string[]> = {
  products: ['id', 'key', 'name', 'margin', 'annual_demand', 'max_demand', 'orders', 'inclusion', 'sort_order'],
  resources: ['id', 'kind', 'name', 'area', 'capacity', 'setup_time', 'load_limit', 'unit', 'note', 'sort_order'],
  components: ['id', 'designation', 'name', 'min_batch', 'min_batch_applies', 'times'],
  scenarios: ['id', 'created_at', 'quantities', 'total_margin', 'total_units'],
};

// Columns added after the first release; they are applied to existing tables.
const UPGRADES = [
  `ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "annual_demand" double precision DEFAULT 0 NOT NULL`,
  `ALTER TABLE "resources" ADD COLUMN IF NOT EXISTS "load_limit" double precision DEFAULT 100 NOT NULL`,
  // The yearly demand of the existing rows is their monthly maximum times twelve.
  `UPDATE "products" SET "annual_demand" = "max_demand" * 12 WHERE "annual_demand" = 0 AND "max_demand" > 0`,
];

const isEmpty = async (table: string) => {
  const { rows } = await pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM "${table}"`);
  return rows[0]?.n === 0;
};

// Every table that is still empty receives the exported rows with their
// original ids, so inclusion matrices and saved scenarios keep their links.
const restoreDump = async () => {
  const source = dump as Record<string, Row[]>;
  let inserted = 0;

  for (const [table, columns] of Object.entries(COLUMNS)) {
    const tableRows = source[table] ?? [];
    if (!tableRows.length) continue;
    if (!(await isEmpty(table))) continue;

    const values: unknown[] = [];
    const tuples = tableRows.map((row) => {
      const normalized = { ...row };
      if (table === 'components') normalized.min_batch_applies = Boolean(row.min_batch_applies);
      // The export predates the yearly demand and the load limit.
      if (table === 'products' && normalized.annual_demand == null) {
        normalized.annual_demand = (Number(row.max_demand) || 0) * 12;
      }
      if (table === 'resources' && normalized.load_limit == null) normalized.load_limit = 100;
      const placeholders = columns.map((column) => `$${values.push(normalized[column] ?? null)}`).join(', ');
      return `(${placeholders})`;
    });

    await pool.query(
      `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')})
       VALUES ${tuples.join(', ')}
       ON CONFLICT ("id") DO NOTHING`,
      values,
    );
    inserted += tableRows.length;
  }

  // Explicit ids leave the sequences behind, so move them past the data.
  for (const table of Object.keys(COLUMNS)) {
    await pool.query(
      `SELECT setval(pg_get_serial_sequence('${table}', 'id'),
        GREATEST(COALESCE((SELECT MAX(id) FROM "${table}"), 1), 1))`,
    );
  }

  if (inserted) console.log(`[db] ${inserted} rows from the SQLite export are now in PostgreSQL`);
};

const prepare = async () => {
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      for (const statement of SCHEMA) await pool.query(statement);
      for (const statement of UPGRADES) await pool.query(statement);
      await restoreDump();
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  console.error('[db] could not prepare the database', lastError);
};

let ready: Promise<void> | undefined;

/** Resolves once the schema exists and the first-run import has finished. */
export const databaseReady = () => (ready ??= prepare());
