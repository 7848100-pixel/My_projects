import { and, eq, ne } from 'drizzle-orm';
import { db } from '~~/server/db';
import { users } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  const actor = await requireRole(event, 'admin');
  const id = readUserId(event);

  const [current] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!current) throw createError({ statusCode: 404, message: 'Пользователь не найден' });

  const body = (await readBody(event)) ?? {};
  const role = body.role === undefined ? current.role : readRole(body.role);
  const password = body.password ? readPassword(body.password) : '';

  if (current.role === 'admin' && role !== 'admin') {
    const [other] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'admin'), ne(users.id, id)))
      .limit(1);
    if (!other) {
      throw createError({ statusCode: 400, message: 'В системе должен остаться хотя бы один администратор' });
    }
  }

  await db
    .update(users)
    .set({
      role,
      ...(password ? { passwordHash: hashPassword(password) } : {}),
    })
    .where(eq(users.id, id));

  return { id, role, passwordChanged: Boolean(password), self: actor.userId === id };
});
