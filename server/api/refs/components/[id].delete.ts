import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { components, products } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'Неверный идентификатор' });

  await db.delete(components).where(eq(components.id, id));

  // Drop the component from every finished good's inclusion matrix.
  const productRows = await db.select().from(products);
  for (const product of productRows) {
    const inclusion = parseNumberMap(product.inclusion);
    if (!(String(id) in inclusion)) continue;
    delete inclusion[String(id)];
    await db.update(products).set({ inclusion: JSON.stringify(inclusion) }).where(eq(products.id, product.id));
  }

  return { ok: true };
});
