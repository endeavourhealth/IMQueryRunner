<template>
  <div>
    <NuxtLoadingIndicator color="var(--p-primary-color)" />
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ConfirmDialog />
    <DynamicDialog class="dynamic-dialog" />
    <Toast />
    <ReleaseNotes v-if="showReleaseNotes && initialLoadComplete" />
    <CookiesConsent v-if="initialLoadComplete" />
  </div>
</template>

<script setup lang="ts">
import { useChangeFontSize, useChangeThemeOptions } from "@endeavour/vue-library/composables";
import { REPO } from "@endeavour/vue-library/enums";
import { type GithubRelease } from "@endeavour/vue-library/models";
import { useDialogStore, useUserStore } from "@endeavour/vue-library/stores";

import semver from "semver";

import ReleaseNotes from "./components/ReleaseNotes.vue";
import CookiesConsent from "./layouts/CookiesConsent.vue";
import GithubService from "./services/GithubService";
import StatusService from "./services/StatusService";

const dialog = useDialog();
const sharedStore = useSharedStore();
const userStore = useUserStore();
const dialogStore = useDialogStore();
const { changeFontSize } = useChangeFontSize();
const { changeDarkMode, changePrimaryColor } = useChangeThemeOptions();

const showReleaseNotes: ComputedRef<boolean> = computed(() => sharedStore.showReleaseNotes);
const isDevMode = computed(() => sharedStore.isDevMode);
const currentFontSize = computed(() => userStore.currentFontSize);
const currentPrimaryColor = computed(() => userStore.currentPrimaryColor);
const darkMode = computed(() => userStore.darkMode);
const isLoggedIn = computed(() => userStore.isLoggedIn);

const latestRelease: Ref<GithubRelease | undefined> = ref();
const initialLoadComplete = ref(false);

watch(currentFontSize, async (newValue, oldValue) => {
  if (newValue && newValue !== oldValue) await changeFontSize(newValue);
});
watch(currentPrimaryColor, async (newValue, oldValue) => {
  if (newValue && newValue !== oldValue) await changePrimaryColor(newValue);
});
watch(darkMode, async (newValue, oldValue) => {
  if (newValue !== oldValue) await changeDarkMode(newValue);
});

onMounted(async () => {
  initialLoadComplete.value = false;
  if (!userStore.isLoggedIn) {
    if (!(await useAuth().load())) console.log("No user session found");
  }

  await setModes();

  if (isLoggedIn.value) {
    userStore.getAllFromUserDatabase();
    await setThemeOptions();
    if (currentFontSize.value) await changeFontSize(currentFontSize.value);
    // await setShowReleaseBanner();
  }
  dialogStore.register(dialog);
  initialLoadComplete.value = true;
});

async function setThemeOptions() {
  if (currentPrimaryColor.value) await changePrimaryColor(currentPrimaryColor.value);
  if (darkMode.value) await changeDarkMode(darkMode.value);
}

async function setShowReleaseBanner() {
  const lastVersion = getLocalVersion("IMQueryRunner");
  latestRelease.value = await GithubService.getLatestRelease(REPO.IM_QUERY_RUNNER);
  let currentVersion = "v0.0.0";
  if (latestRelease.value?.version) currentVersion = latestRelease.value.version;
  if (!lastVersion || !semver.valid(lastVersion) || semver.lt(lastVersion, currentVersion)) {
    sharedStore.updateShowReleaseBanner(true);
  } else if (semver.valid(lastVersion) && semver.gt(lastVersion, currentVersion)) {
    localStorage.removeItem("IMQueryRunnerVersion");
    sharedStore.updateShowReleaseBanner(true);
  } else sharedStore.updateShowReleaseBanner(false);
}

function getLocalVersion(repoName: string): string | null {
  return localStorage.getItem(repoName + "Version");
}

async function setModes() {
  if (typeof isDevMode.value === "undefined") {
    const devMode = await StatusService.isDevMode();
    if (typeof devMode != "undefined") {
      sharedStore.updateIsDevMode(devMode);
      if (sharedStore.showDevBanner === null) sharedStore.updateShowDevBanner(true);
    }
  } else if (sharedStore.showDevBanner === null) {
    sharedStore.updateShowDevBanner(true);
  }
}
</script>
