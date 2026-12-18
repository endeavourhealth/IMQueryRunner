<template>
  <div v-if="editArguments" class="grid grid-cols-[9rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3" data-testid="parameter-table">
    <template v-for="data in argumentList" :key="data.parameter">
      <span class="app-label pt-1.5" :title="data.parameter">{{ formatArgumentDisplayName(data) }}</span>
      <div class="flex min-w-0 flex-col gap-1">
        <OrganisationSelect v-if="data.parameter === '$organisationId'" v-model="data.valueDataList" />
        <PatientFilter
          v-else-if="data.parameter === '$patientId'"
          :model-value="data.valueDataList ?? []"
          @update:model-value="value => (data.valueDataList = value)"
        />
        <template v-else-if="data.parameter === '$debugPatientId'">
          <InputText type="text" v-model="data.valueData" placeholder="Patient ID" data-testid="debug-patient-id-input" />
          <small class="app-hint">Run against a single patient and get a step-by-step report.</small>
        </template>
        <template v-else-if="data.parameter === '$searchDate'">
          <DatePicker
            v-model="data.valueData"
            dateFormat="yy-mm-dd"
            showIcon
            iconDisplay="input"
            placeholder="Today"
            updateModelType="string"
            data-testid="search-date-input"
          />
          <small class="app-hint">Run the query as of this date.</small>
        </template>
        <InputText v-else-if="data.dataType?.iri === XSD.STRING" type="text" v-model="data.valueData" data-testid="property-value-input" />
        <Select v-else-if="data.dataType?.iri === XSD.BOOLEAN" :options="booleanOptions" optionLabel="name" optionValue="value" v-model="data.valueData" />
        <DatePicker
          v-else-if="data.dataType && ([IM.DATE, IM.DATE_TIME, IM.TIME] as string[]).includes(data.dataType.iri)"
          v-model="data.valueData"
          :showTime="IM.DATE_TIME === data.dataType.iri"
          :timeOnly="IM.TIME === data.dataType.iri"
          dateFormat="yy/mm/dd"
          showIcon
          iconDisplay="input"
          updateModelType="string"
        />
        <span v-else class="pt-1.5">{{ data.valueData ?? data.valueDataList }}</span>
      </div>
    </template>
  </div>
  <DataTable v-else :value="argumentList" size="small" :loading="loading" data-testid="parameter-table">
    <template #empty>No parameters</template>
    <Column header="Parameter">
      <template #body="{ data }">
        <span :title="data.parameter">{{ formatArgumentDisplayName(data) }}</span>
      </template>
    </Column>
    <Column v-if="includeIri" field="referenceIri.iri" header="Reference IRI"></Column>
    <Column header="Value">
      <template #body="{ data }">{{ data.valueData ?? data.valueDataList }}</template>
    </Column>
  </DataTable>
  <div v-if="showFooterButtons" class="button-container">
    <Button label="Back" @click="resetArguments()" severity="secondary" outlined />
    <Button label="Confirm" @click="confirmArguments" :loading="submitting" :disabled="!allArgumentsValid" />
  </div>
</template>

<script setup lang="ts">
import OrganisationSelect from "~/components/queryRunner/OrganisationSelect.vue";

import { watch } from "vue";

import { IM, XSD } from "@endeavour/vue-library/enums";
import type { Argument, ArgumentReference } from "@endeavour/vue-library/models";

import { cloneDeep, isArray } from "lodash-es";
import Column from "primevue/column";

import PatientFilter from "./PatientFilter.vue";

interface Props {
  arguments: ArgumentReference[] | undefined;
  runOnConfirm?: boolean;
  showFooterButtons: boolean;
  editArguments: boolean;
}

interface ArgumentSelection extends ArgumentReference {
  valueData?: any;
  valueDataList?: string[];
}

const props = defineProps<Props>();
const emit = defineEmits<{
  argumentsCompleted: [payload: Argument[], boolean];
  hideDialog: [payload: boolean];
}>();

const showDialog = defineModel<boolean>("showDialog");
const allArgumentsValid: ComputedRef<boolean> = computed(() =>
  argumentList.value!.every(as => {
    if (as.parameter === "$organisationId" || as.parameter === "$patientId") return as.valueDataList && as.valueDataList.length > 0;
    if (as.parameter === "$debugPatientId") return !as.valueData || /^\d+$/.test(as.valueData.toString().trim());
    if (as.parameter === "$searchDate") return true;
    return !!as.valueData;
  })
);
const loading = ref(false);
const includeIri = ref(false);
const argumentList = ref<ArgumentSelection[] | undefined>([]);
const submitting = ref(false);
const booleanOptions = ref([
  { name: "true", value: true },
  { name: "false", value: false }
]);

onMounted(() => {
  argumentList.value = cloneDeep(props.arguments);
  if (argumentList.value) {
    for (let arg of argumentList.value) {
      if (arg.referenceIri) {
        includeIri.value = true;
        break;
      }
      includeIri.value = false;
    }
  }
});

watch(
  () => cloneDeep(argumentList.value),
  newValue => {
    if (newValue) {
      confirmArguments();
    }
  }
);

const PARAMETER_LABELS: Record<string, string> = {
  $organisationId: "Organisations",
  $patientId: "Patients",
  $debugPatientId: "Debug patient"
};

function formatArgumentDisplayName(arg: Argument) {
  const label = PARAMETER_LABELS[arg.parameter!];
  if (label) return label;
  const result = arg
    .parameter!.replace("$", "")
    .replace(/([A-Z])/g, " $1")
    .toLowerCase();
  return result.charAt(0).toUpperCase() + result.slice(1);
}

function resetArguments() {
  showDialog.value = false;
  argumentList.value = cloneDeep(props.arguments);
  emit("hideDialog", false);
}

function confirmArguments() {
  submitting.value = true;
  try {
    const completedArguments: Argument[] = [];
    for (const argSelect of argumentList.value ?? []) {
      if (!argSelect.parameter) continue;
      const newArg: Argument = { parameter: argSelect.parameter };
      if (argSelect.parameter === "$debugPatientId" || argSelect.parameter === "$searchDate") {
        const cleaned = argSelect.valueData?.toString().trim();
        if (cleaned) {
          newArg.valueData = cleaned;
          completedArguments.push(newArg);
        }
        continue;
      }
      if (["$organisationId", "$patientId"].includes(argSelect.parameter)) {
        const cleanedList = (argSelect.valueDataList ?? []).map(value => value?.toString().trim()).filter((value): value is string => !!value);
        const uniqueList = Array.from(new Set(cleanedList));
        if (uniqueList.length > 0) {
          newArg.valueDataList = uniqueList;
          completedArguments.push(newArg);
        }
        continue;
      }
      switch (argSelect.dataType?.iri) {
        case XSD.STRING:
        case XSD.BOOLEAN:
        case IM.DATE:
        case IM.DATE_TIME:
        case IM.TIME:
          if (argSelect.valueData !== undefined && argSelect.valueData !== null && argSelect.valueData !== "") {
            newArg.valueData = argSelect.valueData;
            newArg.dataType = argSelect.dataType;
            completedArguments.push(newArg);
          }
          break;
        default:
          if (argSelect.valueData !== undefined && argSelect.valueData !== null && argSelect.valueData !== "") {
            newArg.valueData = argSelect.valueData;
            if (argSelect.dataType) {
              newArg.dataType = argSelect.dataType;
            }
            completedArguments.push(newArg);
          }
          break;
      }
    }
    emit("argumentsCompleted", completedArguments, props.runOnConfirm ?? false);
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.button-container {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 0.5rem;
}
</style>
