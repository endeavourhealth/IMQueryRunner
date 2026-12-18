<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden">
    <ReleaseBannerBar v-if="showReleaseBanner" :latestRelease="latestRelease" />
    <Header />
    <main class="flex min-h-0 flex-1 flex-col overflow-auto">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import { type GithubRelease } from "@endeavour/vue-library/models";

import ReleaseBannerBar from "./ReleaseBannerBar.vue";

const sharedStore = useSharedStore();

const showReleaseBanner: ComputedRef<boolean | null> = computed(() => sharedStore.showReleaseBanner);

const latestRelease: Ref<GithubRelease | undefined> = ref();
</script>
