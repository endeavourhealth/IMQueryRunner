// https://nuxt.com/docs/api/configuration/nuxt-config
import Aura from "@primeuix/themes/aura";
import tailwindcss from "@tailwindcss/vite";
import { cpSync } from "node:fs";
import { join } from "node:path";

const IM_FONTS_ORIGIN = "https://im.endhealth.co.uk";

// Only the Font Awesome styles the app and @endeavour/vue-library actually use (solid, regular, duotone).
// Each entry is a render-blocking request: before adding a style (light, brands, sharp-*, thin), check it is really used.
const FONT_AWESOME_STYLES = ["fontawesome", "solid", "regular", "duotone"];

export default defineNuxtConfig({
  modules: ["@primevue/nuxt-module", "@pinia/nuxt", "nuxt-auth-utils"],
  primevue: {
    options: {
      ripple: false
    },
    importTheme: { from: "~/theme/preset" },
    autoImport: true
  },
  routeRules: {
    "/": {
      redirect: "/QueryRunner"
    }
  },
  css: ["~/assets/css/main.css", "@endeavour/vue-library/components.css"],
  vite: {
    plugins: [tailwindcss()]
  },
  compatibilityDate: "2025-07-15",
  $development: {
    devtools: { enabled: true }
  },
  nitro: {
    hooks: {
      compiled(nitro) {
        if (nitro.options.dev) return;
        cpSync("server/db/migrations", join(nitro.options.output.serverDir, "migrations"), { recursive: true });
      }
    },
    scheduledTasks: {
      //[process.env.QUERY_KILL_INTERVAL_CRON as string]: ['kill-queries']
      //[process.env.QUERY_DAILY_RUNTIME_CRON as string]: ['run-daily-queries']
    },
    experimental: {
      websocket: true,
      openAPI: true,
      tasks: true
    }
  },
  runtimeConfig: {
    migrationsDir: "", // NUXT_MIGRATIONS_DIR (default path server/plugins/00.migrate.ts)
    compassUrl: "", // NUXT_COMPASS_URL
    rabbitmqUrl: "", // NUXT_RABBITMQ_URL
    queryKillTimeout: 0, // NUXT_QUERY_KILL_TIMEOUT
    imapiUrl: "", // NUXT_IMAPI_URL (including the api/ segment and a trailing slash)
    imDirectoryUrl: "", // NUXT_IM_DIRECTORY_URL (optional, default in server/routes/directory.get.ts)
    casdoor: {
      url: "", // NUXT_CASDOOR_URL
      organisation: "", // NUXT_CASDOOR_ORGANISATION
      clientId: "", // NUXT_CASDOOR_CLIENT_ID
      clientSecret: "", // NUXT_CASDOOR_CLIENT_SECRET
      // Casdoor casbin enforcer (owner/name) consulted for authorisation, e.g. Endeavour/TestEnforcer
      enforcerId: "" // NUXT_CASDOOR_ENFORCER_ID
    },
    oauth: {
      oidc: {
        scope: ["openid", "profile", "email"],
        redirectURL: "" // NUXT_OAUTH_OIDC_REDIRECT_URL (optional, defaults to <origin>/auth/oidc)
      }
    },
    session: {
      maxAge: 60 * 60 * 24 * 30,
      // Set NUXT_SESSION_COOKIE_SECURE=false only when serving over plain http (browsers drop Secure cookies there, breaking login with "state mismatch")
      cookie: { secure: true }
    }
  },
  typescript: {
    typeCheck: true
  },
  app: {
    head: {
      title: "IM Query Runner",
      htmlAttrs: {
        lang: "en"
      },
      link: [
        // The stylesheets and the font files they reference are fetched with different credential modes, which use separate connections
        { rel: "preconnect", href: IM_FONTS_ORIGIN },
        { rel: "preconnect", href: IM_FONTS_ORIGIN, crossorigin: "anonymous" },
        ...FONT_AWESOME_STYLES.map(style => ({ rel: "stylesheet" as const, href: `${IM_FONTS_ORIGIN}/fonts/css/${style}.css` }))
      ]
    }
  }
});
