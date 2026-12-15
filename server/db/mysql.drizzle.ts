import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "mysql",
  schema: "./server/db/migrations.schema.ts",
  out: "./server/db/migrations"
});
