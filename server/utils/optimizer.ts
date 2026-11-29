import lpSolver from 'javascript-lp-solver';
import { db } from '~~/server/db';
import { components, products, resources } from '~~/server/db/schema';
import { BATCH_AREAS } from '~~/server/utils/planner';

// The yearly plan is a small integer linear program: one variable per finished
// good, one constraint per product demand, per production section and per
// contractor. Everything is linear, so the batch operation time and the
// changeover time are spread over the minimum batch and counted per piece.
export type AnnualPlanRow = {
  key: string;
  name: string;
  quantity: number;
  marginPerUnit: number;
  margin: number;
};

export type AnnualLoadRow = {
  name: string;
  load: number; // minutes per year (own) or pieces per year (contractor)
  capacity: number; // yearly capacity in the same unit
  limit: number; // percent of the capacity that the plan may use
  utilization: number | null; // percent of the allowed capacity
};

export type AnnualPlan = {
  feasible: boolean;
  plan: AnnualPlanRow[];
  totalUnits: number;
  totalMargin: number;
  own: AnnualLoadRow[];
  contractors: AnnualLoadRow[];
  message?: string;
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

const solveModel = (model: unknown): Record<string, unknown> => {
  // The solver keeps its state on itself, so Solve must be called as a method.
  const lib = lpSolver as unknown as {
    Solve?: (input: unknown) => Record<string, unknown>;
    default?: { Solve?: (input: unknown) => Record<string, unknown> };
  };
  const target = lib.Solve ? lib : lib.default;
  if (!target?.Solve) throw new Error('LP solver is not available');
  return target.Solve(model);
};

export async function calculateAnnualPlan(): Promise<AnnualPlan> {
  const [productRows, resourceRows, componentRows] = await Promise.all([
    db.select().from(products).orderBy(products.sortOrder),
    db.select().from(resources).orderBy(resources.sortOrder),
    db.select().from(components),
  ]);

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

  // Yearly capacity of every section and contractor, already limited by the
  // allowed load percentage.
  const sections = new Map<string, { capacity: number; rawCapacity: number; names: string[] }>();
  for (const resource of resourceRows) {
    if (resource.kind === 'contractor') continue;
    const area = resource.area || 'Без участка';
    const entry = sections.get(area) ?? { capacity: 0, rawCapacity: 0, names: [] };
    const yearly = resource.capacity * 12;
    entry.rawCapacity += yearly;
    entry.capacity += yearly * (Math.max(0, Math.min(100, resource.loadLimit)) / 100);
    entry.names.push(resource.name);
    sections.set(area, entry);
  }

  // Changeover time of a section is the longest one among its resources.
  const setupByArea = new Map<string, number>();
  for (const resource of resourceRows) {
    if (resource.kind === 'contractor') continue;
    const area = resource.area || 'Без участка';
    setupByArea.set(area, Math.max(setupByArea.get(area) ?? 0, resource.setupTime));
  }

  // Minutes of every section needed per unit of each finished good.
  const minutesPerUnit = new Map<string, Map<number, number>>();
  for (const product of productRows) {
    const inclusion = parseMap(product.inclusion);
    for (const [rawId, count] of Object.entries(inclusion)) {
      const component = componentById.get(Number(rawId));
      if (!component || !count) continue;
      for (const [area, minutes] of Object.entries(component.times)) {
        if (!minutes) continue;
        const batched = component.batch && BATCH_AREAS.includes(area);
        const perPiece = batched ? minutes / component.minBatch : minutes;
        const setupPerPiece =
          batched && (setupByArea.get(area) ?? 0) > 0 ? (setupByArea.get(area) ?? 0) / component.minBatch : 0;
        const total = count * (perPiece + setupPerPiece);
        let byProduct = minutesPerUnit.get(area);
        if (!byProduct) {
          byProduct = new Map();
          minutesPerUnit.set(area, byProduct);
        }
        byProduct.set(product.id, (byProduct.get(product.id) ?? 0) + total);
      }
    }
  }

  const contractors = resourceRows.filter((r) => r.kind === 'contractor');

  const model = {
    optimize: 'margin',
    opType: 'max',
    constraints: {} as Record<string, { max: number }>,
    variables: {} as Record<string, Record<string, number>>,
    ints: {} as Record<string, number>,
  };

  productRows.forEach((product, index) => {
    const id = `p${index}`;
    model.constraints[`demand_${id}`] = {
      max: Math.max(0, product.annualDemand > 0 ? product.annualDemand : product.maxDemand * 12),
    };
    model.variables[id] = { margin: product.margin, [`demand_${id}`]: 1 };
    model.ints[id] = 1;
  });

  [...sections.entries()].forEach(([area, section], index) => {
    model.constraints[`area_${index}`] = { max: Math.max(0, section.capacity) };
    for (const [productIndex, product] of productRows.entries()) {
      const minutes = minutesPerUnit.get(area)?.get(product.id) ?? 0;
      if (!minutes) continue;
      model.variables[`p${productIndex}`][`area_${index}`] = minutes;
    }
  });

  contractors.forEach((company, index) => {
    model.constraints[`contractor_${index}`] = { max: Math.max(0, company.capacity * 12) };
    for (const [productIndex, product] of productRows.entries()) {
      const perUnit = parseMap(product.orders)[company.name] ?? 0;
      if (!perUnit) continue;
      model.variables[`p${productIndex}`][`contractor_${index}`] = perUnit;
    }
  });

  const solution = solveModel(model);
  const feasible = solution.feasible !== false;

  const plan: AnnualPlanRow[] = productRows.map((product, index) => {
    const raw = feasible ? toNumber(solution[`p${index}`]) : 0;
    const quantity = Math.max(0, Math.round(raw));
    return {
      key: product.key,
      name: product.name,
      quantity,
      marginPerUnit: product.margin,
      margin: Math.round(quantity * product.margin),
    };
  });

  const own: AnnualLoadRow[] = [...sections.entries()].map(([area, section]) => {
    let load = 0;
    for (const row of plan) {
      const product = productRows.find((p) => p.key === row.key);
      if (!product || !row.quantity) continue;
      load += row.quantity * (minutesPerUnit.get(area)?.get(product.id) ?? 0);
    }
    return {
      name: area,
      load: Math.round(load * 100) / 100,
      capacity: Math.round(section.capacity * 100) / 100,
      limit: section.rawCapacity > 0 ? Math.round((section.capacity / section.rawCapacity) * 1000) / 10 : 100,
      utilization: section.capacity > 0 ? (load / section.capacity) * 100 : null,
    } as AnnualLoadRow;
  });

  const contractorRows: AnnualLoadRow[] = contractors.map((company) => {
    let load = 0;
    for (const product of productRows) {
      const quantity = plan.find((row) => row.key === product.key)?.quantity ?? 0;
      if (!quantity) continue;
      load += quantity * (parseMap(product.orders)[company.name] ?? 0);
    }
    const capacity = company.capacity * 12;
    return {
      name: company.name,
      load: Math.round(load * 100) / 100,
      capacity: Math.round(capacity * 100) / 100,
      limit: 100,
      utilization: capacity > 0 ? (load / capacity) * 100 : null,
    } as AnnualLoadRow;
  });

  const totalMargin = plan.reduce((sum, row) => sum + row.margin, 0);
  const totalUnits = plan.reduce((sum, row) => sum + row.quantity, 0);

  return {
    feasible,
    plan,
    totalUnits,
    totalMargin,
    own,
    contractors: contractorRows,
    message: feasible ? undefined : 'Задача не имеет допустимого решения',
  };
}
