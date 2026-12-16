import { emitQueueUpdate } from "#server/utils/queueEvents.ts";
import Logger from "#shared/logger";
import { ErrorCode, JobStatus } from "~~/enums";
import { type JobRequest } from "~~/models/JobRequest";
import { type IndicatorResult } from "~~/models/indicatorResult.schema";
import { type Job } from "~~/models/job.schema";
import { type PlannedQueryRequest } from "~~/models/jobQueueMessage.schema";
import { type QueryResult } from "~~/models/queryResult.schema";
import { type QueryResultSet } from "~~/models/queryResultSet.schema";

import { isArrayHasLength } from "@endeavour/vue-library";
import { IMQType } from "@endeavour/vue-library/enums";
import { type QueryRequest } from "@endeavour/vue-library/models";

import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { type MySqlTableWithColumns } from "drizzle-orm/mysql-core";

import { mysqlDb } from "../db/mysql";
import {
  cohortResultsTable,
  datasetResultsTable,
  indicatorResultTable,
  jobTable,
  patientExistsTable,
  queryDependencyTable,
  queryResultSetTable,
  queryResultTable
} from "../db/mysql/schema";
import QueryService from "../services/QueryService";
import { hashQueryRequest, resolveArgs, sortQueryRequestsByDependency } from "../utils/executeQuery";
import { TtlCache } from "../utils/memoryCache";

const LOG = Logger("server/helpers/mysqlHelper");

export async function createJobEntry(jobRequest: JobRequest, accessToken: string, userId: string): Promise<Job> {
  const queryRequestsForSql = [];
  for (const queryRequest of jobRequest.queryRequests) {
    const getQueryRequestForSQL = await QueryService.getQueryRequestForSQL(accessToken!, queryRequest);
    resolveArgs(getQueryRequestForSQL);
    queryRequestsForSql.push(getQueryRequestForSQL);
  }
  const orderedQueryRequests = await sortQueryRequestsByDependency(accessToken!, queryRequestsForSql);
  const now = getNow();
  const firstQueryName = queryRequestsForSql[0]?.query?.name;
  const queryJob = {
    jobName: jobRequest.jobName || (firstQueryName ? `Job ${firstQueryName}` : "Unnamed Job"),
    queryRequests: orderedQueryRequests,
    // The daily cache flags are stored in the start_of_day_snapshot columns
    startOfDaySnapshot: !!jobRequest.saveAsDailyCache,
    persistent: !!jobRequest.persistent,
    useStartOfDaySnapshot: !!jobRequest.useDailyCache,
    userId: userId,
    queueDate: now,
    status: JobStatus.QUEUED,
    error: null
  } as Job;

  const result = await mysqlDb.insert(jobTable).values(queryJob);
  if (!result?.[0]?.insertId) throw new Error("Failed to insert job into database");
  queryJob.id = result[0].insertId;
  emitQueueUpdate(userId, { jobId: queryJob.id, status: JobStatus.QUEUED });
  return queryJob;
}

/** The job, or undefined when there is none (e.g. it was deleted while its messages were still queued). For the queue consumer. */
export async function findJobById(jobId: number): Promise<Job | undefined> {
  const jobs = await mysqlDb.select().from(jobTable).where(eq(jobTable.id, jobId));
  // The job columns allow NULL in the database, but createJob always fills the ones Job requires
  return jobs[0] as Job | undefined;
}

export async function getJobById(jobId: number): Promise<Job> {
  const job = await findJobById(jobId);
  if (!job) {
    throw createError({ status: 400, statusText: ErrorCode.MissingDataError, message: "Queue job not found" });
  }
  return job;
}

/**
 * Loads a job only if it belongs to `userId`. A job owned by someone else is reported as not found (404),
 * so job ids cannot be probed. Use this for anything reachable from the API; `getJobById` is for the queue consumer.
 */
export async function getJobForUser(jobId: number, userId: string): Promise<Job> {
  const jobs = await mysqlDb
    .select()
    .from(jobTable)
    .where(and(eq(jobTable.id, jobId), eq(jobTable.userId, userId)));
  const job = jobs[0];
  if (!job) {
    throw createError({ status: 404, statusText: ErrorCode.MissingDataError, message: "Queue job not found" });
  }
  return job as Job;
}

/** Loads the jobs in `jobIds` that belong to `userId`, in one query. Ids that are missing or owned by someone else are simply absent. */
export async function getJobsForUser(jobIds: number[], userId: string): Promise<Job[]> {
  if (!jobIds.length) return [];
  const jobs = await mysqlDb
    .select()
    .from(jobTable)
    .where(and(inArray(jobTable.id, jobIds), eq(jobTable.userId, userId)));
  return jobs as Job[];
}

/** Rows removed per statement when clearing result tables, so a large cohort never holds one long lock. */
export const DELETE_BATCH_SIZE = 10000;

export async function deleteResultRowsInBatches(table: typeof cohortResultsTable | typeof datasetResultsTable, queryResultIds: number[]) {
  while (true) {
    const [header] = await mysqlDb.delete(table).where(inArray(table.queryResultId, queryResultIds)).limit(DELETE_BATCH_SIZE);
    if (header.affectedRows < DELETE_BATCH_SIZE) return;
  }
}

/**
 * Deletes a job and everything it produced (result rows, results, indicator results, result sets).
 * The bulk result rows are removed in batches first; each batch is its own statement and the job still exists
 * until the end, so a failure part-way can simply be retried. The remaining metadata is removed in one transaction.
 * A RUNNING job is refused because the worker is still writing to it: cancel it first.
 */
export async function deleteJobData(job: Job) {
  if (job.status === JobStatus.RUNNING) {
    throw createError({ status: 409, statusText: ErrorCode.InvalidRequestError, message: "Cancel the job before deleting it" });
  }

  const resultSetIds = (await mysqlDb.select({ id: queryResultSetTable.id }).from(queryResultSetTable).where(eq(queryResultSetTable.jobId, job.id))).map(
    r => r.id
  );

  const queryResultIds = resultSetIds.length
    ? (await mysqlDb.select({ id: queryResultTable.id }).from(queryResultTable).where(inArray(queryResultTable.queryResultSetId, resultSetIds))).map(r => r.id)
    : [];

  if (queryResultIds.length) {
    await deleteResultRowsInBatches(cohortResultsTable, queryResultIds);
    await deleteResultRowsInBatches(datasetResultsTable, queryResultIds);
  }

  // Child tables first: query_dependency references query_result, query_result references indicator_result and query_result_set,
  // indicator_result references query_result_set
  await mysqlDb.transaction(async tx => {
    if (queryResultIds.length) {
      await tx
        .delete(queryDependencyTable)
        .where(or(inArray(queryDependencyTable.parentQueryResultId, queryResultIds), inArray(queryDependencyTable.subQueryResultId, queryResultIds)));
    }
    if (resultSetIds.length) {
      await tx.delete(queryResultTable).where(inArray(queryResultTable.queryResultSetId, resultSetIds));
      await tx.delete(indicatorResultTable).where(inArray(indicatorResultTable.queryResultSetId, resultSetIds));
      await tx.delete(queryResultSetTable).where(inArray(queryResultSetTable.id, resultSetIds));
    }
    await tx.delete(jobTable).where(eq(jobTable.id, job.id));
  });
}

/**
 * Deletes every job owned by `userId`, with everything each one produced. RUNNING jobs are left alone (the worker is still writing to them)
 * and reported as skipped. Jobs are deleted one at a time, so a failure part-way leaves the rest intact and the call can simply be retried.
 */
export async function deleteAllJobsForUser(userId: string): Promise<{ deleted: number; skipped: number }> {
  const jobs = await mysqlDb.select().from(jobTable).where(eq(jobTable.userId, userId));
  let deleted = 0;
  let skipped = 0;
  for (const job of jobs) {
    if (job.status === JobStatus.RUNNING) {
      skipped++;
      continue;
    }
    await deleteJobData(job as Job);
    deleted++;
  }
  if (deleted) emitQueueUpdate(userId);
  return { deleted, skipped };
}

/** Row counts of completed results. Keyed by result id only, so callers must check job ownership before asking for a page. */
const resultCountCache = new TtlCache<number>(10 * 60 * 1000, 1000);

export interface PagedResults {
  result: any[];
  totalCount: number;
  page: number;
}

/**
 * Id of the completed result for `queryIri` in a job, taken from the earliest result set that has one. A job that stopped part way still has
 * the results of the queries that finished. Joins through query_result_set in a single query rather than loading the result sets first.
 */
export async function getQueryResultIdForJob(jobId: number, queryIri: string): Promise<number | undefined> {
  const rows = await mysqlDb
    .select({ id: queryResultTable.id })
    .from(queryResultTable)
    .innerJoin(queryResultSetTable, eq(queryResultTable.queryResultSetId, queryResultSetTable.id))
    .where(and(eq(queryResultSetTable.jobId, jobId), eq(queryResultTable.queryIri, queryIri), eq(queryResultTable.status, JobStatus.COMPLETED)))
    .orderBy(asc(queryResultSetTable.id), asc(queryResultTable.id))
    .limit(1);
  return rows[0]?.id;
}

/**
 * The position in `job.queryRequests` of the request a query result (the request's own or one of its sub queries') belongs to.
 * planJob creates one result set per request, in request order, so the result's set is the request at the same position.
 */
export async function getQueryRequestIndexForResult(jobId: number, queryResultId: number): Promise<number | undefined> {
  const [sets, results] = await Promise.all([
    mysqlDb.select({ id: queryResultSetTable.id }).from(queryResultSetTable).where(eq(queryResultSetTable.jobId, jobId)).orderBy(asc(queryResultSetTable.id)),
    mysqlDb.select({ queryResultSetId: queryResultTable.queryResultSetId }).from(queryResultTable).where(eq(queryResultTable.id, queryResultId))
  ]);
  const index = sets.findIndex(set => set.id === results[0]?.queryResultSetId);
  return index === -1 ? undefined : index;
}

export async function getDebugResultsPaged(queryIri: string, patientId: string, page: number = 1, size: number = 25): Promise<PagedResults> {
  const whereClause = and(eq(patientExistsTable.queryIri, queryIri), eq(patientExistsTable.patientId, patientId));
  const [result, totalResult] = await Promise.all([
    mysqlDb
      .select()
      .from(patientExistsTable)
      .where(whereClause)
      .limit(size)
      .offset((page - 1) * size),
    mysqlDb.select({ count: count() }).from(patientExistsTable).where(whereClause)
  ]);
  // Debug rows are rewritten each time the debug query runs, so the count is never cached
  return { result, totalCount: totalResult[0]?.count ?? 0, page };
}

/** One page of a completed COHORT or DATASET result. Row and count queries run together; the count is cached because a completed result never changes. */
export async function getQueryResultsPaged(queryResultId: number, queryType: IMQType, page: number = 1, size: number = 25): Promise<PagedResults> {
  const offset = (page - 1) * size;
  const table = queryType === IMQType.COHORT ? cohortResultsTable : queryType === IMQType.DATASET ? datasetResultsTable : undefined;
  if (!table) return { result: [], totalCount: 0, page };

  const whereClause = eq(table.queryResultId, queryResultId);
  const [result, totalCount] = await Promise.all([
    mysqlDb.select().from(table).where(whereClause).limit(size).offset(offset),
    resultCountCache.getOrLoad(
      `${queryType}:${queryResultId}`,
      async () => (await mysqlDb.select({ count: count() }).from(table).where(whereClause))[0]?.count ?? 0
    )
  ]);
  return { result, totalCount, page };
}

export async function getQueryResultRow(queryResultSetId: number, queryIri: string) {
  const queryResultRows = await mysqlDb
    .select()
    .from(queryResultTable)
    .where(and(eq(queryResultTable.queryIri, queryIri), eq(queryResultTable.queryResultSetId, queryResultSetId)));
  if (!isArrayHasLength(queryResultRows))
    throw createError({ status: 400, statusText: ErrorCode.MissingDataError, message: `Query result not found for query ${queryIri}` });
  return queryResultRows[0];
}

/**
 * The SQL that was run for `queryIri` in a job, taken from the earliest result set that has it: a query that never ran shares its iri with one
 * that did, but has no SQL. Undefined when the job has no such result; an empty string when it has one with no SQL recorded.
 */
export async function getExecutedSqlForJob(jobId: number, queryIri: string): Promise<string | undefined> {
  const rows = await mysqlDb
    .select({ executedSql: queryResultTable.executedSQL })
    .from(queryResultTable)
    .innerJoin(queryResultSetTable, eq(queryResultTable.queryResultSetId, queryResultSetTable.id))
    .where(and(eq(queryResultSetTable.jobId, jobId), eq(queryResultTable.queryIri, queryIri)))
    .orderBy(isNull(queryResultTable.executedSQL), asc(queryResultSetTable.id), asc(queryResultTable.id))
    .limit(1);
  return rows[0] ? (rows[0].executedSql ?? "") : undefined;
}

export async function updateJobStatus(jobId: number, jobStatus: JobStatus, userId: string, error: any = null) {
  const now = getNow();
  const set = {
    status: jobStatus
  } as Job;
  switch (jobStatus) {
    case JobStatus.RUNNING:
      set.runDate = now;
      break;
    case JobStatus.CANCELLED:
      set.finishDate = now;
      break;
    case JobStatus.COMPLETED:
      set.finishDate = now;
      break;
    case JobStatus.ERRORED:
      set.finishDate = now;
      set.error = serialiseJobError(error);
      break;
    default:
      throw new Error(`Invalid job status: ${jobStatus}`);
  }
  await mysqlDb.update(jobTable).set(set).where(eq(jobTable.id, jobId));
  emitQueueUpdate(userId, { jobId, status: jobStatus });
}

function serialiseJobError(error: any) {
  return error instanceof Error
    ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
        cause: (error as any).cause ?? null
      }
    : typeof error === "string"
      ? { message: error }
      : error;
}

/** Keeps the error of a job that carries on after a failed request, so the job shows it once it ends. Only the first error is kept. */
export async function recordJobError(jobId: number, error: unknown) {
  await mysqlDb
    .update(jobTable)
    .set({ error: serialiseJobError(error) })
    .where(and(eq(jobTable.id, jobId), isNull(jobTable.error)));
}

export async function createResultSetEntry(queryRequest: any, job: Job): Promise<QueryResultSet> {
  const queryResultSet = {
    // The daily cache flags are the job's, and every result created in this set copies them
    startOfDaySnapshot: job.startOfDaySnapshot,
    persistent: !!queryRequest.persistent,
    useStartOfDaySnapshot: job.useStartOfDaySnapshot,
    userId: job.userId, // probably not needed
    startTime: getNow(),
    jobId: job.id,
    queryIri: queryRequest.query.iri,
    searchDate: queryRequest?.argument.find((x: any) => x.parameter === "$searchDate").valueData as Date,
    achievementDate: queryRequest?.argument.find((x: any) => x.parameter === "$achievementDate").valueData as Date
  } as QueryResultSet;

  const result = await mysqlDb.insert(queryResultSetTable).values(queryResultSet);
  const queryResultSetId = result?.[0]?.insertId;
  queryResultSet.id = queryResultSetId!;
  LOG.debug(`Inserted query result set ${queryResultSet.id} for job ${job.id}`);
  return queryResultSet;
}

/**
 * Creates every request's result set and result (or indicator result) before any of them runs, so the whole job shows from the start, a
 * request that never gets to run still has a status, and each request can find the results of the job's other requests whatever order
 * they run in. Done once per job, before its requests are sent to the queue one message each.
 */
export async function planJob(job: Job): Promise<PlannedQueryRequest[]> {
  const planned: PlannedQueryRequest[] = [];
  for (const queryRequest of job.queryRequests) {
    const queryResultSet = await createResultSetEntry(queryRequest, job);
    const hashCodeVersion = hashQueryRequest(queryRequest);
    let indicatorResultId: number | null = null;
    if (queryRequest.query?.queryType === IMQType.INDICATOR) {
      indicatorResultId = await createIndicatorResultEntry(queryRequest, queryResultSet, hashCodeVersion);
    } else {
      await createQueryResultEntry(queryRequest, queryResultSet, hashCodeVersion);
    }
    planned.push({ queryRequest, queryResultSetId: queryResultSet.id!, indicatorResultId });
  }
  return planned;
}

/** A result set of the job, in the shape the runner works with. Fails if it does not belong to the job. */
export async function getResultSetForJob(queryResultSetId: number, job: Job): Promise<QueryResultSet> {
  const rows = await mysqlDb
    .select()
    .from(queryResultSetTable)
    .where(and(eq(queryResultSetTable.id, queryResultSetId), eq(queryResultSetTable.jobId, job.id)));
  const row = rows[0];
  if (!row) throw new Error(`Query result set ${queryResultSetId} not found for job ${job.id}`);
  return { ...row, userId: job.userId } as QueryResultSet;
}

/** Whether any of the job's result sets has not finished yet. A job is complete once none has. */
export async function hasOpenResultSets(jobId: number): Promise<boolean> {
  const rows = await mysqlDb
    .select({ total: count() })
    .from(queryResultSetTable)
    .where(and(eq(queryResultSetTable.jobId, jobId), isNull(queryResultSetTable.endTime)));
  return (rows[0]?.total ?? 0) > 0;
}

export async function createQueryResultEntry(queryRequest: QueryRequest, queryResultSet: QueryResultSet, hashCodeVersion: number, indicatorId?: number) {
  switch (queryRequest.query?.queryType) {
    case IMQType.COHORT:
    case IMQType.DATASET:
      const queryResult = {
        // A debug-patient result is never offered as daily cache
        startOfDaySnapshot: isDebugRequest(queryRequest) ? false : queryResultSet.startOfDaySnapshot,
        persistent: queryResultSet.persistent,
        useStartOfDaySnapshot: queryResultSet.useStartOfDaySnapshot,
        queryIri: queryRequest.query.iri,
        searchDate: queryResultSet.searchDate ? new Date(queryResultSet.searchDate) : null,
        achievementDate: queryResultSet.achievementDate ? new Date(queryResultSet.achievementDate) : null,
        indicatorResultId: indicatorId,
        queryResultSetId: queryResultSet.id,
        version: hashCodeVersion,
        queryType: queryRequest.query.queryType,
        status: JobStatus.QUEUED
      } as QueryResult;
      const result = await mysqlDb.insert(queryResultTable).values(queryResult);
      return result?.[0]?.insertId;

    default:
      throw new Error("Unsupported query type: " + queryRequest.query?.queryType);
  }
}

/** Records which query result used which sub query result. A pair already recorded (a result reused within the job) is skipped. */
export async function createQueryDependencies(dependencies: { parentQueryResultId: number; subQueryResultId: number }[]) {
  if (!dependencies.length) return;
  await mysqlDb.insert(queryDependencyTable).ignore().values(dependencies);
}

/** Marks the indicator's direct sub query results in its result set as belonging to that indicator. */
export async function linkQueryResultsToIndicator(indicatorResultId: number, queryResultSetId: number, queryIris: string[]) {
  if (!queryIris.length) return;
  await mysqlDb
    .update(queryResultTable)
    .set({ indicatorResultId })
    .where(and(eq(queryResultTable.queryResultSetId, queryResultSetId), inArray(queryResultTable.queryIri, queryIris)));
}

export async function createIndicatorResultEntry(queryRequest: QueryRequest, queryResultSet: QueryResultSet, hashCodeVersion: number) {
  const indicatorResult = {
    startOfDaySnapshot: queryResultSet.startOfDaySnapshot,
    persistent: queryResultSet.persistent,
    useStartOfDaySnapshot: queryResultSet.useStartOfDaySnapshot,
    queryIri: queryRequest.query?.iri,
    searchDate: queryResultSet.searchDate ? new Date(queryResultSet.searchDate) : null,
    achievementDate: queryResultSet.achievementDate ? new Date(queryResultSet.achievementDate) : null,
    queryResultSetId: queryResultSet.id,
    version: hashCodeVersion
  } as IndicatorResult;
  const result = await mysqlDb.insert(indicatorResultTable).values(indicatorResult);
  return result?.[0]?.insertId;
}

export async function markQueryResultRunning(id: number, queryResultSet: QueryResultSet) {
  await mysqlDb.update(queryResultTable).set({ status: JobStatus.RUNNING, startTime: getNow() }).where(eq(queryResultTable.id, id));
  emitQueueUpdate(queryResultSet.userId, { jobId: queryResultSet.jobId });
}

export async function markQueryResultCompleted(id: number, queryResultSet: QueryResultSet) {
  await mysqlDb.update(queryResultTable).set({ status: JobStatus.COMPLETED, endTime: getNow() }).where(eq(queryResultTable.id, id));
  emitQueueUpdate(queryResultSet.userId, { jobId: queryResultSet.jobId });
}

async function getResultSetIdsForJob(jobId: number) {
  return (await mysqlDb.select({ id: queryResultSetTable.id }).from(queryResultSetTable).where(eq(queryResultSetTable.jobId, jobId))).map(r => r.id);
}

/**
 * After a request of a job has failed and the job carries on: what was running failed, and so did the request's own query if it never
 * started. Its sub queries that never started stay queued, as a later request may still run them. Ends the request's result set.
 */
export async function failRequest(jobId: number, queryResultSetId: number, queryIri: string | undefined, indicatorResultId?: number | null) {
  const resultSetIds = await getResultSetIdsForJob(jobId);
  if (!resultSetIds.length) return;
  const now = getNow();
  await mysqlDb
    .update(queryResultTable)
    .set({ status: JobStatus.ERRORED, endTime: now })
    .where(and(inArray(queryResultTable.queryResultSetId, resultSetIds), eq(queryResultTable.status, JobStatus.RUNNING)));
  if (queryIri) {
    await mysqlDb
      .update(queryResultTable)
      .set({ status: JobStatus.ERRORED, endTime: now })
      .where(
        and(eq(queryResultTable.queryResultSetId, queryResultSetId), eq(queryResultTable.queryIri, queryIri), eq(queryResultTable.status, JobStatus.QUEUED))
      );
  }
  await updateWithEndTime(queryResultSetId, queryResultSetTable);
  if (indicatorResultId) await updateWithEndTime(indicatorResultId, indicatorResultTable);
}

/** After a job has failed: what was running failed with it, what was still waiting never ran. */
export async function closeOpenQueryResults(jobId: number) {
  const resultSetIds = await getResultSetIdsForJob(jobId);
  if (!resultSetIds.length) return;
  const inJob = inArray(queryResultTable.queryResultSetId, resultSetIds);
  await mysqlDb
    .update(queryResultTable)
    .set({ status: JobStatus.ERRORED, endTime: getNow() })
    .where(and(inJob, eq(queryResultTable.status, JobStatus.RUNNING)));
  await mysqlDb
    .update(queryResultTable)
    .set({ status: JobStatus.CANCELLED })
    .where(and(inJob, eq(queryResultTable.status, JobStatus.QUEUED)));
}

export async function updateWithStartTime(id: number, table: MySqlTableWithColumns<any>) {
  await mysqlDb
    .update(table)
    .set({
      startTime: getNow()
    })
    .where(eq(table.id, id));
}

export async function updateWithEndTime(id: number, table: MySqlTableWithColumns<any>) {
  await mysqlDb
    .update(table)
    .set({
      endTime: getNow()
    })
    .where(eq(table.id, id));
}

export async function updateWithSQL(id: number, table: MySqlTableWithColumns<any>, sql: string) {
  await mysqlDb
    .update(table)
    .set({
      executedSQL: sql
    })
    .where(eq(table.id, id));
}

function isDebugRequest(queryRequest: QueryRequest): boolean {
  return !!queryRequest.argument?.some(arg => arg.parameter === "$debugPatientId");
}

/** What the daily cache needs to know about a result to copy it */
export interface CacheSourceResult {
  id: number;
  queryIri: string;
  version: number;
  queryType: IMQType;
  executedSQL: string | null;
  cachedFromQueryResultId: number | null;
}

const cacheSourceColumns = {
  id: queryResultTable.id,
  queryIri: queryResultTable.queryIri,
  version: queryResultTable.version,
  queryType: queryResultTable.queryType,
  executedSQL: queryResultTable.executedSQL,
  cachedFromQueryResultId: queryResultTable.cachedFromQueryResultId
};

/** Start of the UTC day `today` (YYYY-MM-DD) and of the day after, matching `getToday()` */
export function getDayBounds(today: string): { start: Date; end: Date } {
  const start = new Date(`${today}T00:00:00.000Z`);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

/**
 * The most recent result offered as daily cache for this query and arguments that completed on `today`, from any user's job other than
 * `currentJobId` (results within a job are already shared through `getQueryResultIfExistsInJob`). See docs/DAILY_CACHE.MD §5.3.
 */
export async function findDailyCacheResult(iri: string, version: number, today: string, currentJobId: number): Promise<CacheSourceResult | undefined> {
  const { start, end } = getDayBounds(today);
  const rows = await mysqlDb
    .select(cacheSourceColumns)
    .from(queryResultTable)
    .innerJoin(queryResultSetTable, eq(queryResultTable.queryResultSetId, queryResultSetTable.id))
    .where(
      and(
        eq(queryResultTable.queryIri, iri),
        eq(queryResultTable.version, version),
        eq(queryResultTable.startOfDaySnapshot, true),
        eq(queryResultTable.status, JobStatus.COMPLETED),
        gte(queryResultTable.endTime, start),
        lt(queryResultTable.endTime, end),
        ne(queryResultSetTable.jobId, currentJobId)
      )
    )
    .orderBy(desc(queryResultTable.endTime))
    .limit(1);
  return rows[0] as CacheSourceResult | undefined;
}

export async function getCacheSourceResults(ids: number[]): Promise<CacheSourceResult[]> {
  if (!ids.length) return [];
  return (await mysqlDb.select(cacheSourceColumns).from(queryResultTable).where(inArray(queryResultTable.id, ids))) as CacheSourceResult[];
}

/** The query_dependency edges whose parent is one of `parentIds` */
export async function getQueryDependencies(parentIds: number[]): Promise<{ parentQueryResultId: number; subQueryResultId: number }[]> {
  if (!parentIds.length) return [];
  return mysqlDb
    .select({ parentQueryResultId: queryDependencyTable.parentQueryResultId, subQueryResultId: queryDependencyTable.subQueryResultId })
    .from(queryDependencyTable)
    .where(inArray(queryDependencyTable.parentQueryResultId, parentIds));
}

function resultTableFor(queryType: IMQType) {
  if (queryType === IMQType.COHORT) return { table: cohortResultsTable, name: "dataset.cohort_results", columns: "entity_id, entity_org_id" };
  if (queryType === IMQType.DATASET)
    return { table: datasetResultsTable, name: "dataset.dataset_results", columns: "entity_id, column_group, json, entity_org_id" };
  throw new Error("Unsupported query type for the daily cache: " + queryType);
}

/**
 * Copies the result rows of `sourceId` to `targetId`, server side, about `DELETE_BATCH_SIZE` rows per statement so none holds a long lock.
 * Batches are ranges of entity_id (idx_qr_entity), so an entity with several rows is always copied whole. Returns the rows copied.
 */
export async function copyResultRows(sourceId: number, targetId: number, queryType: IMQType): Promise<number> {
  const { table, name, columns } = resultTableFor(queryType);
  let copied = 0;
  let lower: number | undefined;
  while (true) {
    const after = lower === undefined ? undefined : gt(table.entityId, lower);
    // The last entity id of this batch, or none when what is left fits in one
    const boundary = await mysqlDb
      .select({ entityId: table.entityId })
      .from(table)
      .where(and(eq(table.queryResultId, sourceId), after))
      .orderBy(asc(table.entityId))
      .limit(1)
      .offset(DELETE_BATCH_SIZE - 1);
    const upper = boundary[0]?.entityId ?? undefined;
    const conditions = [sql`query_result_id = ${sourceId}`];
    if (lower !== undefined) conditions.push(sql`entity_id > ${lower}`);
    if (upper !== undefined) conditions.push(sql`entity_id <= ${upper}`);
    const [header]: any = await mysqlDb.execute(
      sql`INSERT INTO ${sql.raw(name)} (query_result_id, ${sql.raw(columns)}) SELECT ${targetId}, ${sql.raw(columns)} FROM ${sql.raw(name)} WHERE ${sql.join(conditions, sql` AND `)}`
    );
    copied += header?.affectedRows ?? 0;
    if (upper === undefined) return copied;
    lower = upper;
  }
}

/** Creates a completed-on-copy result in `queryResultSet` for a sub result found in a cached result's tree. Starts as RUNNING. */
export async function createCopiedQueryResultEntry(source: CacheSourceResult, queryResultSet: QueryResultSet): Promise<number> {
  const now = getNow();
  const result = await mysqlDb.insert(queryResultTable).values({
    startOfDaySnapshot: queryResultSet.startOfDaySnapshot,
    persistent: queryResultSet.persistent,
    useStartOfDaySnapshot: queryResultSet.useStartOfDaySnapshot,
    queryIri: source.queryIri,
    searchDate: queryResultSet.searchDate ? new Date(queryResultSet.searchDate) : null,
    achievementDate: queryResultSet.achievementDate ? new Date(queryResultSet.achievementDate) : null,
    queryResultSetId: queryResultSet.id,
    version: source.version,
    queryType: source.queryType,
    status: JobStatus.RUNNING,
    startTime: now
  });
  const id = result?.[0]?.insertId;
  if (!id) throw new Error("Failed to insert copied query result");
  return id;
}

/** Completes a result copied from the daily cache: its SQL is the source's, and it points at the original result */
export async function markQueryResultCopied(id: number, source: CacheSourceResult, queryResultSet: QueryResultSet) {
  await mysqlDb
    .update(queryResultTable)
    .set({
      status: JobStatus.COMPLETED,
      endTime: getNow(),
      executedSQL: source.executedSQL,
      cachedFromQueryResultId: source.cachedFromQueryResultId ?? source.id
    })
    .where(eq(queryResultTable.id, id));
  emitQueueUpdate(queryResultSet.userId, { jobId: queryResultSet.jobId });
}

/**
 * Undoes a copy that failed part way: removes its rows, and then the result itself if the copy created it, or puts it back to `status`
 * (QUEUED for a result still to run, RUNNING for one its caller goes on to compute).
 */
export async function discardCopiedQueryResult(id: number, queryType: IMQType, created: boolean, status: JobStatus.QUEUED | JobStatus.RUNNING) {
  const { table } = resultTableFor(queryType);
  await deleteResultRowsInBatches(table, [id]);
  if (created) await mysqlDb.delete(queryResultTable).where(eq(queryResultTable.id, id));
  else
    await mysqlDb
      .update(queryResultTable)
      .set({ status, executedSQL: null, cachedFromQueryResultId: null, endTime: null, ...(status === JobStatus.QUEUED ? { startTime: null } : {}) })
      .where(eq(queryResultTable.id, id));
}

export function getToday() {
  return new Date().toISOString().slice(0, 10);
}

export function getNow() {
  return new Date();
}

/** The distinct entity ids of a completed COHORT or DATASET result, as strings. */
export async function getResultEntityIds(queryResultId: number, queryType: IMQType): Promise<string[]> {
  const table = queryType === IMQType.COHORT ? cohortResultsTable : queryType === IMQType.DATASET ? datasetResultsTable : undefined;
  if (!table) return [];
  const rows = await mysqlDb.selectDistinct({ entityId: table.entityId }).from(table).where(eq(table.queryResultId, queryResultId));
  return rows.map(r => String(r.entityId));
}
