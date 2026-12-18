<template>
  <div class="flex flex-col gap-1">
    <AutoComplete
      inputId="patientIds"
      :modelValue="patientIds"
      @update:modelValue="onUpdateModelValue"
      :suggestions="[]"
      multiple
      :typeahead="false"
      :dropdown="false"
      placeholder="All patients"
      aria-label="Patient IDs"
      fluid
    />

    <small class="app-hint">Optional. Type a patient ID and press Enter; repeat for more.</small>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";

import AutoComplete from "primevue/autocomplete";

const toast = useToast();

const props = defineProps<{
  modelValue: string[];
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string[]): void;
}>();
const patientIds = ref<string[]>([]);

watch(
  () => props.modelValue,
  val => {
    patientIds.value = val;
  }
);

function validate(value: string): boolean {
  const valResult = /^\d+$/.test(value);
  if (!valResult) {
    toast.add({
      severity: "warn",
      summary: "Invalid Patient ID",
      detail: `Patient ID "${value}" is invalid. Please enter a valid numeric patient ID.`,
      life: 5000
    });
    console.warn(`Patient ID "${value}" is invalid.`);
  }
  return valResult;
}

function onUpdateModelValue(value: string[]) {
  patientIds.value = value.filter(id => validate(id));
  emit("update:modelValue", patientIds.value);
}
</script>
