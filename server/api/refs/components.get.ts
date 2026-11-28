import { db } from '~~/server/db';
import { components, resources } from '~~/server/db/schema';

export default defineEventHandler(async () => {
  const [componentRows, resourceRows] = await Promise.all([
    db.select().from(components),
    db.select().from(resources),
  ]);

  const areas = new Set<string>();
  for (const component of componentRows) {
    for (const area of Object.keys(parseNumberMap(component.times))) areas.add(area);
  }
  for (const resource of resourceRows) {
    if (resource.kind !== 'contractor' && resource.area) areas.add(resource.area);
  }

  return {
    components: componentRows.map((c) => ({
      id: c.id,
      designation: c.designation ?? '',
      name: c.name,
      minBatch: c.minBatch,
      minBatchApplies: c.minBatchApplies,
      times: parseNumberMap(c.times),
    })),
    areas: [...areas].sort((a, b) => a.localeCompare(b, 'ru')),
  };
});
