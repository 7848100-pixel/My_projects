import { desc } from 'drizzle-orm';
import { db } from '~~/server/db';
import { scenarios } from '~~/server/db/schema';

export default defineEventHandler(async () => {
  const { productRows } = await loadReference();
  const [latest] = await db.select().from(scenarios).orderBy(desc(scenarios.id)).limit(1);

  let quantities: Record<string, number> = {};
  if (latest) {
    try {
      quantities = JSON.parse(latest.quantities) as Record<string, number>;
    } catch {
      quantities = {};
    }
  }

  return {
    products: productRows.map((product) => ({
      key: product.key,
      name: product.name,
      margin: product.margin,
      maxDemand: product.maxDemand,
    })),
    quantities,
    lastCalculatedAt: latest?.createdAt ?? null,
  };
});
