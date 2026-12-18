<template>
  <div id="error-container" class="flex min-h-screen w-full flex-col items-center justify-center p-4">
    <div class="app-card flex w-full max-w-xl flex-col items-center gap-2 p-8 text-center">
      <i class="fa-solid fa-triangle-exclamation text-4xl text-red-500" />
      <div class="app-subtitle">Error {{ code }}</div>
      <h1 class="error-header">{{ header }}</h1>
      <p>{{ message }}</p>
      <div v-if="requiredAccess.length" class="flex flex-wrap items-center justify-center gap-1">
        <span>Missing permissions:</span>
        <Tag v-for="access of requiredAccess" :key="access" :value="access" severity="warn" />
      </div>
      <p v-if="secondaryMessage">{{ secondaryMessage }}</p>
      <p v-if="showConsoleMessage" class="app-hint">Details are in the browser console.</p>
      <div class="mt-3 flex gap-2">
        <Button label="Back" severity="secondary" outlined @click="goBack" icon="fa-solid fa-arrow-left" />
        <Button v-if="showReportBug" label="Report bug" severity="secondary" outlined @click="routeToBugReport" icon="fa-solid fa-bug" />
        <Button label="Home" @click="goHome" icon="fa-solid fa-house" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ErrorCode } from "~~/enums";

import { isArrayHasLength, isArrayOf, isObjectHasKeys } from "@endeavour/vue-library/helpers";

import { isString } from "lodash-es";
import { useRouter } from "vue-router";

const router = useRouter();
const error = useError();

const code = ref();
const header = ref("");
const message = ref("");
const secondaryMessage = ref("");
const showConsoleMessage = ref(true);
const requiredAccess: Ref<string[]> = ref([]);
const showReportBug = ref(false);

onMounted(() => {
  setErrorCode();
  setErrorCodeHeader();
  setErrorMessage();
  setRequiredAccess();
  setSecondaryMessage();
  setShowConsoleMessage();
  setShowReportBug();
});

function setErrorCode() {
  code.value = error.value?.status ?? 500;
}

function setErrorCodeHeader() {
  switch (error.value?.statusText) {
    case ErrorCode.AuthorisationError:
      header.value = "Access Denied / Forbidden";
      break;
    case ErrorCode.InternalServerError:
      header.value = "Internal Server Error";
      break;
    case ErrorCode.InvalidRequestError:
      header.value = "Bad Request";
      break;
    case ErrorCode.MissingDataError:
      header.value = "Missing Data";
      break;
    case ErrorCode.RabbitMQConsumerError:
      header.value = "Query Queue Error";
      break;
    default:
      header.value = "Unexpected error";
  }
}

function setErrorMessage() {
  switch (error.value?.statusText) {
    case ErrorCode.AuthorisationError:
      message.value = "The page or resource you were trying to reach is forbidden.";
      break;
    case ErrorCode.InternalServerError:
      message.value = "The server has encountered an unexpected error";
      break;
    case ErrorCode.InvalidRequestError:
      message.value = "The server has received an invalid request.";
      break;
    case ErrorCode.MissingDataError:
      message.value = "The data requested was not found in the database";
      break;
    case ErrorCode.RabbitMQConsumerError:
      message.value = "An unexpected error has occurred while processing the query.";
      break;
    default:
      message.value = "An unexpected error has occurred.";
  }
}

function setRequiredAccess() {
  const data = error.value?.data;
  if (data && isObjectHasKeys(data, ["requiredRole"]) && isArrayOf(data.requiredRole, isString) && isArrayHasLength(data.requiredRole)) {
    requiredAccess.value = data.requiredRole;
  }
}

function setSecondaryMessage() {
  switch (error.value?.statusText) {
    case ErrorCode.AuthorisationError:
      if (!requiredAccess.value.length) secondaryMessage.value = "Please contact an admin to request access to this resource";
      break;
    default:
      secondaryMessage.value = "";
  }
}

function setShowConsoleMessage() {
  switch (error.value?.statusText) {
    case ErrorCode.AuthorisationError:
      showConsoleMessage.value = false;
      break;
    default:
      showConsoleMessage.value = true;
  }
}

function setShowReportBug() {
  switch (error.value?.statusText) {
    case ErrorCode.AuthorisationError:
      showReportBug.value = false;
      break;
    default:
      showReportBug.value = true;
  }
}

function routeToBugReport() {
  clearError({ redirect: "/BugReport" });
}

async function goBack() {
  clearError();
  router.go(-1);
}

async function goHome() {
  clearError({ redirect: "/" });
}
</script>
