import { eq } from 'drizzle-orm';
import reference from '~~/server/db/import/reference.json';
import { db } from '~~/server/db';
import { components, products, resources } from '~~/server/db/schema';
import { BATCH_AREAS } from '~~/server/utils/planner';
import { databaseReady } from '~~/server/utils/db-init';

// Fills the reference tables from the spreadsheet import once, while they are
// still empty. Nothing here runs again after the first start.
type Row = Record<string, string | number | null>;

// "Ном_производства" has one time column per production section (участок).
const AREA_TIME_COLUMN: Record<string, string> = {
  'Токарный ЧПУ': 'Время_Токарный_ЧПУ_мин',
  'Токарный ЧПУ (патр.)': 'Время_Токарный_ЧПУ_(патр.)_мин',
  'Фрезерный ЧПУ': 'Время_Фрезерн._ЧПУ_мин',
  'Ствольный': 'Время_Ствольный_мин',
  'Слесарный': 'Время_Слесарный_мин',
  'Термический': 'Время_Термический_мин',
  'Гальванический': 'Время_Гальванический_мин',
  'Токарный универс.': 'Время_Токарный_универс._мин',
  'Токарн. универс. (патр.)': 'Время_Токарный_универс._(патр.)_мин',
  'Фрезерный универс.': 'Время_Фрезерный_универс._мин',
  'Карбонитрация': 'Время_Карбонитрация_мин',
  'Анодирование': 'Время_Анодирование_мин',
};

const sheets = (reference as { tables: { name: string; rows: Row[] }[] }).tables;
const rowsOf = (name: string): Row[] => sheets.find((t) => t.name === name)?.rows ?? [];

const num = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};
const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

const seed = async () => {
  if ((await db.select().from(products).limit(1)).length === 0) {
    const salesRows = rowsOf('Ном_продаж');
    const salesColumns = Object.keys(salesRows[0] ?? {});
    const orderColumns = salesColumns.filter((c) => c.endsWith(', шт'));
    const productRows = salesRows.map((row, index) => {
      const orders: Record<string, number> = {};
      for (const column of orderColumns) {
        const company = column.replace(/, шт$/, '').trim();
        const value = num(row[column]);
        if (value) orders[company] = value;
      }
      const name = str(row['Название изделия']).trim();
      const monthlyDemand = num(row['Макс. спрос, шт./мес.']);
      return {
        key: name,
        name,
        margin: num(row['Маржа, руб./ед.']),
        annualDemand: monthlyDemand * 12,
        maxDemand: monthlyDemand,
        orders: JSON.stringify(orders),
        sortOrder: index,
      };
    });
    if (productRows.length) await db.insert(products).values(productRows);
  }

  if ((await db.select().from(resources).limit(1)).length === 0) {
    const ownRows = rowsOf('Ресурсы_собственные');
    const own = ownRows.map((row, index) => ({
      kind: 'own',
      name: str(row['Ресурс']).trim(),
      area: str(row['Участок']).trim(),
      capacity: num(row['Дост. время (мин/мес)']),
      setupTime: 0,
      unit: 'min',
      note: str(row['Примечание']).trim(),
      sortOrder: index,
    }));

    // Contractor capacity is given once per company; product rows below it are empty.
    const contractorRows = rowsOf('Ресурсы_подрядчики');
    const companies: { name: string; capacity: number; items: string[] }[] = [];
    for (const row of contractorRows) {
      const company = str(row['Компания']).trim();
      if (!company) continue;
      const item = str(row['Продукция']).trim();
      let entry = companies.find((c) => c.name === company);
      if (!entry) {
        entry = { name: company, capacity: 0, items: [] };
        companies.push(entry);
      }
      const capacity = num(row['Мощность (шт/мес)']);
      // Capacity is written once, on the company's first product row.
      if (capacity > 0 && entry.capacity === 0) entry.capacity = capacity;
      if (item) entry.items.push(item);
    }
    const contractor = companies.map((company, index) => ({
      kind: 'contractor',
      name: company.name,
      area: 'Подрядчики',
      capacity: company.capacity,
      setupTime: 0,
      unit: 'pcs',
      note: company.items.join(' · '),
      sortOrder: own.length + index,
    }));

    const all = [...own, ...contractor];
    if (all.length) await db.insert(resources).values(all);
  }

  if ((await db.select().from(components).limit(1)).length === 0) {
    const componentRows = rowsOf('Ном_производства');
    const values = componentRows.map((row) => {
      const times: Record<string, number> = {};
      for (const [area, column] of Object.entries(AREA_TIME_COLUMN)) {
        const value = num(row[column]);
        if (value) times[area] = value;
      }
      return {
        designation: str(row['Обозначение']).trim() || null,
        name: str(row['Наименование']).trim(),
        minBatch: num(row['MIN_Партия']) || 1,
        minBatchApplies: Object.keys(times).some((area) => BATCH_AREAS.includes(area)),
        times: JSON.stringify(times),
      };
    });
    if (!values.length) return;

    const inserted = await db.insert(components).values(values).returning({ id: components.id });

    // Inclusion lives on the finished good: component id -> pieces per unit.
    const productRows = await db.select().from(products);
    const inclusionByProduct = new Map<string, Record<string, number>>();
    for (const product of productRows) inclusionByProduct.set(product.key, {});

    componentRows.forEach((row, index) => {
      const id = inserted[index]?.id;
      if (!id) return;
      for (const [column, raw] of Object.entries(row)) {
        if (!column.startsWith('Входимость_')) continue;
        const value = num(raw);
        if (!value) continue;
        // The suffix mirrors the product name with spaces turned into underscores.
        const productKey = column.slice('Входимость_'.length).replace(/_/g, ' ');
        const map = inclusionByProduct.get(productKey);
        if (map) map[id] = value;
      }
    });

    for (const product of productRows) {
      await db
        .update(products)
        .set({ inclusion: JSON.stringify(inclusionByProduct.get(product.key) ?? {}) })
        .where(eq(products.id, product.id));
    }
  }
};

export default defineNitroPlugin(async () => {
  // The tables and the first-run import must be in place before seeding.
  await databaseReady();

  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      await seed();
      return;
    } catch (error) {
      if (attempt === 9) {
        console.error('[seed-reference] failed to load the spreadsheet data', error);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
});
