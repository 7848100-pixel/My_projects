import { eq } from 'drizzle-orm';
import type { H3Event } from 'h3';
import { db } from '~~/server/db';
import { users } from '~~/server/db/schema';

export interface SessionUser {
  userId: number;
  username: string;
  role: string;
}

/** The signed-in session, sealed in a cookie with the secret from .env. */
export function getAuthSession(event: H3Event) {
  return useSession<Partial<SessionUser>>(event, {
    password: process.env.NUXT_SESSION_PASSWORD || '',
    name: 'app-session',
    maxAge: 60 * 60 * 24 * 7,
    // While developing, the app is shown inside the Nocco preview, which is a
    // different site from the app itself, so the cookie must be allowed in a
    // cross-site frame. Browsers accept a Secure cookie on loopback addresses.
    cookie: import.meta.dev
      ? { sameSite: 'none', secure: true }
      : { sameSite: 'lax', secure: getRequestProtocol(event) === 'https' },
  });
}

/**
 * The signed-in user, or a 401 error. The account and its role are read from the
 * database, so a changed role or a deleted account applies at once instead of
 * waiting for the next sign-in.
 */
export async function requireUser(event: H3Event): Promise<SessionUser> {
  const { data } = await getAuthSession(event);
  if (!data.userId) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется вход' });
  }
  const [row] = await db.select().from(users).where(eq(users.id, data.userId)).limit(1);
  if (!row) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется вход' });
  }
  return { userId: row.id, username: row.username, role: row.role };
}

/** The signed-in user if they hold one of the roles, or a 403 error. */
export async function requireRole(event: H3Event, ...roles: string[]): Promise<SessionUser> {
  const user = await requireUser(event);
  if (!roles.includes(user.role)) {
    throw createError({ statusCode: 403, statusMessage: 'Недостаточно прав' });
  }
  return user;
}
