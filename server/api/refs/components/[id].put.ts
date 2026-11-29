import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { components } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'Неверный идентификатор' });

  const [current] = await db.select().from(components).where(eq(components.id, id)).limit(1);
  if (!current) throw createError({ statusCode: 404, statusMessage: 'Комплектующее не найдено' });

  const body = (await readBody(event)) ?? {};
  const name = requiredText(body.name, 'Наименование');

  await db
    .update(components)
    .set({
      designation: String(body.designation ?? '').trim() || null,
      name,
      minBatch: toNonNegative(body.minBatch, 1) || 1,
      minBatchApplies: Boolean(body.minBatchApplies),
      times: JSON.stringify(cleanNumberMap(body.times)),
    })
    .where(eq(components.id, id));

  return { ok: true };
});
