import { desc } from 'drizzle-orm';
import { db } from '~~/server/db';
import { scenarios } from '~~/server/db/schema';

export default defineEventHandler(async () => {
  const { productRows, resourceRows, componentRows } = await loadReference();
  const [latest] = await db.select().from(scenarios).orderBy(desc(scenarios.id)).limit(1);

  if (!latest) {
    return { hasScenario: false, calculatedAt: null };
  }

  let quantities: Record<string, number> = {};
  try {
    quantities = JSON.parse(latest.quantities) as Record<string, number>;
  } catch {
    quantities = {};
  }

  const result = computeScenario(quantities, productRows, resourceRows, componentRows);
  return { hasScenario: true, calculatedAt: latest.createdAt, ...result };
});
