import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { products, resources } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'Неверный идентификатор' });

  const [current] = await db.select().from(resources).where(eq(resources.id, id)).limit(1);
  if (!current) throw createError({ statusCode: 404, statusMessage: 'Ресурс не найден' });

  const body = (await readBody(event)) ?? {};
  const name = requiredText(body.name, 'Название ресурса');
  const isContractor = current.kind === 'contractor';
  const area = isContractor ? 'Подрядчики' : requiredText(body.area, 'Участок');

  await db
    .update(resources)
    .set({
      name,
      area,
      capacity: toNonNegative(body.capacity),
      setupTime: isContractor ? 0 : toNonNegative(body.setupTime),
      loadLimit: isContractor ? 100 : Math.min(100, toNonNegative(body.loadLimit, current.loadLimit)),
      note: String(body.note ?? '').trim(),
    })
    .where(eq(resources.id, id));

  // A contractor's name is the key of its column in "Ном_продаж", so the orders
  // of every product have to follow a rename.
  if (isContractor && current.name !== name) {
    const productRows = await db.select().from(products);
    for (const product of productRows) {
      const orders = parseNumberMap(product.orders);
      if (!(current.name in orders)) continue;
      orders[name] = orders[current.name]!;
      delete orders[current.name];
      await db.update(products).set({ orders: JSON.stringify(orders) }).where(eq(products.id, product.id));
    }
  }

  return { ok: true };
});
