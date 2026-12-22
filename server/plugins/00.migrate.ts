import Logger from "~~/shared/logger";

import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { runMigrations } from "../db/migrate";

const LOG = Logger("server/plugins/migrate");

function migrationsFolder(configured: string): string {
  if (configured) return resolve(configured);
  if (import.meta.dev) return resolve("server/db/migrations");
  return join(dirname(process.argv[1] ?? "."), "migrations");
}

export default defineNitroPlugin(() => {
  const { migrationsDir, compassUrl } = useRuntimeConfig();
  const folder = migrationsFolder(migrationsDir);
  globalThis.migrationsReady = (async () => {
    if (!existsSync(folder)) throw new Error(`Migrations folder not found: ${folder}. Set NUXT_MIGRATIONS_DIR to where they are.`);
    await runMigrations({ uri: compassUrl, migrationsFolder: folder, log: LOG });
  })();

  globalThis.migrationsReady.catch(error => {
    LOG.error(`Database migration failed: ${error instanceof Error ? error.message : String(error)}`);
    if (!import.meta.dev) process.exit(1);
  });
});
