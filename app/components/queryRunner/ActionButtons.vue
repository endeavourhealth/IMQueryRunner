<template>
  <div class="flex items-center justify-end">
    <Button
      v-if="job.status === JobStatus.ERRORED"
      icon="fa-solid fa-circle-exclamation"
      severity="danger"
      text
      rounded
      size="small"
      @click="showErrorDialog = true"
      v-tooltip.left="'Error details'"
      aria-label="Error details"
      data-testid="show-error-button"
    />
    <Button
      v-if="[JobStatus.QUEUED, JobStatus.RUNNING].includes(job.status)"
      icon="fa-solid fa-ban"
      severity="danger"
      text
      rounded
      size="small"
      @click="cancelJob"
      v-tooltip.left="'Cancel job'"
      aria-label="Cancel job"
      data-testid="cancel-query-button"
    />
    <Button
      v-if="[JobStatus.COMPLETED, JobStatus.CANCELLED, JobStatus.ERRORED].includes(job.status)"
      icon="fa-solid fa-rotate-right"
      severity="secondary"
      text
      rounded
      size="small"
      @click="emit('requeueQuery', job.id)"
      v-tooltip.left="'Run again'"
      aria-label="Run again"
      data-testid="requeue-query-button"
    />
    <Button
      icon="fa-solid fa-trash"
      severity="secondary"
      text
      rounded
      size="small"
      @click="deleteJob"
      v-tooltip.left="'Delete job'"
      aria-label="Delete job"
      data-testid="delete-query-button"
    />
  </div>
  <Dialog
    v-model:visible="showErrorDialog"
    modal
    maximizable
    header="Error details"
    :style="{ width: '60rem', maxHeight: '85vh' }"
    :contentStyle="{ overflow: 'auto' }"
  >
    <div v-if="job.error?.cause" class="flex min-w-0 flex-col gap-2">
      <Message severity="error" :closable="false" class="whitespace-pre-wrap break-words">{{ job.error.cause.sqlMessage }}</Message>
      <template v-if="job.error.cause.sql">
        <div class="app-label">SQL query</div>
        <SQLViewer :sql="job.error.cause.sql" />
      </template>
    </div>
    <div v-else class="whitespace-pre-wrap break-words">{{ job.error }}</div>
    <template #footer>
      <Button label="Close" severity="secondary" outlined @click="showErrorDialog = false" />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { JobStatus } from "@@/enums";
import type { Job } from "~~/models";

import { useConfirm } from "primevue/useconfirm";

import SQLViewer from "./SQLViewer.vue";

const props = defineProps<{ job: Job }>();

const emit = defineEmits<{
  cancelQuery: [jobId: any];
  deleteQuery: [jobId: any];
  requeueQuery: [jobId: any];
}>();

const confirm = useConfirm();
const showErrorDialog = ref(false);

function cancelJob() {
  confirm.require({
    header: "Cancel job",
    message: `Cancel "${props.job.jobName}"?`,
    icon: "fa-solid fa-triangle-exclamation",
    rejectProps: { label: "Keep running", severity: "secondary", outlined: true },
    acceptProps: { label: "Cancel job", severity: "danger" },
    accept: () => emit("cancelQuery", props.job.id)
  });
}

function deleteJob() {
  confirm.require({
    header: "Delete job",
    message: `Delete "${props.job.jobName}" and its results from the queue?`,
    icon: "fa-solid fa-triangle-exclamation",
    rejectProps: { label: "Keep", severity: "secondary", outlined: true },
    acceptProps: { label: "Delete", severity: "danger" },
    accept: () => emit("deleteQuery", props.job.id)
  });
}
</script>
