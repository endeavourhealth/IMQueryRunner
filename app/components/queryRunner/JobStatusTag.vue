<template>
  <Tag :severity="style.severity" :icon="style.icon" :value="style.label" data-testid="job-status" :data-status="status" />
</template>

<script setup lang="ts">
import { JobStatus } from "~~/enums";

const props = defineProps<{ status: JobStatus | undefined }>();

type Severity = "secondary" | "success" | "info" | "warn" | "danger";

const STYLES: Record<JobStatus, { label: string; severity: Severity; icon: string }> = {
  [JobStatus.QUEUED]: { label: "Queued", severity: "warn", icon: "fa-regular fa-clock" },
  [JobStatus.RUNNING]: { label: "Running", severity: "info", icon: "fa-solid fa-spinner fa-spin" },
  [JobStatus.COMPLETED]: { label: "Completed", severity: "success", icon: "fa-solid fa-check" },
  [JobStatus.ERRORED]: { label: "Failed", severity: "danger", icon: "fa-solid fa-triangle-exclamation" },
  [JobStatus.CANCELLED]: { label: "Cancelled", severity: "secondary", icon: "fa-solid fa-ban" }
};

const style = computed(() => STYLES[props.status as JobStatus] ?? { label: props.status ?? "-", severity: "secondary" as const, icon: "" });
</script>
