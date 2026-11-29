import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { products } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'Неверный идентификатор' });

  const [current] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!current) throw createError({ statusCode: 404, statusMessage: 'Изделие не найдено' });

  const body = (await readBody(event)) ?? {};
  const name = requiredText(body.name, 'Название изделия');

  const annualDemand = toNonNegative(
    body.annualDemand ?? (body.maxDemand !== undefined ? toNonNegative(body.maxDemand) * 12 : current.annualDemand),
  );

  await db
    .update(products)
    .set({
      name,
      margin: toNonNegative(body.margin),
      annualDemand,
      maxDemand: Math.round((annualDemand / 12) * 10000) / 10000,
      orders: JSON.stringify(cleanNumberMap(body.orders)),
      inclusion: JSON.stringify(cleanNumberMap(body.inclusion)),
    })
    .where(eq(products.id, id));

  return { ok: true };
});
