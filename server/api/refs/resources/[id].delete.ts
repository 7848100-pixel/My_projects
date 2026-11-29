import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { products, resources } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'Неверный идентификатор' });

  const [current] = await db.select().from(resources).where(eq(resources.id, id)).limit(1);
  if (!current) throw createError({ statusCode: 404, statusMessage: 'Ресурс не найден' });

  await db.delete(resources).where(eq(resources.id, id));

  if (current.kind === 'contractor') {
    const productRows = await db.select().from(products);
    for (const product of productRows) {
      const orders = parseNumberMap(product.orders);
      if (!(current.name in orders)) continue;
      delete orders[current.name];
      await db.update(products).set({ orders: JSON.stringify(orders) }).where(eq(products.id, product.id));
    }
  }

  return { ok: true };
});
