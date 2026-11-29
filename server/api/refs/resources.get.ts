import { db } from '~~/server/db';
import { components, resources } from '~~/server/db/schema';

export default defineEventHandler(async () => {
  const [resourceRows, componentRows] = await Promise.all([
    db.select().from(resources).orderBy(resources.sortOrder),
    db.select().from(components),
  ]);

  const areas = new Set<string>();
  for (const resource of resourceRows) {
    if (resource.kind !== 'contractor' && resource.area) areas.add(resource.area);
  }
  for (const component of componentRows) {
    for (const area of Object.keys(parseNumberMap(component.times))) areas.add(area);
  }

  return {
    own: resourceRows
      .filter((r) => r.kind !== 'contractor')
      .map((r) => ({
        id: r.id,
        name: r.name,
        area: r.area,
        capacity: r.capacity,
        setupTime: r.setupTime,
        loadLimit: r.loadLimit,
        note: r.note,
      })),
    contractors: resourceRows
      .filter((r) => r.kind === 'contractor')
      .map((r) => ({ id: r.id, name: r.name, capacity: r.capacity, note: r.note })),
    areas: [...areas].sort((a, b) => a.localeCompare(b, 'ru')),
  };
});
