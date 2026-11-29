import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { users } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');

  const body = (await readBody(event)) ?? {};
  const username = readUsername(body.username);
  const password = readPassword(body.password);
  const role = readRole(body.role ?? 'viewer');

  const [existing] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  if (existing) {
    throw createError({ statusCode: 400, message: 'Пользователь с таким логином уже есть' });
  }

  const [created] = await db
    .insert(users)
    .values({ username, passwordHash: hashPassword(password), role })
    .returning();

  return { id: created.id, username: created.username, role: created.role };
});
