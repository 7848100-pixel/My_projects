export default defineEventHandler(async (event) => {
  try {
    const user = await requireUser(event);
    return { user: { username: user.username, role: user.role } };
  } catch {
    return { user: null };
  }
});
