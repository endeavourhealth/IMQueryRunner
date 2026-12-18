<template>
  <header class="app-bar">
    <div id="header-start" class="flex items-center gap-4">
      <NuxtLink to="/" class="brand" data-testid="im-logo">
        <img class="h-6 w-6" src="/Logo-object-empty.png" alt="IM logo" />
        <span>Query Runner</span>
      </NuxtLink>
      <nav class="flex items-center gap-1">
        <NuxtLink to="/QueryRunner" class="nav-link" active-class="nav-link-active">Job queue</NuxtLink>
        <NuxtLink to="/run" class="nav-link" active-class="nav-link-active">New job</NuxtLink>
      </nav>
    </div>

    <div id="header-end" class="ml-auto flex items-center gap-1">
      <a
        v-if="isDevMode"
        class="env-badge"
        href="https://im.endhealth.co.uk"
        v-tooltip.bottom="'Development site: it may behave unexpectedly. Click to go to the live site.'"
        >DEVELOPMENT</a
      >
      <a class="bar-button" :href="directoryUrl" target="_blank" rel="noopener" data-testid="apps-button">
        <i class="fa-solid fa-folder-open" /> <span>Directory</span>
      </a>
      <button
        type="button"
        class="bar-button"
        aria-label="Help"
        aria-haspopup="true"
        v-tooltip.bottom="'Help'"
        @click="helpMenu.toggle($event)"
        data-testid="help-menu"
      >
        <i class="fa-regular fa-circle-question" />
      </button>
      <Menu ref="helpMenu" :model="helpItems" popup>
        <template #item="{ item, props }">
          <a v-bind="props.action" :data-testid="item.testId">
            <span :class="item.icon" />
            <span>{{ item.label }}</span>
          </a>
        </template>
      </Menu>
      <button
        type="button"
        class="bar-button"
        aria-label="Appearance"
        aria-haspopup="true"
        v-tooltip.bottom="'Appearance'"
        @click="appearance.toggle($event)"
        data-testid="appearance-menu"
      >
        <i class="fa-solid fa-sliders" />
      </button>
      <Popover ref="appearance">
        <div class="flex w-72 flex-col gap-3">
          <div class="flex flex-col gap-1">
            <span class="app-label">Text size</span>
            <SelectButton v-model="fontSize" :options="fontSizes" option-label="label" option-value="value" :allow-empty="false" size="small" />
          </div>
          <div class="flex flex-col gap-1">
            <span class="app-label">Accent colour</span>
            <div class="flex flex-wrap gap-1">
              <button
                v-for="color in primaryColors"
                :key="color"
                type="button"
                class="swatch"
                :class="{ 'swatch-selected': currentPrimaryColor === color }"
                :style="{ backgroundColor: `var(--p-${color}-500)` }"
                :aria-label="color"
                v-tooltip.top="color"
                @click="changePrimaryColor(color)"
              />
            </div>
          </div>
          <label class="flex items-center justify-between">
            <span class="app-label">Dark mode</span>
            <ToggleSwitch v-model="darkMode" />
          </label>
        </div>
      </Popover>

      <button
        v-if="currentUser && isLoggedIn"
        id="account-button"
        type="button"
        class="bar-button"
        aria-label="Account"
        aria-haspopup="true"
        aria-controls="account-menu"
        @click="userMenu.toggle($event)"
        data-testid="account-menu-logged-in"
      >
        <img class="h-6 w-6 rounded-full" alt="" :src="currentUser.avatar" />
        <i class="fa-solid fa-chevron-down text-xs" />
      </button>
      <button
        v-else
        type="button"
        class="bar-button"
        aria-haspopup="true"
        aria-controls="account-menu"
        @click="userMenu.toggle($event)"
        data-testid="account-menu"
      >
        <i class="fa-solid fa-user" /> <span>Sign in</span>
      </button>
      <Menu ref="userMenu" id="account-menu" :model="userItems" popup />
    </div>
  </header>
</template>

<script setup lang="ts">
import { useChangeFontSize, useChangeThemeOptions } from "@endeavour/vue-library/composables";
import { primaryColors } from "@endeavour/vue-library/constants";
import { FontSize } from "@endeavour/vue-library/enums";
import { useUserStore } from "@endeavour/vue-library/stores";

import type { MenuItem } from "primevue/menuitem";

const userStore = useUserStore();
const sharedStore = useSharedStore();
const { login, logout, profile } = useAuth();
const { changeFontSize } = useChangeFontSize();
const { changeDarkMode, changePrimaryColor } = useChangeThemeOptions();
const directoryUrl = useRuntimeConfig().public.imDirectoryUrl || "https://im.endhealth.co.uk/#/";

const currentUser = computed(() => userStore.currentUser);
const isLoggedIn = computed(() => userStore.isLoggedIn);
const isDevMode = computed(() => sharedStore.isDevMode);
const currentPrimaryColor = computed(() => userStore.currentPrimaryColor);

const userMenu = ref();
const helpMenu = ref();
const appearance = ref();

const fontSizes = [
  { label: "Small", value: FontSize.SMALL },
  { label: "Default", value: FontSize.MEDIUM },
  { label: "Large", value: FontSize.LARGE },
  { label: "Larger", value: FontSize.XL }
];

const fontSize = computed({
  get: () => userStore.currentFontSize,
  set: value => value && changeFontSize(value)
});
const darkMode = computed({
  get: () => userStore.darkMode,
  set: value => changeDarkMode(value)
});

const userItems = computed<MenuItem[]>(() =>
  isLoggedIn.value
    ? [
        { label: "My account", icon: "fa-solid fa-fw fa-id-badge", command: () => profile() },
        { label: "Sign out", icon: "fa-solid fa-fw fa-arrow-right-from-bracket", command: () => logout() }
      ]
    : [{ label: "Sign in", icon: "fa-solid fa-fw fa-user", command: () => login() }]
);

const helpItems: MenuItem[] = [
  { label: "Report a bug", icon: "fa-solid fa-fw fa-bug", testId: "reportbug-button", command: () => navigateTo("/BugReport") },
  { label: "Release notes", icon: "fa-solid fa-fw fa-bullhorn", testId: "releases-button", command: () => sharedStore.updateShowReleaseNotes(true) },
  { separator: true },
  { label: "Privacy policy", icon: "fa-solid fa-fw fa-shield-halved", command: () => navigateTo("/privacy") },
  { label: "Cookie policy", icon: "fa-solid fa-fw fa-file-lines", command: () => navigateTo("/cookies") },
  {
    label: "Cookie settings",
    icon: "fa-solid fa-fw fa-cookie-bite",
    testId: "cookie-settings-button",
    command: () => sharedStore.updateShowCookieConsent(true)
  }
];
</script>

<style scoped>
.app-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 1rem;
  height: 3.25rem;
  padding: 0 1rem;
  background: var(--p-slate-900);
  color: var(--p-slate-200);
  border-bottom: 1px solid var(--p-slate-800);
}

.brand,
.nav-link,
.bar-button,
.env-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: inherit;
  text-decoration: none;
}

.brand {
  color: white;
  font-weight: 600;
  white-space: nowrap;
}

.nav-link,
.bar-button {
  height: 2.25rem;
  padding: 0 0.75rem;
  border-radius: var(--p-border-radius-md);
  cursor: pointer;
}

.nav-link:hover,
.bar-button:hover {
  background: var(--p-slate-800);
  color: white;
}

.nav-link-active {
  background: var(--p-slate-800);
  color: white;
  box-shadow: inset 0 -2px 0 var(--p-primary-color);
}

.env-badge {
  margin-right: 0.5rem;
  padding: 0.125rem 0.5rem;
  border: 1px solid var(--p-amber-400);
  border-radius: var(--p-border-radius-md);
  color: var(--p-amber-300);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.swatch {
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 50%;
  cursor: pointer;
}

.swatch-selected {
  outline: 2px solid var(--p-text-color);
  outline-offset: 1px;
}
</style>
