<template>
  <div class="flex-auto overflow-auto">
    <div class="h-[calc(100% - 3.5rem)] overflow-auto">
      <div class="flex h-full flex-auto flex-col flex-nowrap overflow-auto bg-(--p-content-background)">
        <div class="flex gap-4 m-2">
          <div class="flex gap-1 m-0">
            <Button class="flex" severity="secondary" icon="fa-solid fa-arrows-rotate" label="Refresh" @click="refresh" />
            <Select v-model="selectedInterval" :options="intervalList" optionLabel="name" placeholder="Refresh options"></Select>
          </div>
          <Button class="flex" icon="fa-solid fa-magnifying-glass" label="Create job" @click="runQuery" />
          <Button
            class="flex"
            severity="secondary"
            :icon="reportProgress ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-arrow-down'"
            :label="reportProgress ? `Running report ${reportProgress.done}/${reportProgress.total}` : 'Query reports'"
            :disabled="!!reportProgress"
            aria-haspopup="true"
            aria-controls="query-report-menu"
            @click="reportMenu.toggle($event)"
          />
          <Menu ref="reportMenu" id="query-report-menu" :model="reportMenuItems" :popup="true" />
        </div>
        <transition name="fade">
          <TreeTable
            v-model:expandedKeys="expandedKeys"
            :value="nodes"
            :paginator="true"
            :first="(page - 1) * rows"
            :rows="rows"
            :scrollable="true"
            scrollHeight="flex"
            @page="onPage($event)"
            :lazy="true"
            :totalRecords="totalCount"
            :rows-per-page-options="[rowsOriginal, rowsOriginal * 2, rowsOriginal * 4, rowsOriginal * 8]"
            :loading="searchLoading"
            :paginatorTemplate="'FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown'"
            data-testid="job-table"
          >
            <template #empty>None</template>
            <Column field="name" header="Name" :expander="true">
              <template #body="{ node }: { node: QueueNode }">
                <span v-if="node.data.kind === 'job'">{{ node.data.job.jobName }}</span>
                <span
                  v-else
                  :data-node-key="node.key"
                  :class="{ 'rounded bg-(--p-highlight-background) px-1 transition-colors': highlightedKey === node.key }"
                  >{{ node.data.summary.queryName }}</span
                >
              </template>
            </Column>
            <Column field="count" header="Count">
              <template #body="{ node }: { node: QueueNode }">
                <span v-if="node.data.kind === 'query'">{{ node.data.summary.totalCount }}</span>
              </template>
            </Column>
            <Column v-if="adminView" header="User">
              <template #body="{ node }: { node: QueueNode }">
                <span v-if="node.data.kind === 'job'">{{ node.data.job.userId }}</span>
              </template>
            </Column>
            <Column field="queuedAt" header="Queued/Started">
              <template #body="{ node }: { node: QueueNode }">
                <span v-if="node.data.kind === 'job'">{{ node.data.job.queueDate ? getDisplayDateTime(node.data.job.queueDate) : "-" }}</span>
                <span v-else>{{ node.data.summary.startTime ? getDisplayDateTime(node.data.summary.startTime) : "-" }}</span>
              </template>
            </Column>
            <Column field="stoppedAt" header="Finished">
              <template #body="{ node }: { node: QueueNode }">
                <span v-if="node.data.kind === 'job'">{{ node.data.job.finishDate ? getDisplayDateTime(node.data.job.finishDate) : "-" }}</span>
                <span v-else>{{ node.data.summary.endTime ? getDisplayDateTime(node.data.summary.endTime) : "-" }}</span>
              </template>
            </Column>
            <Column field="runTime" header="Run time">
              <template #body="{ node }: { node: QueueNode }">
                <span v-if="node.data.kind === 'job'">{{ node.data.job.finishDate ? getDisplayRunTime(node.data.job) : "-" }}</span>
                <span v-else>{{ getDisplayRunSeconds(node.data.summary) }}</span>
              </template>
            </Column>
            <Column field="status" header="Status">
              <template #body="{ node }: { node: QueueNode }">
                <Tag
                  v-if="node.data.kind === 'job'"
                  :severity="node.data.job.status ? getStatusSeverity(node.data.job.status) : '-'"
                  :value="node.data.job.status"
                />
                <span v-else class="inline-flex items-center gap-1">
                  <Tag :severity="getStatusSeverity(node.data.summary.status)" :value="node.data.summary.status" />
                  <Tag
                    v-if="node.data.summary.fromDailyCache"
                    v-tooltip.bottom="getCachedTooltip(node.data.summary)"
                    severity="secondary"
                    value="CACHED"
                    :class="{ 'cursor-pointer': !!node.data.summary.cachedFrom?.jobId }"
                    @click="showCacheSource(node.data.summary)"
                    data-testid="cached-tag"
                  />
                </span>
              </template>
            </Column>
            <Column :pt="{ columnHeaderContent: { class: 'justify-end' } }">
              <template #header>
                <Button
                  severity="danger"
                  outlined
                  size="small"
                  icon="fa-solid fa-trash"
                  label="Clear all jobs"
                  :loading="clearing"
                  :disabled="!jobs.length"
                  @click="confirmClearAll"
                  data-testid="job-table-clear"
                />
              </template>
              <template #body="{ node }: { node: QueueNode }">
                <ActionButtons
                  v-if="node.data.kind === 'job'"
                  :job="node.data.job"
                  :resultSummary="getResultSummaries(node.data.job.id)"
                  @cancel-query="cancelJob"
                  @go-to-query="goToQuery"
                  @view-query-results="viewQueryResults"
                  @delete-query="deleteJob"
                  @requeue-query="requeueJob"
                />
                <div v-else class="flex items-center gap-1">
                  <Button
                    icon="fa-duotone fa-solid fa-magnifying-glass"
                    class="p-button-rounded p-button-text p-button-plain"
                    @click="goToQuery(node.data.summary.queryIri)"
                    v-tooltip.top="'View query'"
                  />
                  <Button
                    v-if="node.data.summary.queryType !== IMQType.INDICATOR && node.data.summary.status === JobStatus.COMPLETED"
                    icon="fa-duotone fa-solid fa-list"
                    class="p-button-rounded p-button-text p-button-plain"
                    @click="viewSummaryResults(node.data.job.id, node.data.summary)"
                    v-tooltip.left="'View results'"
                    data-testid="view-query-results-button"
                  />
                  <Button
                    v-if="node.data.summary.queryType !== IMQType.INDICATOR && node.data.summary.status === JobStatus.COMPLETED"
                    icon="fa-duotone fa-solid fa-diagram-venn"
                    class="p-button-rounded p-button-text p-button-plain"
                    @click="openComparison(node.data.job.id, node.data.summary)"
                    v-tooltip.left="'Compare with CSV'"
                    data-testid="compare-query-button"
                  />
                  <Button
                    v-if="node.data.summary.queryType !== IMQType.INDICATOR && node.data.summary.status === JobStatus.ERRORED"
                    icon="fa-duotone fa-solid fa-code"
                    class="p-button-rounded p-button-text p-button-plain"
                    @click="viewSummaryResults(node.data.job.id, node.data.summary)"
                    v-tooltip.left="'View executed SQL'"
                  />
                </div>
              </template>
            </Column>
          </TreeTable>
        </transition>
      </div>
    </div>
    <QueryComparisonDialog
      v-if="comparisonTarget"
      v-model:visible="showComparisonDialog"
      :jobId="comparisonTarget.jobId"
      :queryIri="comparisonTarget.queryIri"
      :queryType="comparisonTarget.queryType"
    />
    <ArgumentDisplayDialog :arguments="currentArguments" :show-footer-buttons="false" v-model:showDialog="showArgumentDisplay" />
    <QueryReportDialog :suite="reportSuite" v-model:showDialog="showReportDialog" @run="options => reportSuite && runReport(reportSuite, options)" />
  </div>
</template>

<script setup lang="ts">
import { QUERY_REPORT_SUITES, subQueryLookup } from "#shared/queryReport";
import type { QueryReportSuite } from "#shared/queryReport";
import ActionButtons from "~/components/queryRunner/ActionButtons.vue";
import ArgumentDisplayDialog from "~/components/queryRunner/ArgumentDisplayDialog.vue";
import QueryComparisonDialog from "~/components/queryRunner/QueryComparisonDialog.vue";
import QueryReportDialog from "~/components/queryRunner/QueryReportDialog.vue";
import { runQueryReport } from "~/utils/queryReport";
import type { QueryReportOptions } from "~/utils/queryReport";
import { JobStatus } from "~~/enums";
import type { Job, QueryResultSummary, QueueUpdate } from "~~/models";

import type { Ref } from "vue";
import { nextTick, onMounted, ref } from "vue";

import { IMQType } from "@endeavour/vue-library/enums";
import type { Argument } from "@endeavour/vue-library/models";
import { useUserStore } from "@endeavour/vue-library/stores";

import type { MenuItem } from "primevue/menuitem";
import type { TreeTableExpandedKeys } from "primevue/treetable";
import type { Socket } from "socket.io-client";

definePageMeta({
  requiresAuth: true,
  requiresRole: ["EXECUTOR", "ADMIN"]
});

const userStore = useUserStore();
const confirm = useConfirm();
const toast = useToast();

// Created on demand: the library is only downloaded, and a connection only opened, when "auto" refresh is selected
let socket: Socket | undefined;
let disposed = false;

const jobs: Ref<Job[]> = ref([]);
const resultSummaries: Ref<{ jobId: number; resultsSummary: QueryResultSummary[]; error?: string }[]> = ref([]);
const loading = ref(true);
const searchLoading = ref(false);
const totalCount = ref(0);
const page = ref(1);
const rows = ref(25);
const rowsOriginal = ref(25);
const selectedQuery: Ref<Job | undefined> = ref();
const showQueryResults = ref(false);
const websocketIsConnected = ref(false);
const transport = ref("N/A");
const showArgumentDisplay = ref(false);
const currentArguments: Ref<Argument[]> = ref([]);
const reportMenu = ref();
const reportProgress: Ref<{ done: number; total: number } | undefined> = ref();
const reportSuite: Ref<QueryReportSuite | undefined> = ref();
const showReportDialog = ref(false);
// Each suite asks for its options (organisations, search date, single job) before it runs
const reportMenuItems: MenuItem[] = (Object.keys(QUERY_REPORT_SUITES) as QueryReportSuite[]).map(suite => ({
  label: QUERY_REPORT_SUITES[suite].label,
  command: () => {
    reportSuite.value = suite;
    showReportDialog.value = true;
  }
}));
const adminView = false; //TODO: determine admin view based on user role and preference

type QueueNodeData = { kind: "job"; job: Job } | { kind: "query"; job: Job; summary: QueryResultSummary };

interface QueueNode {
  key: string;
  data: QueueNodeData;
  leaf: boolean;
  children: QueueNode[];
}

const expandedKeys: Ref<TreeTableExpandedKeys> = ref({});

// Children are only built for expanded nodes: a sub query shared by several queries appears under each of them, so building the whole
// tree up front could be far larger than what is ever looked at. Keys are paths, so a shared sub query gets a different key under each parent.
const nodes = computed(() => jobs.value.map(jobNode));

function topLevelSummaries(job: Job, summaries: QueryResultSummary[]): QueryResultSummary[] {
  return [...new Set(job.queryRequests.map(queryRequest => queryRequest.query?.iri))]
    .map(iri => summaries.find(summary => summary.queryIri === iri))
    .filter((summary): summary is QueryResultSummary => !!summary);
}

function jobKey(job: Job): string {
  return `job-${job.id}`;
}

function queryKey(parentKey: string, summary: QueryResultSummary): string {
  return `${parentKey}/${summary.queryResultId ?? `indicator-${summary.indicatorResultId}`}`;
}

function jobNode(job: Job): QueueNode {
  const key = jobKey(job);
  const summaries = getResultSummaries(job.id) ?? [];
  const subQueriesOf = subQueryLookup(summaries);
  const topLevel = topLevelSummaries(job, summaries);
  return {
    key,
    data: { kind: "job", job },
    leaf: !topLevel.length,
    children: expandedKeys.value[key] ? topLevel.map(summary => queryNode(key, job, summary, subQueriesOf)) : []
  };
}

function queryNode(parentKey: string, job: Job, summary: QueryResultSummary, subQueriesOf: (summary: QueryResultSummary) => QueryResultSummary[]): QueueNode {
  const key = queryKey(parentKey, summary);
  const subQueries = subQueriesOf(summary);
  return {
    key,
    data: { kind: "query", job, summary },
    leaf: !subQueries.length,
    children: expandedKeys.value[key] ? subQueries.map(sub => queryNode(key, job, sub, subQueriesOf)) : []
  };
}

/**
 * The tree keys from the job down to the result `queryResultId`, along the shortest path, the same keys `jobNode` and `queryNode` give
 * them. Undefined when the job's tree does not hold that result.
 */
function pathToResult(job: Job, queryResultId: number): string[] | undefined {
  const summaries = getResultSummaries(job.id) ?? [];
  const subQueriesOf = subQueryLookup(summaries);
  const root = jobKey(job);
  const queue = topLevelSummaries(job, summaries).map(summary => ({ summary, path: [root, queryKey(root, summary)] }));
  // A sub query shared by several queries is reached more than once: the first time is the shortest path, and it also ends any cycle
  const seen = new Set<QueryResultSummary>(queue.map(item => item.summary));
  for (const { summary, path } of queue) {
    if (summary.queryResultId === queryResultId) return path;
    for (const sub of subQueriesOf(summary)) {
      if (seen.has(sub)) continue;
      seen.add(sub);
      queue.push({ summary: sub, path: [...path, queryKey(path.at(-1)!, sub)] });
    }
  }
  return undefined;
}

const highlightedKey = ref<string>();
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

function getCachedTooltip(summary: QueryResultSummary): string {
  const source = summary.cachedFrom;
  if (!source) return "Copied from a result computed earlier today. That result has since been deleted.";
  const finished = source.endTime ? `that finished at ${getDisplayDateTime(source.endTime)}` : "computed earlier today";
  return source.jobId ? `Copied from a result ${finished}. Click to show it.` : `Copied from a result ${finished}, in another user's job.`;
}

/** Shows the result a cached result was copied from: goes to the page of its job, expands the tree down to it and highlights it */
async function showCacheSource(summary: QueryResultSummary) {
  const source = summary.cachedFrom;
  if (!source?.jobId) return;
  if (!jobs.value.some(job => job.id === source.jobId)) await initSearch(source.jobId);
  const job = jobs.value.find(item => item.id === source.jobId);
  const path = job && pathToResult(job, source.queryResultId);
  if (!path) {
    toast.add({ severity: "warn", summary: "Cached result", detail: "The result this one was copied from could not be found", life: 5000 });
    return;
  }

  const expanded = { ...expandedKeys.value };
  for (const key of path.slice(0, -1)) expanded[key] = true;
  expandedKeys.value = expanded;
  const targetKey = path.at(-1)!;
  highlightedKey.value = targetKey;
  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => {
    if (highlightedKey.value === targetKey) highlightedKey.value = undefined;
  }, 4000);

  await nextTick();
  document.querySelector(`[data-node-key="${CSS.escape(targetKey)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
}

function getResultSummaries(jobId: number): QueryResultSummary[] | undefined {
  return resultSummaries.value.find(summary => Number(summary.jobId) === jobId)?.resultsSummary;
}

interface IntervalOption {
  name: string;
  time: number;
}

const intervalList = ref<IntervalOption[]>([
  { name: "manual", time: 0 },
  { name: "auto", time: 0 },
  { name: "every 5s", time: 5000 },
  { name: "every 10s", time: 10000 },
  { name: "every 15s", time: 15000 },
  { name: "every 30s", time: 30000 }
]);
const pollTimer = ref<ReturnType<typeof setTimeout> | undefined>();
const polling = ref(false);

const selectedInterval: Ref<IntervalOption> = ref({ name: "manual", time: 0 });
const isAuto = computed(() => selectedInterval.value.name === "auto");
const isManual = computed(() => selectedInterval.value.name === "manual");
const isPolling = computed(() => !isAuto.value && !isManual.value);

onMounted(async () => {
  loading.value = true;
  if (userStore.refreshInterval) {
    const interval = intervalList.value.find(interval => interval.name === userStore.refreshInterval);
    if (interval) selectedInterval.value = interval;
  }
  loading.value = false;
  document.addEventListener("visibilitychange", handleVisibilityChange);
  await initSearch();
  if (selectedInterval.value.name === "auto") {
    connectWebSocket();
  } else if (selectedInterval.value.time && selectedInterval.value.time > 0) {
    scheduleNextPoll();
  }
});

watch(selectedInterval, async () => {
  if (!selectedInterval.value) return;
  userStore.updateRefreshInterval(selectedInterval.value.name);
  stopPolling();
  if (selectedInterval.value.name === "auto") {
    connectWebSocket();
    await refresh();
  } else {
    disconnectWebSocket();
    if (selectedInterval.value.time && selectedInterval.value.time > 0) {
      scheduleNextPoll();
    }
  }
});

/** Loads the current page of jobs, or with `jobId` the page that holds that job */
async function initSearch(jobId?: number) {
  searchLoading.value = true;
  try {
    const results = await $fetch<{
      totalCount: number;
      result: Job[];
      page: number;
    }>("/api/queue", {
      query: {
        userId: userStore.currentUser?.id,
        page: page.value,
        size: rows.value,
        jobId
      }
    });
    if (results) {
      if (jobId) page.value = results.page;
      const summaries = await loadResultSummaries(results.result);
      const sortedJobs = results.result.sort((a, b) => {
        if (!a.queueDate) return 1;
        if (!b.queueDate) return -1;
        return new Date(b.queueDate).getTime() - new Date(a.queueDate).getTime();
      });
      // Only replace what changed: reassigning identical data still re-renders the rows, which destroys any open results menu
      if (JSON.stringify(summaries) !== JSON.stringify(resultSummaries.value)) resultSummaries.value = summaries;
      totalCount.value = results.totalCount;
      if (JSON.stringify(sortedJobs) !== JSON.stringify(jobs.value)) jobs.value = sortedJobs;
    } else {
      totalCount.value = 0;
      jobs.value = [];
    }
  } finally {
    searchLoading.value = false;
  }
}

type ResultSummaries = { jobId: number; resultsSummary: QueryResultSummary[]; error?: string };

/**
 * One summaries entry per job. A finished job's results stop changing, so summaries already held from when it was last seen in that same
 * state are kept, as long as none of their queries were still open. Everything else is requested. Queued jobs have no summaries yet.
 */
async function loadResultSummaries(listedJobs: Job[]): Promise<ResultSummaries[]> {
  const held = new Map(resultSummaries.value.map(summary => [Number(summary.jobId), summary]));
  const statusWhenHeld = new Map(jobs.value.map(job => [job.id, job.status]));
  const isHeld = (job: Job) => {
    const summary = held.get(job.id);
    return (
      [JobStatus.COMPLETED, JobStatus.ERRORED, JobStatus.CANCELLED].includes(job.status) &&
      statusWhenHeld.get(job.id) === job.status &&
      !!summary &&
      !summary.error &&
      summary.resultsSummary.length > 0 &&
      !summary.resultsSummary.some(result => [JobStatus.QUEUED, JobStatus.RUNNING].includes(result.status))
    );
  };

  const missing = listedJobs.filter(job => job.status !== JobStatus.QUEUED && !isHeld(job)).map(job => job.id);
  const fetched = missing.length ? await $fetch<ResultSummaries[]>("/api/queue/job/results/summaries", { query: { jobIds: missing.join(",") } }) : [];
  for (const summary of fetched) {
    if (summary.error) console.warn(`Failed to get result summaries for job ${summary.jobId}: ${summary.error}`);
  }
  const fetchedById = new Map(fetched.map(summary => [Number(summary.jobId), summary]));

  return listedJobs.map(job => fetchedById.get(job.id) ?? (isHeld(job) ? held.get(job.id)! : { jobId: job.id, resultsSummary: [] }));
}

function stopPolling() {
  if (pollTimer.value) {
    clearTimeout(pollTimer.value);
    pollTimer.value = undefined;
  }
}

function scheduleNextPoll() {
  stopPolling();
  if (isPolling.value && document.visibilityState === "visible" && selectedInterval.value.time) {
    pollTimer.value = setTimeout(poll, selectedInterval.value.time);
  }
}

async function poll() {
  if (!isPolling.value) return;
  if (document.visibilityState !== "visible") return;
  if (polling.value) return;

  polling.value = true;

  try {
    await refresh();
  } catch (error) {
    console.error("Queue polling failed:", error);
  } finally {
    polling.value = false;
    if (isPolling.value) scheduleNextPoll();
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible") {
    if (isPolling.value) void poll();
  } else {
    stopPolling();
  }
}

async function connectWebSocket() {
  if (socket?.connected) return;
  if (!socket) {
    let io: typeof import("socket.io-client").io;
    try {
      ({ io } = await import("socket.io-client"));
    } catch (error) {
      console.error("Could not load the live update library:", error);
      return;
    }
    // The user may have left "auto" (or the page) while the library was loading
    if (!isAuto.value || disposed) return;
    socket ??= io({ autoConnect: false });
  }
  // off() first so repeated calls never register a handler twice
  socket.off("connect", onConnect).on("connect", onConnect);
  socket.off("disconnect", onDisconnect).on("disconnect", onDisconnect);
  socket.off("queueUpdate", onQueueUpdate).on("queueUpdate", onQueueUpdate);
  socket.connect();
}

function disconnectWebSocket() {
  if (socket) {
    socket.off("connect", onConnect);
    socket.off("disconnect", onDisconnect);
    socket.off("queueUpdate", onQueueUpdate);
    if (socket.connected) socket.disconnect();
  }
  websocketIsConnected.value = false;
  transport.value = "N/A";
}

async function onQueueUpdate(update?: QueueUpdate) {
  if (!isAuto.value) return;
  // A change to a job already on screen only needs that job reloaded. Anything else (a new job, no detail) reloads the list.
  if (update?.jobId !== undefined && jobs.value.some(job => job.id === update.jobId)) await refreshJob(update.jobId);
  else await refresh();
}

async function refreshJob(jobId: number) {
  try {
    const job = await $fetch<Job>(`/api/queue/job/${jobId}`);
    const index = jobs.value.findIndex(item => item.id === jobId);
    if (index === -1) return; // removed from the list while the request was in flight
    jobs.value.splice(index, 1, job);

    if (job.status !== JobStatus.QUEUED && job.status !== JobStatus.RUNNING) {
      const resultsSummary = await $fetch<QueryResultSummary[]>(`/api/queue/job/results/${jobId}/summary`);
      const entry = { jobId, resultsSummary };
      const existing = resultSummaries.value.findIndex(summary => Number(summary.jobId) === jobId);
      if (existing === -1) resultSummaries.value.push(entry);
      else resultSummaries.value.splice(existing, 1, entry);
    }
  } catch (error) {
    // For example the job was deleted in another tab: fall back to reloading the list
    console.warn(`Could not refresh job ${jobId}, reloading the list:`, error);
    await refresh();
  }
}

function onConnect() {
  if (!socket) return;
  websocketIsConnected.value = true;
  transport.value = socket.io.engine.transport.name;
  socket.emit("joinRoom");
  socket.emit("hello");
  socket.io.engine.on("upgrade", rawTransport => {
    transport.value = rawTransport.name;
  });
}

function onDisconnect() {
  websocketIsConnected.value = false;
  transport.value = "N/A";
}

async function refresh() {
  await initSearch();
}

function getStatusSeverity(status: JobStatus): "secondary" | "success" | "info" | "warn" | "danger" | "contrast" {
  switch (status) {
    case JobStatus.QUEUED:
      return "warn";
    case JobStatus.RUNNING:
      return "info";
    case JobStatus.COMPLETED:
      return "success";
    case JobStatus.ERRORED:
      return "danger";
    case JobStatus.CANCELLED:
      return "contrast";
    default:
      return "info";
  }
}

async function cancelJob(jobId: string) {
  await $fetch(`/api/queue/job/stop/${jobId}`);
  await refresh();
}

async function goToQuery(queryIri: string) {
  confirm.require({
    message: "Are you sure you want to navigate away from this page?",
    header: "Navigate",
    acceptProps: {
      label: "Proceed"
    },
    rejectProps: {
      label: "Cancel",
      severity: "secondary",
      outlined: true
    },
    accept: async () => {
      const config = useRuntimeConfig();
      const encoded = `${config.public.imDirectoryUrl!}#/directory/folder/${encodeURIComponent(queryIri)}`;
      await navigateTo(encoded, { external: true });
    }
  });
}

async function viewQueryResults(queryItem: Job) {
  selectedQuery.value = queryItem;
  showQueryResults.value = true;
}

async function viewSummaryResults(jobId: number, summary: QueryResultSummary) {
  await navigateTo({ path: `/results/${jobId}/${summary.queryType}/${encodeURIComponent(summary.queryIri)}` });
}

const showComparisonDialog = ref(false);
const comparisonTarget = ref<{ jobId: number; queryIri: string; queryType: string }>();

function openComparison(jobId: number, summary: QueryResultSummary) {
  comparisonTarget.value = { jobId, queryIri: summary.queryIri, queryType: summary.queryType };
  showComparisonDialog.value = true;
}

async function viewArgumentDisplay(args: Argument[]) {
  currentArguments.value = args;
  showArgumentDisplay.value = true;
}

function runQuery() {
  navigateTo("/run");
}

/** Runs one of the gauge query suites as jobs, downloads the HTML report when they have all finished. */
async function runReport(suite: QueryReportSuite, options: QueryReportOptions) {
  const { label } = QUERY_REPORT_SUITES[suite];
  reportProgress.value = { done: 0, total: 0 };
  try {
    const results = await runQueryReport(suite, options, (done, total) => (reportProgress.value = { done, total }));
    const failed = results.filter(r => r.status !== "COMPLETED").length;
    toast.add({
      severity: failed ? "warn" : "success",
      summary: `${label} report downloaded`,
      detail: `${results.length - failed}/${results.length} passed`,
      life: 10000
    });
  } catch (error) {
    console.error("Query report failed:", error);
    toast.add({ severity: "error", summary: `${label} report failed`, detail: String(error), life: 10000 });
  } finally {
    reportProgress.value = undefined;
    await refresh();
  }
}

async function deleteJob(jobId: string) {
  await $fetch(`/api/queue/job/${jobId}`, {
    method: "delete"
  });
  await refresh();
}

const clearing = ref(false);

function confirmClearAll() {
  confirm.require({
    message: "Delete all your jobs and their results? Running jobs are kept. This cannot be undone.",
    header: "Clear all jobs",
    icon: "fa-solid fa-triangle-exclamation",
    acceptProps: { label: "Clear", severity: "danger" },
    rejectProps: { label: "Cancel", severity: "secondary", outlined: true },
    accept: clearAllJobs
  });
}

async function clearAllJobs() {
  clearing.value = true;
  try {
    const { deleted, skipped } = await $fetch<{ deleted: number; skipped: number }>("/api/queue", { method: "delete" });
    toast.add({
      severity: "success",
      summary: "Jobs cleared",
      detail: `${deleted} deleted${skipped ? `, ${skipped} running job(s) kept` : ""}`,
      life: 5000
    });
    page.value = 1;
  } catch (error) {
    console.error("Clearing jobs failed:", error);
    toast.add({ severity: "error", summary: "Could not clear jobs", detail: String(error), life: 10000 });
  } finally {
    clearing.value = false;
    await refresh();
  }
}

async function requeueJob(jobId: string) {
  const found = getById(jobId);
  if (!found) {
    console.error("Job not found for re-queueing:", jobId);
    return;
  }

  await $fetch("/api/queue/job/add", {
    method: "post",
    body: {
      jobName: found.jobName,
      queryRequests: found.queryRequests,
      // The job stores the daily cache flags as 0/1 in its start of day snapshot fields
      saveAsDailyCache: !!found.startOfDaySnapshot,
      useDailyCache: !!found.useStartOfDaySnapshot
    }
  });

  await refresh();
}

function getById(jobId: string): Job | undefined {
  return jobs.value.find(item => item.id === Number(jobId));
}

async function onPage(event: any) {
  page.value = ++event.page;
  rows.value = event.rows;
  await refresh();
  scrollToTop();
}

function scrollToTop() {
  const scrollArea = document.getElementsByClassName("p-treetable-scrollable-table")[0] as HTMLElement;
  scrollArea?.scrollIntoView({ block: "start", behavior: "smooth" });
}

function getDisplayDateTime(date: Date) {
  const d = new Date(date);
  return (
    d.getDate().toString().padStart(2, "0") +
    "/" +
    (d.getMonth() + 1).toString().padStart(2, "0") +
    "/" +
    d.getFullYear() +
    " " +
    d.getHours().toString().padStart(2, "0") +
    ":" +
    d.getMinutes().toString().padStart(2, "0") +
    ":" +
    d.getSeconds().toString().padStart(2, "0")
  );
}

function getDisplayRunSeconds(summary: QueryResultSummary) {
  if (!summary.startTime || !summary.endTime) return "-";
  const seconds = (new Date(summary.endTime).getTime() - new Date(summary.startTime).getTime()) / 1000;
  // start_time and end_time are stored to the second
  return `${Math.round(seconds)}s`;
}

function getDisplayRunTime(data: Job) {
  if (!data.runDate || !data.finishDate) return null;
  const runDate = new Date(data.runDate);
  const endDate = new Date(data.finishDate);
  const timeDiffSeconds = (endDate.getTime() - runDate.getTime()) / 1000;

  if (Math.floor(timeDiffSeconds / 60)) return Math.floor(timeDiffSeconds / 60) + "m " + Math.floor(timeDiffSeconds % 60) + "s";
  if (Math.floor(timeDiffSeconds % 60)) return Math.floor(timeDiffSeconds % 60) + "s";
  else return "<1s";
}

onBeforeUnmount(() => {
  disposed = true;
  stopPolling();
  clearTimeout(highlightTimer);
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  disconnectWebSocket();
});
</script>

<style scoped></style>
