import { JobStatus } from "~~/enums/JobStatus";

import { IMQType } from "@endeavour/vue-library";
import { type QueryRequest } from "@endeavour/vue-library/models";

import { type MySqlTableFn, customType, date, datetime, index, int, json, mediumtext, primaryKey, tinyint, varchar } from "drizzle-orm/mysql-core";

export const DATASET_SCHEMA = "dataset";

const tinyint1 = customType<{ data: number }>({
  dataType: () => "tinyint(1)"
});

export function defineDatasetTables<TSchema extends string | undefined>(table: MySqlTableFn<TSchema>) {
  const jobTable = table(
    "job",
    {
      id: int("id").autoincrement().notNull().primaryKey(),
      jobName: varchar("job_name", { length: 255 }).notNull(),
      queryRequests: json("query_requests").$type<QueryRequest[]>().notNull(),
      startOfDaySnapshot: tinyint1("start_of_day_snapshot").notNull(),
      persistent: tinyint1("persistent").notNull(),
      useStartOfDaySnapshot: tinyint1("use_start_of_day_snapshot").notNull(),
      userId: varchar("user_id", { length: 45 }).notNull(),
      queueDate: datetime("queue_date", { mode: "date", fsp: 6 }).notNull(),
      runDate: datetime("run_date", { mode: "date", fsp: 6 }).notNull(),
      finishDate: datetime("finish_date", { mode: "date", fsp: 6 }),
      status: varchar("status", { length: 45 }).$type<JobStatus>().notNull(),
      error: json("error")
    },
    t => [index("idx_job_user_queue_date").on(t.userId, t.queueDate)]
  );

  const queryResultSetTable = table("query_result_set", {
    id: int("id").autoincrement().notNull().primaryKey(),
    startTime: datetime("start_time", { mode: "date", fsp: 6 }).notNull(),
    endTime: datetime("end_time", { mode: "date", fsp: 6 }),
    startOfDaySnapshot: tinyint1("start_of_day_snapshot").notNull(),
    persistent: tinyint1("persistent").notNull(),
    useStartOfDaySnapshot: tinyint1("use_start_of_day_snapshot").notNull(),
    queryIri: varchar("query_iri", { length: 255 }).notNull(),
    searchDate: date("search_date", { mode: "date" }),
    achievementDate: date("achievement_date", { mode: "date" }),
    jobId: int("job_id").notNull()
  });

  const indicatorResultTable = table("indicator_result", {
    id: int("id").autoincrement().notNull().primaryKey(),
    queryIri: varchar("query_iri", { length: 255 }).notNull(),
    queryResultSetId: int("query_result_set_id"),
    searchDate: date("search_date"),
    achievementDate: date("achievement_date"),
    startTime: datetime("start_time", { mode: "date", fsp: 6 }),
    endTime: datetime("end_time", { mode: "date", fsp: 6 }),
    startOfDaySnapshot: tinyint1("start_of_day_snapshot").notNull(),
    persistent: tinyint1("persistent").notNull(),
    useStartOfDaySnapshot: tinyint1("use_start_of_day_snapshot").notNull(),
    version: int("version").notNull()
  });

  const queryResultTable = table(
    "query_result",
    {
      id: int("id").autoincrement().notNull().primaryKey(),
      queryIri: varchar("query_iri", { length: 255 }).notNull(),
      queryResultSetId: int("query_result_set_id"),
      indicatorResultId: int("indicator_result_id"),
      searchDate: date("search_date"),
      achievementDate: date("achievement_date"),
      startTime: datetime("start_time", { mode: "date", fsp: 6 }),
      endTime: datetime("end_time", { mode: "date", fsp: 6 }),
      startOfDaySnapshot: tinyint1("start_of_day_snapshot").notNull(),
      persistent: tinyint1("persistent").notNull(),
      useStartOfDaySnapshot: tinyint1("use_start_of_day_snapshot").notNull(),
      executedSQL: mediumtext("executed_sql"),
      /** Set when the daily cache copied this result: the original it came from. No foreign key, so the source job can still be deleted */
      cachedFromQueryResultId: int("cached_from_query_result_id"),
      version: int("version").notNull(),
      queryType: varchar("query_type", { length: 255 }).$type<IMQType>().notNull(),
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
      parentQueryResultId: int("parent_query_result_id").notNull(),
      subQueryResultId: int("sub_query_result_id").notNull()
    },
    t => [primaryKey({ columns: [t.parentQueryResultId, t.subQueryResultId] }), index("idx_query_dependency_sub").on(t.subQueryResultId)]
  );

  const datasetResultsTable = table(
    "dataset_results",
    {
      queryResultId: int("query_result_id").notNull(),
      entityId: int("entity_id").notNull(),
      columnGroup: varchar("column_group", { length: 255 }).notNull(),
      json: json("json").notNull(),
      entityOrgId: int("entity_org_id").notNull()
    },
    t => [index("idx_qr_entity").on(t.queryResultId, t.entityId)]
  );

  const cohortResultsTable = table(
    "cohort_results",
    {
      queryResultId: int("query_result_id").notNull(),
      entityId: int("entity_id").notNull(),
      entityOrgId: int("entity_org_id").notNull()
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
      patientFound: tinyint1("patient_found").notNull()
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
