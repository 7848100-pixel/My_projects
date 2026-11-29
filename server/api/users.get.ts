import { db } from '~~/server/db';
import { users } from '~~/server/db/schema';

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin');

  const rows = await db.select().from(users).orderBy(users.id);
  return {
    users: rows.map((user) => ({
      id: user.id,
      username: user.username,
      role: user.role,
      createdAt: user.createdAt,
    })),
  };
});
