<template>
  <div class="app-page">
    <div class="app-page-header">
      <h1>New job</h1>
      <span class="app-subtitle">Choose one or more queries, then run them together</span>
      <div class="ml-auto flex items-center gap-2">
        <Button label="Cancel" severity="secondary" outlined @click="discardJob" />
        <Button label="Run job" icon="fa-solid fa-play" :disabled="!queuedQueries.length" :loading="submitting" @click="runQueries" />
      </div>
    </div>

    <div class="grid grid-cols-[minmax(0,1fr)_22rem] items-start gap-3">
      <section class="app-card overflow-hidden">
        <div class="flex items-center justify-between border-b border-(--p-content-border-color) px-3 py-2">
          <h2 class="m-0 text-base">Queries</h2>
          <Button icon="fa-solid fa-plus" label="Add query" size="small" outlined @click="showAddDialog = true" />
        </div>
        <DataTable :value="queuedQueries" size="small">
          <template #empty>
            <div class="app-hint py-8 text-center">No queries added yet. Use <strong>Add query</strong> to search for one.</div>
          </template>
          <Column header="Query">
            <template #body="{ data }: { data: QueuedQuery }">{{ data.selected.name }}</template>
          </Column>
          <Column header="Parameters">
            <template #body="{ data }: { data: QueuedQuery }">
              <span class="app-hint">{{ describeArguments(data.argument) }}</span>
            </template>
          </Column>
          <Column style="width: 4rem">
            <template #body="{ index }">
              <Button
                icon="fa-solid fa-xmark"
                severity="secondary"
                text
                rounded
                size="small"
                aria-label="Remove query"
                v-tooltip.left="'Remove'"
                @click="removeFromQueue(index)"
              />
            </template>
          </Column>
        </DataTable>
      </section>

      <section class="app-card flex flex-col gap-3 p-3">
        <h2 class="m-0 text-base">Job settings</h2>
        <div class="flex flex-col gap-1">
          <label class="app-label" for="job-name">Job name</label>
          <InputText id="job-name" v-model="customName" :placeholder="defaultJobName || 'Named after the first query'" maxlength="200" />
        </div>
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-2">
            <Checkbox v-model="useDailyCache" inputId="use-daily-cache" binary data-testid="use-daily-cache" />
            <label for="use-daily-cache">Use today's cache for sub queries</label>
          </div>
          <small class="app-hint">The queries you added always run. Only the queries they depend on are reused.</small>
        </div>
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-2">
            <Checkbox v-model="saveAsDailyCache" inputId="save-as-daily-cache" binary data-testid="save-as-daily-cache" />
            <label for="save-as-daily-cache">Save as today's cache</label>
          </div>
          <small class="app-hint">Lets other jobs, from any user, reuse these results today.</small>
        </div>
      </section>
    </div>

    <Dialog v-model:visible="showAddDialog" header="Add query" :closable="false" :style="{ width: '44rem' }" modal>
      <div class="mb-3 flex flex-col gap-1">
        <label class="app-label" for="autocomplete-search">Query</label>
        <AutocompleteSearchBar
          id="autocomplete-search"
          v-model:selected="selected"
          :im-query="request"
          :root-entities="[IM.MODULE_QUERIES]"
          placeholder="Search by name or IRI"
        />
      </div>
      <ArgumentDisplay
        v-if="selected && args?.length"
        :arguments="args"
        :showFooterButtons="false"
        :editArguments="true"
        @hide-dialog="cancelAdd"
        @arguments-completed="passArguments"
      />
      <template #footer>
        <Button label="Cancel" severity="secondary" outlined @click="cancelAdd" />
        <Button label="Add" :disabled="selected === undefined || loading" :loading="loading" @click="addToQueue" />
      </template>
    </Dialog>

    <Dialog v-model:visible="showDiscardDialog" header="Discard job?" :closable="false" modal>
      This job has {{ queuedQueries.length }} {{ queuedQueries.length === 1 ? "query" : "queries" }} that will be lost if you leave.
      <template #footer>
        <Button label="Keep editing" severity="secondary" outlined @click="showDiscardDialog = false" autofocus />
        <Button label="Discard" severity="danger" @click="confirmDiscard" />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import ArgumentDisplay from "~/components/queryRunner/ArgumentDisplay.vue";
import AutocompleteSearchBar from "~/components/queryRunner/AutocompleteSearchBar.vue";
import QueryService from "~/services/QueryService";
import type { JobRequest } from "~~/models";

import { watch } from "vue";

import { IM, RDF } from "@endeavour/vue-library/enums";
import { type Argument, type ArgumentReference, type SearchResultSummary } from "@endeavour/vue-library/models";

import { cloneDeep } from "lodash-es";

interface ArgumentSelection extends ArgumentReference {
  valueData?: any;
}

interface QueuedQuery {
  selected: SearchResultSummary;
  argument: Argument[];
}

const selected: Ref<SearchResultSummary | undefined> = ref();
const args: Ref<ArgumentSelection[] | undefined> = ref([]);
const completedArguments: Ref<Argument[]> = ref([]);
const queuedQueries: Ref<QueuedQuery[]> = ref([]);
const loading = ref(false);
const toast = useToast();

const customName = ref("");
const defaultJobName = computed(() => {
  if (!queuedQueries.value.length) return "";
  const first = queuedQueries.value[0]!.selected.name;
  const others = queuedQueries.value.length - 1;
  if (!others) return first!;
  return `${first} and ${others} other ${others === 1 ? "query" : "queries"}`;
});
const jobName = computed(() => customName.value.trim() || defaultJobName.value);
const request: any = {
  query: {
    where: {
      and: [
        {
          iri: RDF.TYPE,
          is: [
            {
              iri: IM.QUERY
            },
            {
              iri: IM.INDICATOR
            }
          ]
        }
      ]
    }
  }
};

const showAddDialog = ref(false);
const showDiscardDialog = ref(false);
const missingArgs = ref(true);
const submitting = ref(false);
const useDailyCache = ref(true);
const saveAsDailyCache = ref(true);

watch(
  selected,
  async (newValue, oldValue) => {
    loading.value = true;
    if (newValue !== oldValue && newValue) {
      args.value = [];
      const index = selected.value?.type.findIndex(tp => tp.iri === IM.INDICATOR);
      if (index === -1) {
        await getArguments();
      }
    }
    loading.value = false;
  },
  { deep: true }
);

watch(
  () => cloneDeep(completedArguments.value),
  (newValue, oldValue) => {
    if (newValue !== oldValue) {
      if (completedArguments.value && completedArguments.value.length) {
        for (const arg of completedArguments.value) {
          missingArgs.value = !arg.valueData;
        }
      }
    }
  },
  { deep: true }
);

function passArguments(args: Argument[], runOnConfirm: boolean) {
  completedArguments.value = args;
  missingArgs.value = !runOnConfirm;
}

function resetSelection() {
  selected.value = undefined;
  args.value = [];
  completedArguments.value = [];
  missingArgs.value = true;
}

function addToQueue() {
  if (!selected.value) return;
  queuedQueries.value.push({ selected: selected.value, argument: completedArguments.value });
  resetSelection();
  showAddDialog.value = false;
}

function cancelAdd() {
  resetSelection();
  showAddDialog.value = false;
}

const PARAMETER_NAMES: Record<string, string> = {
  $organisationId: "organisations",
  $patientId: "patients",
  $debugPatientId: "debug patient",
  $searchDate: "search date"
};

/** A one line summary of the parameters chosen for a query */
function describeArguments(argument: Argument[]): string {
  const parts = argument.map(arg => {
    const name = PARAMETER_NAMES[arg.parameter!] ?? arg.parameter!.replace("$", "");
    return arg.valueDataList ? `${arg.valueDataList.length} ${name}` : `${name} ${arg.valueData}`;
  });
  return parts.join(", ") || "Defaults";
}

function removeFromQueue(index: number) {
  queuedQueries.value.splice(index, 1);
}

async function runQueries() {
  submitting.value = true;
  const jobRequest = {
    jobName: jobName.value,
    queryRequests: queuedQueries.value.map(queuedQuery => ({
      query: {
        iri: queuedQuery.selected.iri
      },
      argument: queuedQuery.argument
    })),
    saveAsDailyCache: saveAsDailyCache.value,
    useDailyCache: useDailyCache.value
  } as JobRequest;

  try {
    await $fetch("/api/queue/job/add", {
      method: "post",
      body: jobRequest
    });
    backToQueue();
  } catch (error: any) {
    toast.add({ severity: "error", summary: "Could not queue the job", detail: error?.data?.message ?? String(error), life: 10000 });
  } finally {
    submitting.value = false;
  }
}

async function getArguments() {
  let query;
  try {
    query = await QueryService.getQueryFromIri(selected.value!.iri);
  } catch (error: any) {
    toast.add({ severity: "error", summary: `${selected.value!.name} can't be run`, detail: error?.data?.data?.message ?? String(error), life: 10000 });
    selected.value = undefined;
    return;
  }
  query.iri = selected.value!.iri;
  // args.value = await QueryService.findMissingArguments({
  //   query: query
  // } as QueryRequest);
  args.value = [
    { parameter: "$organisationId" } as ArgumentSelection,
    { parameter: "$patientId" } as ArgumentSelection,
    { parameter: "$debugPatientId" } as ArgumentSelection,
    { parameter: "$searchDate" } as ArgumentSelection
  ];
  missingArgs.value = !!args.value.length;
}

function discardJob() {
  if (queuedQueries.value.length) showDiscardDialog.value = true;
  else backToQueue();
}

function confirmDiscard() {
  showDiscardDialog.value = false;
  backToQueue();
}

function backToQueue() {
  navigateTo("/QueryRunner");
}
</script>
