import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { products } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'Неверный идентификатор' });

  const [current] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!current) throw createError({ statusCode: 404, statusMessage: 'Изделие не найдено' });

  // The inclusion matrix belongs to the product itself, so nothing else has to
  // be cleaned up here.
  await db.delete(products).where(eq(products.id, id));

  return { ok: true };
});
