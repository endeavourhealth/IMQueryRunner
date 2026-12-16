import { bigint, mysqlSchema, mysqlTable, varchar } from "drizzle-orm/mysql-core";

import { DATASET_SCHEMA, defineDatasetTables } from "./datasetTables";

export const {
  jobTable,
  queryResultSetTable,
  indicatorResultTable,
  queryResultTable,
  queryDependencyTable,
  datasetResultsTable,
  cohortResultsTable,
  patientExistsTable
} = defineDatasetTables(mysqlSchema(DATASET_SCHEMA).table);

export const organization = mysqlTable("organization", {
  id: bigint({ mode: "number" }).notNull().primaryKey(),
  odsCode: varchar("ods_code", { length: 50 }),
  name: varchar("name", { length: 255 }),
  typeCode: varchar("type_code", { length: 50 }),
  typeDesc: varchar("type_desc", { length: 255 }),
  postcode: varchar("postcode", { length: 10 }),
  parentOrganizationId: bigint("parent_organization_id", { mode: "number" })
});
