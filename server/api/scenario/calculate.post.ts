import { db } from '~~/server/db';
import { scenarios } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  const body = await readBody<{ quantities?: Record<string, unknown> }>(event);
  const { productRows, resourceRows, componentRows } = await loadReference();

  const input: Record<string, number> = {};
  const raw = body?.quantities ?? {};
  for (const product of productRows) {
    const value = Number(raw[product.key] ?? 0);
    input[product.key] = Number.isFinite(value) ? Math.max(0, value) : 0;
  }

  const result = computeScenario(input, productRows, resourceRows, componentRows);

  await db.insert(scenarios).values({
    quantities: JSON.stringify(result.quantities),
    totalMargin: result.totalMargin,
    totalUnits: result.totalUnits,
  });

  return { ...result, calculatedAt: new Date().toISOString() };
});
