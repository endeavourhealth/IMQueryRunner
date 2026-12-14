import { JobStatus } from "~~/enums/JobStatus";

import { IMQType } from "@endeavour/vue-library";
import { type QueryRequest } from "@endeavour/vue-library/models";

import { type MySqlTableFn, bigint, boolean, date, datetime, index, int, json, mediumtext, primaryKey, varchar } from "drizzle-orm/mysql-core";

export const DATASET_SCHEMA = "dataset";

export function defineDatasetTables<TSchema extends string | undefined>(table: MySqlTableFn<TSchema>) {
  const jobTable = table(
    "job",
    {
      id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
      jobName: varchar("job_name", { length: 255 }),
      queryRequests: json("query_requests").$type<QueryRequest[]>(),
      startOfDaySnapshot: boolean("start_of_day_snapshot"),
      persistent: boolean("persistent"),
      useStartOfDaySnapshot: boolean("use_start_of_day_snapshot"),
      userId: varchar("user_id", { length: 45 }),
      queueDate: datetime("queue_date", { mode: "date" }),
      runDate: datetime("run_date", { mode: "date" }),
      finishDate: datetime("finish_date", { mode: "date" }),
      status: varchar("status", { length: 45 }).$type<JobStatus>(),
      error: json("error")
    },
    t => [index("idx_job_user_queue_date").on(t.userId, t.queueDate)]
  );

  const queryResultSetTable = table("query_result_set", {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    startTime: datetime("start_time", { mode: "date" }),
    endTime: datetime("end_time", { mode: "date" }),
    startOfDaySnapshot: boolean("start_of_day_snapshot"),
    persistent: boolean("persistent"),
    useStartOfDaySnapshot: boolean("use_start_of_day_snapshot"),
    jobId: bigint("job_id", { mode: "number" }).references(() => jobTable.id),
    userId: varchar("user_id", { length: 45 }),
    queryIri: varchar("query_iri", { length: 100 }),
    searchDate: date("search_date", { mode: "date" }),
    achievementDate: date("achievement_date", { mode: "date" })
  });

  const indicatorResultTable = table("indicator_result", {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    queryIri: varchar("query_iri", { length: 255 }),
    queryResultSetId: bigint("query_result_set_id", { mode: "number" }).references(() => queryResultSetTable.id),
    searchDate: date("search_date"),
    achievementDate: date("achievement_date"),
    startTime: datetime("start_time", { mode: "date" }),
    endTime: datetime("end_time", { mode: "date" }),
    startOfDaySnapshot: boolean("start_of_day_snapshot"),
    persistent: boolean("persistent"),
    useStartOfDaySnapshot: boolean("use_start_of_day_snapshot"),
    version: bigint("version", { mode: "number" })
  });

  const queryResultTable = table(
    "query_result",
    {
      id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
      queryIri: varchar("query_iri", { length: 255 }),
      queryResultSetId: bigint("query_result_set_id", { mode: "number" }).references(() => queryResultSetTable.id),
      indicatorResultId: bigint("indicator_result_id", { mode: "number" }).references(() => indicatorResultTable.id),
      searchDate: date("search_date"),
      achievementDate: date("achievement_date"),
      startTime: datetime("start_time", { mode: "date" }),
      endTime: datetime("end_time", { mode: "date" }),
      startOfDaySnapshot: boolean("start_of_day_snapshot"),
      persistent: boolean("persistent"),
      useStartOfDaySnapshot: boolean("use_start_of_day_snapshot"),
      version: bigint("version", { mode: "number" }),
      executedSQL: mediumtext("executed_sql"),
      /** Set when the daily cache copied this result: the original it came from. No foreign key, so the source job can still be deleted */
      cachedFromQueryResultId: bigint("cached_from_query_result_id", { mode: "number" }),
      queryType: varchar("query_type", { length: 255 }).$type<IMQType>(),
      status: varchar("status", { length: 45 }).$type<JobStatus>().notNull()
    },
    t => [
      index("idx_query_result_set_iri").on(t.queryResultSetId, t.queryIri),
      index("idx_query_result_daily_cache").on(t.queryIri, t.version, t.startOfDaySnapshot, t.status, t.endTime)
    ]
  );

  const queryDependencyTable = table(
    "query_dependency",
    {
      parentQueryResultId: bigint("parent_query_result_id", { mode: "number" })
        .notNull()
        .references(() => queryResultTable.id),
      subQueryResultId: bigint("sub_query_result_id", { mode: "number" })
        .notNull()
        .references(() => queryResultTable.id)
    },
    t => [primaryKey({ columns: [t.parentQueryResultId, t.subQueryResultId] }), index("idx_query_dependency_sub").on(t.subQueryResultId)]
  );

  const cohortResultsTable = table(
    "cohort_results",
    {
      queryResultId: bigint("query_result_id", { mode: "number" }).references(() => queryResultTable.id),
      entityId: bigint("entity_id", { mode: "number" }),
      entityOrgId: bigint("entity_org_id", { mode: "number" })
    },
    t => [index("idx_qr_entity").on(t.queryResultId, t.entityId)]
  );

  const datasetResultsTable = table(
    "dataset_results",
    {
      queryResultId: bigint("query_result_id", { mode: "number" }).references(() => queryResultTable.id),
      entityId: bigint("entity_id", { mode: "number" }),
      columnGroup: varchar("column_group", { length: 255 }),
      json: json("json"),
      entityOrgId: bigint("entity_org_id", { mode: "number" })
    },
    t => [index("idx_qr_entity").on(t.queryResultId, t.entityId)]
  );

  const patientExistsTable = table(
    "patient_exists",
    {
      queryIri: varchar("query_iri", { length: 512 }).notNull(),
      patientId: varchar("patient_id", { length: 64 }).notNull(),
      stepNo: int("step_no").notNull(),
      cteName: varchar("cte_name", { length: 128 }).notNull(),
      patientFound: boolean("patient_found").notNull()
    },
    t => [index("idx_patient_exists_iri_patient").on(t.queryIri, t.patientId)]
  );

  return {
    jobTable,
    queryResultSetTable,
    indicatorResultTable,
    queryResultTable,
    queryDependencyTable,
    datasetResultsTable,
    cohortResultsTable,
    patientExistsTable
  };
}
