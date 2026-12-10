import * as migrationTables from "~~/server/db/migrations.schema";
import * as schema from "~~/server/db/mysql/schema";

import { getTableName } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { describe, expect, it } from "vitest";

describe("dataset tables", () => {
  it("declares the same tables for the app (in the dataset schema) and for drizzle-kit (without one)", () => {
    const app = [
      schema.jobTable,
      schema.queryResultSetTable,
      schema.indicatorResultTable,
      schema.queryResultTable,
      schema.queryDependencyTable,
      schema.datasetResultsTable,
      schema.cohortResultsTable,
      schema.patientExistsTable
    ];
    const kit = Object.values(migrationTables);
    expect(kit.map(t => getTableName(t)).sort()).toEqual(app.map(t => getTableName(t)).sort());
    for (const table of app) expect(getTableConfig(table).schema).toBe("dataset");
    for (const table of kit) expect(getTableConfig(table).schema).toBeUndefined();
  });
});
