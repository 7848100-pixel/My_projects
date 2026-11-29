import { db } from '~~/server/db';
import { products } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const body = (await readBody(event)) ?? {};
  const name = requiredText(body.name, 'Название изделия');

  const existing = await db.select().from(products);
  const sortOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1;

  // The yearly demand is the source; the monthly figure is its twelfth.
  const annualDemand = toNonNegative(body.annualDemand ?? toNonNegative(body.maxDemand) * 12);

  const [created] = await db
    .insert(products)
    .values({
      key: newKey(),
      name,
      margin: toNonNegative(body.margin),
      annualDemand,
      maxDemand: Math.round((annualDemand / 12) * 10000) / 10000,
      orders: JSON.stringify(cleanNumberMap(body.orders)),
      inclusion: JSON.stringify(cleanNumberMap(body.inclusion)),
      sortOrder,
    })
    .returning();

  return { id: created.id, key: created.key };
});
