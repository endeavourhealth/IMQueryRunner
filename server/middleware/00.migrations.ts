export default defineEventHandler(async () => {
  try {
    await globalThis.migrationsReady;
  } catch (error) {
    throw createError({
      statusCode: 503,
      statusMessage: "Database migration failed",
      message: error instanceof Error ? error.message : String(error)
    });
  }
});
