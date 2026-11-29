import { db } from '~~/server/db';
import { components, products, resources } from '~~/server/db/schema';

export default defineEventHandler(async () => {
  const [productRows, resourceRows, componentRows] = await Promise.all([
    db.select().from(products).orderBy(products.sortOrder),
    db.select().from(resources),
    db.select().from(components),
  ]);

  const contractors = new Set(
    resourceRows.filter((r) => r.kind === 'contractor').map((r) => r.name),
  );
  for (const product of productRows) {
    for (const company of Object.keys(parseNumberMap(product.orders))) contractors.add(company);
  }

  return {
    products: productRows.map((p) => ({
      id: p.id,
      key: p.key,
      name: p.name,
      margin: p.margin,
      annualDemand: p.annualDemand,
      maxDemand: p.maxDemand,
      orders: parseNumberMap(p.orders),
      inclusion: parseNumberMap(p.inclusion),
    })),
    contractors: [...contractors].sort((a, b) => a.localeCompare(b, 'ru')),
    // Everything that can be included in a finished good.
    components: componentRows
      .map((c) => ({ id: c.id, name: c.name, designation: c.designation ?? '' }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
  };
});
