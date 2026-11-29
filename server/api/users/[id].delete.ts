import { and, eq, ne } from 'drizzle-orm';
import { db } from '~~/server/db';
import { users } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  const actor = await requireRole(event, 'admin');
  const id = readUserId(event);

  if (id === actor.userId) {
    throw createError({ statusCode: 400, message: 'Нельзя удалить собственную учётную запись' });
  }

  const [current] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!current) throw createError({ statusCode: 404, message: 'Пользователь не найден' });

  if (current.role === 'admin') {
    const [other] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'admin'), ne(users.id, id)))
      .limit(1);
    if (!other) {
      throw createError({ statusCode: 400, message: 'В системе должен остаться хотя бы один администратор' });
    }
  }

  await db.delete(users).where(eq(users.id, id));
  return { ok: true };
});
