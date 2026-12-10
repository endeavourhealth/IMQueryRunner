import { readMigrationFiles } from "drizzle-orm/migrator";
import mysql from "mysql2/promise";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DATASET_SCHEMA = "dataset";
const MIGRATIONS_TABLE = "__drizzle_migrations";

const url = process.env.COMPASS_URL;
if (!url) {
  console.error("COMPASS_URL is not set (expected mysql://<user>:<password>@<server>/<database>)");
  process.exit(1);
}

const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../server/db/migrations");
const [baseline] = readMigrationFiles({ migrationsFolder });
if (!baseline) {
  console.error(`No migrations in ${migrationsFolder}`);
  process.exit(1);
}

const { hostname } = new URL(url);
console.log(`Marking ${baseline.name} as applied (without running it) in ${hostname}/${DATASET_SCHEMA}`);
if (!process.argv.includes("--confirm")) {
  console.log("Nothing changed. Check that database's tables match the baseline, then run again with --confirm.");
  process.exit(0);
}

const connection = await mysql.createConnection({ uri: url });
try {
  await connection.query(`USE \`${DATASET_SCHEMA}\``);
  // same table drizzle migrator creates (drizzle-orm/mysql-core/dialect.js)
  await connection.query(
    `CREATE TABLE IF NOT EXISTS \`${MIGRATIONS_TABLE}\` (
      id SERIAL PRIMARY KEY,
      hash TEXT NOT NULL,
      created_at BIGINT,
      name TEXT,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  );
  const [rows] = await connection.query(`SELECT name FROM \`${MIGRATIONS_TABLE}\``);
  if (rows.length) {
    console.error(`${hostname}/${DATASET_SCHEMA} already has migration history (${rows.map(r => r.name).join(", ")}): nothing to do.`);
    process.exit(1);
  }
  await connection.query(`INSERT INTO \`${MIGRATIONS_TABLE}\` (hash, created_at, name) VALUES (?, ?, ?)`, [
    baseline.hash,
    baseline.folderMillis,
    baseline.name
  ]);
  console.log("Migration table created.");
} finally {
  await connection.end();
}
