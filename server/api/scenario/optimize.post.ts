import { calculateAnnualPlan } from '~~/server/utils/optimizer';

export default defineEventHandler(async (event) => {
  await requireUser(event);
  const plan = await calculateAnnualPlan();
  return { ...plan, calculatedAt: new Date().toISOString() };
});
