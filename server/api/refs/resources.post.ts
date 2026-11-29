import { db } from '~~/server/db';
import { resources } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const body = (await readBody(event)) ?? {};
  const kind = body.kind === 'contractor' ? 'contractor' : 'own';
  const name = requiredText(body.name, 'Название ресурса');
  const area = kind === 'contractor' ? 'Подрядчики' : requiredText(body.area, 'Участок');

  const existing = await db.select().from(resources);
  const sortOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1;

  const [created] = await db
    .insert(resources)
    .values({
      kind,
      name,
      area,
      capacity: toNonNegative(body.capacity),
      setupTime: kind === 'contractor' ? 0 : toNonNegative(body.setupTime),
      loadLimit: kind === 'contractor' ? 100 : Math.min(100, toNonNegative(body.loadLimit, 100)),
      unit: kind === 'contractor' ? 'pcs' : 'min',
      note: String(body.note ?? '').trim(),
      sortOrder,
    })
    .returning();

  return { id: created.id };
});
