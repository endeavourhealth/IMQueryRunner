<template>
  <Dialog
    id="cookies-sidebar"
    :visible="!cookiesEssentialAccepted || showCookieConsent"
    modal
    position="bottom"
    header="Cookies"
    :closable="false"
    :draggable="false"
    :style="{ width: '42rem' }"
  >
    <p>
      We use necessary cookies to make this site work: security, network management and accessibility. See the
      <router-link to="/cookies">cookie policy</router-link> for details.
    </p>
    <label class="mt-3 flex items-center gap-3">
      <ToggleSwitch v-model="optionalChecked" data-testid="optional-cookies-switch" />
      <span>Optional cookies <span class="app-hint">- remember your preferences. Recommended, but not required.</span></span>
    </label>
    <template #footer>
      <Button class="mr-auto" severity="secondary" text data-testid="cookies-save" label="Save my choice" @click="handleSave" />
      <Button severity="secondary" outlined data-testid="accept-essential-cookies" label="Essential only" @click="handleAcceptEssential" />
      <Button data-testid="accept-all-cookies" label="Accept all cookies" @click="handleAcceptAll" />
    </template>
  </Dialog>
</template>

<script lang="ts" setup>
import { useUserStore } from "@endeavour/vue-library/stores";

import { useSharedStore } from "@/stores/sharedStore";

const sharedStore = useSharedStore();
const userStore = useUserStore();

const cookiesEssentialAccepted: ComputedRef<boolean> = computed(() => userStore.cookiesEssentialAccepted);
const cookiesOptionalAccepted: ComputedRef<boolean> = computed(() => userStore.cookiesOptionalAccepted);
const showCookieConsent: ComputedRef<boolean> = computed(() => sharedStore.showCookieConsent);

const essentialChecked = ref(false);
const optionalChecked = ref(false);

watch(cookiesOptionalAccepted, newValue => (optionalChecked.value = newValue));

onMounted(() => {
  if (cookiesEssentialAccepted.value) essentialChecked.value = true;
  if (cookiesOptionalAccepted.value) optionalChecked.value = true;
});

function handleAcceptAll() {
  userStore.updateCookiesEssentialAccepted(true);
  userStore.updateCookiesOptionalAccepted(true);
  sharedStore.updateShowCookieConsent(false);
}

function handleAcceptEssential() {
  userStore.updateCookiesEssentialAccepted(true);
  userStore.updateCookiesOptionalAccepted(false);
  userStore.clearOptionalCookies();
  sharedStore.updateShowCookieConsent(false);
}

function handleSave() {
  userStore.updateCookiesEssentialAccepted(true);
  userStore.updateCookiesOptionalAccepted(optionalChecked.value);
  if (!optionalChecked.value) userStore.clearOptionalCookies();
  sharedStore.updateShowCookieConsent(false);
}
</script>
