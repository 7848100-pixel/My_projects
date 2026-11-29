import type { H3Event } from 'h3';

// User management is for administrators only.
export const ROLES = ['admin', 'viewer'] as const;
export type AppRole = (typeof ROLES)[number];

export const isRole = (value: unknown): value is AppRole =>
  typeof value === 'string' && (ROLES as readonly string[]).includes(value);

/** Keeps logins readable and typed exactly as shown in the list. */
export const readUsername = (value: unknown): string => {
  const username = String(value ?? '').trim().toLowerCase();
  if (username.length < 2 || username.length > 40) {
    throw createError({ statusCode: 400, message: 'Логин должен быть от 2 до 40 символов' });
  }
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(username)) {
    throw createError({
      statusCode: 400,
      message: 'Логин может содержать строчные латинские буквы, цифры, точку, дефис и подчёркивание',
    });
  }
  return username;
};

export const readPassword = (value: unknown): string => {
  const password = String(value ?? '');
  if (password.length < 6) {
    throw createError({ statusCode: 400, message: 'Пароль должен быть не короче 6 символов' });
  }
  return password;
};

export const readRole = (value: unknown): AppRole => {
  if (!isRole(value)) throw createError({ statusCode: 400, message: 'Неизвестная роль' });
  return value;
};

export const readUserId = (event: H3Event): number => {
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, message: 'Неверный идентификатор' });
  return id;
};
