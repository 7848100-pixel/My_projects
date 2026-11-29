import { boolean, doublePrecision, integer, pgTable, serial, text } from 'drizzle-orm/pg-core';

// Accounts for sign-in. Keep this table; add the app's own tables below it.
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('member'),
  createdAt: text('created_at').notNull().$defaultFn(() => new Date().toISOString()),
});

// Finished goods (ГП) — the "Номенклатура продаж" panel.
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(), // stable id used in the scenario quantities
  name: text('name').notNull(),
  margin: doublePrecision('margin').notNull().default(0), // rub per unit
  annualDemand: doublePrecision('annual_demand').notNull().default(0), // units per year
  maxDemand: doublePrecision('max_demand').notNull().default(0), // units per month = annual / 12
  orders: text('orders').notNull().default('{}'), // JSON: contractor company -> pcs per unit
  inclusion: text('inclusion').notNull().default('{}'), // JSON: component id -> qty per unit
  sortOrder: integer('sort_order').notNull().default(0),
});

// Own workshops and outside contractors — the "Ресурсы" panel.
export const resources = pgTable('resources', {
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(), // 'own' | 'contractor'
  name: text('name').notNull(),
  area: text('area').notNull().default(''), // own: the production section (operation) it works in
  capacity: doublePrecision('capacity').notNull().default(0), // minutes per month (own) or pcs per month (contractor)
  setupTime: doublePrecision('setup_time').notNull().default(0), // minutes per changeover (own only)
  loadLimit: doublePrecision('load_limit').notNull().default(100), // max yearly load, percent (own only)
  unit: text('unit').notNull().default('min'), // 'min' | 'pcs'
  note: text('note').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
});

// Components of "Номенклатура производства": operation times per section.
export const components = pgTable('components', {
  id: serial('id').primaryKey(),
  designation: text('designation'),
  name: text('name').notNull(),
  minBatch: doublePrecision('min_batch').notNull().default(1),
  minBatchApplies: boolean('min_batch_applies').notNull().default(false),
  times: text('times').notNull().default('{}'), // JSON: production section -> minutes per component
});

// Calculated scenarios the user runs from the "Сценарий" page.
export const scenarios = pgTable('scenarios', {
  id: serial('id').primaryKey(),
  createdAt: text('created_at').notNull().$defaultFn(() => new Date().toISOString()),
  quantities: text('quantities').notNull().default('{}'), // JSON: product key -> qty
  totalMargin: doublePrecision('total_margin').notNull().default(0),
  totalUnits: doublePrecision('total_units').notNull().default(0),
});
