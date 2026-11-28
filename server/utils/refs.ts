// Small helpers shared by the reference-data routes.
export type NumberMap = Record<string, number>;

export const parseNumberMap = (value: string | null | undefined): NumberMap => {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    const out: NumberMap = {};
    for (const [key, raw] of Object.entries(parsed)) {
      const n = Number(raw);
      if (Number.isFinite(n) && n !== 0) out[key] = n;
    }
    return out;
  } catch {
    return {};
  }
};

/** Keeps only the entries the client really sent as non-zero numbers. */
export const cleanNumberMap = (value: unknown): NumberMap => {
  if (!value || typeof value !== 'object') return {};
  const out: NumberMap = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) out[key] = Math.round(n * 10000) / 10000;
  }
  return out;
};

export const toNonNegative = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n * 10000) / 10000;
};

export const requiredText = (value: unknown, field: string): string => {
  const text = String(value ?? '').trim();
  if (!text) throw createError({ statusCode: 400, statusMessage: `Не заполнено поле «${field}»` });
  return text;
};

export const newKey = (): string => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
