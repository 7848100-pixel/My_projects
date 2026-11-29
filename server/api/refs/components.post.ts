import { db } from '~~/server/db';
import { components } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const body = (await readBody(event)) ?? {};
  const name = requiredText(body.name, 'Наименование');

  const [created] = await db
    .insert(components)
    .values({
      designation: String(body.designation ?? '').trim() || null,
      name,
      minBatch: toNonNegative(body.minBatch, 1) || 1,
      minBatchApplies: Boolean(body.minBatchApplies),
      times: JSON.stringify(cleanNumberMap(body.times)),
    })
    .returning();

  return { id: created.id };
});
