import { getTableName } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { createHash } from "node:crypto";

import * as migrationTables from "./migrations.schema";
import { DATASET_SCHEMA } from "./mysql/datasetTables";

const MIGRATIONS_TABLE = "__drizzle_migrations";
const LOCK_NAME = "imqueryrunner_migrations";
const LOCK_TIMEOUT_SECONDS = 300;

export class MigrationError extends Error {
  override name = "MigrationError";
}

interface Log {
  info: (msg: string) => void;
  warn: (msg: string) => void;
}

interface AppliedMigration extends RowDataPacket {
  name: string;
  hash: string;
}

export async function runMigrations({ uri, migrationsFolder, log }: { uri: string; migrationsFolder: string; log: Log }): Promise<void> {
  const conn = await mysql.createConnection({ uri });
  let locked = false;
  try {
    // Checked first: CREATE DATABASE IF NOT EXISTS is refused, even for a database that exists, without the CREATE privilege
    const [schemas] = await conn.query<RowDataPacket[]>("SELECT 1 FROM information_schema.schemata WHERE schema_name = ?", [DATASET_SCHEMA]);
    if (schemas.length === 0) {
      log.info(`Creating database ${DATASET_SCHEMA}`);
      await conn.query(`CREATE DATABASE IF NOT EXISTS \`${DATASET_SCHEMA}\``);
    }
    await conn.query(`USE \`${DATASET_SCHEMA}\``);

    const [[lock]] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK(?, ?) AS acquired", [LOCK_NAME, LOCK_TIMEOUT_SECONDS]);
    if (lock?.acquired !== 1) throw new MigrationError(`Timed out after ${LOCK_TIMEOUT_SECONDS}s waiting for another instance to finish migrating`);
    locked = true;

    const local = readMigrationFiles({ migrationsFolder });
    const applied = await appliedMigrations(conn);

    if (applied.length === 0 && (await hasAppTables(conn))) {
      throw new MigrationError(
        `The ${DATASET_SCHEMA} database already has the app's tables but no migration history, so the first migration would fail or ` +
          `duplicate them. Check the database matches ${local[0]!.name}, then mark it as applied with \`pnpm db:baseline\` (docs/DB_MIGRATIONS.MD).`
      );
    }

    const appliedByName = new Map(applied.map(m => [m.name, m.hash]));
    const edited = local.filter(m => appliedByName.has(m.name) && !hashMatches(appliedByName.get(m.name)!, m.sql));
    if (edited.length) {
      throw new MigrationError(
        `Migration(s) edited after they were applied to this database: ${edited.map(m => m.name).join(", ")}. ` +
          "Put the edit back and make the change in a new migration instead (`pnpm db:generate`)."
      );
    }
    const localNames = new Set(local.map(m => m.name));
    const unknown = applied.filter(m => !localNames.has(m.name));
    if (unknown.length) {
      log.warn(
        `The database has migration(s) this version of the app does not know about (a newer version applied them?): ${unknown.map(m => m.name).join(", ")}`
      );
    }

    const pending = local.filter(m => !appliedByName.has(m.name));
    if (pending.length === 0) {
      log.info(`Database ${DATASET_SCHEMA} is up to date (${applied.length} migration(s) applied)`);
      return;
    }

    log.info(`Applying ${pending.length} migration(s) to ${DATASET_SCHEMA}: ${pending.map(m => m.name).join(", ")}`);
    try {
      await migrate(drizzle({ client: conn }), { migrationsFolder, migrationsTable: MIGRATIONS_TABLE });
    } catch (error) {
      const cause = error instanceof Error && error.cause instanceof Error ? `: ${error.cause.message}` : "";
      throw new MigrationError(`${error instanceof Error ? error.message.trim() : String(error)}${cause}`, { cause: error });
    }
    log.info(`Database ${DATASET_SCHEMA} migrated`);
  } finally {
    if (locked) await conn.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]).catch(() => {});
    await conn.end().catch(() => {});
  }
}

function hashMatches(hash: string, statements: string[]): boolean {
  return createHash("sha256").update(statements.join("--> statement-breakpoint")).digest("hex") === hash;
}

async function appliedMigrations(conn: mysql.Connection): Promise<AppliedMigration[]> {
  const [tables] = await conn.query<RowDataPacket[]>("SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?", [
    MIGRATIONS_TABLE
  ]);
  if (tables.length === 0) return [];
  const [rows] = await conn.query<AppliedMigration[]>(`SELECT name, hash FROM \`${MIGRATIONS_TABLE}\``);
  return rows;
}

async function hasAppTables(conn: mysql.Connection): Promise<boolean> {
  const names = Object.values(migrationTables).map(table => getTableName(table));
  const [rows] = await conn.query<RowDataPacket[]>("SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN (?)", [names]);
  return rows.length > 0;
}
