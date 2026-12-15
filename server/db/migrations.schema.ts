import { mysqlTable } from "drizzle-orm/mysql-core";

import { defineDatasetTables } from "./mysql/datasetTables";

export const {
  jobTable,
  queryResultSetTable,
  indicatorResultTable,
  queryResultTable,
  queryDependencyTable,
  datasetResultsTable,
  cohortResultsTable,
  patientExistsTable
} = defineDatasetTables(mysqlTable);
