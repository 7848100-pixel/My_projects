import { db } from '~~/server/db';
import { components, products, resources } from '~~/server/db/schema';

export type ResourceRow = typeof resources.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ComponentRow = typeof components.$inferSelect;

// Batch operations: parts go into a furnace or a bath together, so the time in
// "Ном_производства" is the duration of one load. The seed marks those rows with
// "минимальная партия применяется"; the flag can be changed in the panel.
export const BATCH_AREAS = ['Термический', 'Гальванический', 'Карбонитрация', 'Анодирование'];

export type ResourceLoad = {
  id: number;
  kind: 'own' | 'contractor';
  name: string;
  area: string;
  note: string;
  unit: 'min' | 'pcs';
  available: number;
  loaded: number;
  balance: number;
  utilization: number | null; // percent, null when the resource has no capacity
};

// Own capacity is reported per production section, not per machine: all
// machines of a section share one operation time.
export type SectionLoad = {
  area: string;
  resources: string[];
  available: number;
  loaded: number;
  setup: number; // part of "loaded" spent on changeovers
  balance: number;
  utilization: number | null;
};

export type ScenarioResult = {
  quantities: Record<string, number>;
  totalUnits: number;
  totalMargin: number;
  overloaded: number;
  tight: number;
  own: SectionLoad[];
  contractors: ResourceLoad[];
};

const toNumber = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

const parseMap = (value: string | null): Record<string, number> => {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [key, raw] of Object.entries(parsed)) out[key] = toNumber(raw);
    return out;
  } catch {
    return {};
  }
};

/**
 * Load per production section:
 *   process time: sum over finished goods of qty × inclusion × operation time,
 *   where a component with "минимальная партия применяется" spreads its
 *   operation time over the minimum batch;
 *   setup time: for every such component, ceil(pieces / batch) changeovers are
 *   added to the sections that have a changeover time.
 * Blank inclusion and time cells count as zero.
 * Contractors are counted in pieces: qty × the contractor's quantity per unit.
 */
export function computeScenario(
  quantities: Record<string, number>,
  productRows: ProductRow[],
  resourceRows: ResourceRow[],
  componentRows: ComponentRow[],
): ScenarioResult {
  const qtyByProduct = new Map<string, number>();
  for (const product of productRows) {
    const raw = toNumber(quantities[product.key]);
    qtyByProduct.set(product.key, Math.max(0, Math.min(raw, product.maxDemand)));
  }

  const componentById = new Map(
    componentRows.map((component) => [
      component.id,
      {
        times: parseMap(component.times),
        batch: component.minBatchApplies,
        minBatch: component.minBatch > 0 ? component.minBatch : 1,
      },
    ]),
  );

  // Minutes per unit of finished goods for every production section.
  const minutesPerUnit = new Map<string, Map<string, number>>();
  // Pieces of each component per month, used for the changeover count.
  const piecesByComponent = new Map<number, number>();

  for (const product of productRows) {
    const qty = qtyByProduct.get(product.key) ?? 0;
    const inclusion = parseMap(product.inclusion);
    for (const [rawId, count] of Object.entries(inclusion)) {
      if (!count) continue;
      const componentId = Number(rawId);
      const component = componentById.get(componentId);
      if (!component) continue;

      piecesByComponent.set(componentId, (piecesByComponent.get(componentId) ?? 0) + qty * count);
      if (!qty) continue;

      for (const [area, minutes] of Object.entries(component.times)) {
        if (!minutes) continue;
        // The batch rule only applies to batch sections; other operations of the
        // same component stay piece-by-piece.
        const batched = component.batch && BATCH_AREAS.includes(area);
        const perPiece = batched ? minutes / component.minBatch : minutes;
        let byProduct = minutesPerUnit.get(area);
        if (!byProduct) {
          byProduct = new Map();
          minutesPerUnit.set(area, byProduct);
        }
        byProduct.set(product.key, (byProduct.get(product.key) ?? 0) + count * perPiece);
      }
    }
  }

  // Sections collect the capacity and the changeover time of their resources.
  const sorted = [...resourceRows].sort((a, b) => a.sortOrder - b.sortOrder);
  const sections = new Map<string, { capacity: number; setup: number; names: string[] }>();
  for (const resource of sorted) {
    if (resource.kind === 'contractor') continue;
    const area = resource.area || 'Без участка';
    const entry = sections.get(area) ?? { capacity: 0, setup: 0, names: [] };
    entry.capacity += resource.capacity;
    entry.setup = Math.max(entry.setup, resource.setupTime);
    entry.names.push(resource.name);
    sections.set(area, entry);
  }

  // One changeover per batch of a component, when both settings are in place.
  const setupPerArea = new Map<string, number>();
  for (const [componentId, pieces] of piecesByComponent) {
    const component = componentById.get(componentId);
    if (!component || !component.batch || pieces <= 0) continue;
    const batches = Math.ceil(pieces / component.minBatch);
    for (const area of Object.keys(component.times)) {
      if (!BATCH_AREAS.includes(area)) continue;
      const setup = sections.get(area)?.setup ?? 0;
      if (setup <= 0) continue;
      setupPerArea.set(area, (setupPerArea.get(area) ?? 0) + batches * setup);
    }
  }

  const own: SectionLoad[] = [...sections.entries()].map(([area, entry]) => {
    let process = 0;
    const byProduct = minutesPerUnit.get(area);
    if (byProduct) {
      for (const [productKey, minutes] of byProduct) {
        process += (qtyByProduct.get(productKey) ?? 0) * minutes;
      }
    }
    const setup = setupPerArea.get(area) ?? 0;
    const loaded = process + setup;
    return {
      area,
      resources: entry.names,
      available: entry.capacity,
      loaded: Math.round(loaded * 100) / 100,
      setup: Math.round(setup * 100) / 100,
      balance: Math.round((entry.capacity - loaded) * 100) / 100,
      utilization: entry.capacity > 0 ? (loaded / entry.capacity) * 100 : null,
    };
  });

  const ordersByProduct = new Map<string, Record<string, number>>();
  for (const product of productRows) ordersByProduct.set(product.key, parseMap(product.orders));

  const contractors: ResourceLoad[] = sorted
    .filter((r) => r.kind === 'contractor')
    .map((resource) => {
      let loaded = 0;
      for (const product of productRows) {
        const qty = qtyByProduct.get(product.key) ?? 0;
        if (!qty) continue;
        const perUnit = ordersByProduct.get(product.key)?.[resource.name] ?? 0;
        loaded += qty * perUnit;
      }
      return {
        id: resource.id,
        kind: 'contractor' as const,
        name: resource.name,
        area: resource.area,
        note: resource.note,
        unit: 'pcs' as const,
        available: resource.capacity,
        loaded: Math.round(loaded * 100) / 100,
        balance: Math.round((resource.capacity - loaded) * 100) / 100,
        utilization: resource.capacity > 0 ? (loaded / resource.capacity) * 100 : null,
      };
    });

  let totalMargin = 0;
  let totalUnits = 0;
  for (const product of productRows) {
    const qty = qtyByProduct.get(product.key) ?? 0;
    totalUnits += qty;
    totalMargin += qty * product.margin;
  }

  return {
    quantities: Object.fromEntries(qtyByProduct),
    totalUnits: Math.round(totalUnits * 100) / 100,
    totalMargin: Math.round(totalMargin),
    overloaded: [...own, ...contractors].filter((r) => (r.utilization ?? 0) > 100).length,
    tight: [...own, ...contractors].filter((r) => (r.utilization ?? 0) > 85 && (r.utilization ?? 0) <= 100).length,
    own,
    contractors,
  };
}

export async function loadReference() {
  const [productRows, resourceRows, componentRows] = await Promise.all([
    db.select().from(products).orderBy(products.sortOrder),
    db.select().from(resources).orderBy(resources.sortOrder),
    db.select().from(components),
  ]);
  return { productRows, resourceRows, componentRows };
}
