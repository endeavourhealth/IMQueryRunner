# IMQueryRunner environment variables

IMQueryRunner is a Nuxt 4 app with a Nitro server. All configuration is read when the server **starts**, so nothing is baked into the build and one build can be deployed to every environment. It is read in two ways:

- **Nuxt runtime config:** `nuxt.config.ts` declares the keys under `runtimeConfig` with empty defaults. Nuxt fills each one from the `NUXT_…` variable whose name matches the key path (e.g. `runtimeConfig.casdoor.clientId` ← `NUXT_CASDOOR_CLIENT_ID`, `runtimeConfig.public.imapiUrl` ← `NUXT_PUBLIC_IMAPI_URL`). Only these exact names are read: plain names such as `CASDOOR_URL` are ignored.
- **`process.env`:** some server code reads plain variables directly.

`nuxt dev` and `nuxt preview` load `.env` automatically. A production server started with `node .output/server/index.mjs` does **not** read `.env`: set the variables in the deployment environment.

> Never commit real values. `.env` is git-ignored. Keep secrets in your deployment's secret store.

## Nuxt runtime config

| Variable                        | Required     | Purpose                                                                                                                                                                        |
|---------------------------------|--------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `NUXT_CASDOOR_URL`              | yes          | Base URL of Casdoor, used for sign-in (its discovery document `<url>/.well-known/openid-configuration`), for the server's token and management calls, and for the "My account" link (via the `/auth/profile` redirect). **Must be `https`** (an http→https redirect drops the `Authorization` header).                         |
| `NUXT_CASDOOR_ORGANISATION`     | yes          | Casdoor organisation that owns the users.                                                                                                                                      |
| `NUXT_CASDOOR_CLIENT_ID`        | yes          | Client ID of the IMQueryRunner application in Casdoor, used for user sign-in and for Casdoor management calls.                                                                                      |
| `NUXT_CASDOOR_CLIENT_SECRET`    | yes (secret) | Client secret of that application.                                                                                                          |
| `NUXT_CASDOOR_ENFORCER_ID`      | yes          | Casdoor casbin enforcer (`owner/name`) used for authorisation checks, e.g. `Endeavour/TestEnforcer`.                                                                          |
| `NUXT_OAUTH_OIDC_REDIRECT_URL`  | no           | Full sign-in callback URL, only needed if a proxy hides the app's public address. Defaults to `<origin>/auth/oidc`.                                                            |
| `NUXT_PUBLIC_IMAPI_URL`         | yes          | Base URL of the IMAPI API, **including the `api/` segment and a trailing slash**, e.g. `https://host/api/`. Paths such as `entity/protected/summary` are appended directly.    |
| `NUXT_PUBLIC_IM_DIRECTORY_URL`  | no           | Base URL of IMDirectory, with a trailing slash (e.g. `https://host/`). Used to build "open in Directory" links of the form `<url>#/directory/folder/<iri>`.                    |
| `NUXT_SESSION_PASSWORD`         | yes (secret) | Key used to encrypt the session cookie. At least 32 characters. If it changes, everyone is signed out.                                                                         |
| `NUXT_SESSION_COOKIE_SECURE`    | no           | Defaults to `true`. Set to `false` **only** when the app is served over plain `http://` (e.g. `http://10.1.0.241`): browsers discard `Secure` cookies on such origins, so sign-in fails with `Oidc login failed: state mismatch`. Prefer serving over HTTPS. |
| `NUXT_MIGRATIONS_DIR`           | no           | Folder holding the database migrations. Defaults to the one shipped with the build (see `server/plugins/00.migrate.ts`).                                                     |

## Read from `process.env` by the server

| Variable                     | Required     | Purpose                                                                                                                                                                                                                                              |
|------------------------------|--------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `COMPASS_URL`                | yes          | MySQL connection URI for the job and results database, e.g. `mysql://user:password@host:3306/compass`. The server refuses to start without it. Also used by the `drizzle-kit` commands.                                                              |
| `RABBITMQ_URL`               | yes          | RabbitMQ connection URI for the query job queue.                                                                                                                                                                                                     |
| `CLIENT_ID`, `CLIENT_SECRET` | no (secret)  | Casdoor application credentials the background worker uses to call IMAPI (client-credentials). If unset, the worker uses `NUXT_CASDOOR_CLIENT_ID` / `NUXT_CASDOOR_CLIENT_SECRET`. Set these only if the worker should authenticate as a different application. |
| `LOG_LEVEL`                  | no           | Log level. Default `info`.                                                                                                                                                                                                                           |
| `QUERY_KILL_TIMEOUT`         | no           | Seconds after which the `kill-queries` task stops a long-running query. The task does nothing when unset.                                                                                                                                            |
| `NODE_ENV`                   | no           | Standard. `production` for deployed builds.                                                                                                                                                                                                          |

## Tooling and tests only

| Variable                                                            | Used by                | Purpose                                                                                           |
|---------------------------------------------------------------------|------------------------|---------------------------------------------------------------------------------------------------|
| `SONAR_TOKEN`                                                       | `pnpm sonar`           | SonarCloud token.                                                                                 |
| `BASE_URL`, `TEST_USERNAME`, `TEST_PASSWORD`                        | Gauge end-to-end tests | App URL and a test account. `env/default/default.properties` sets `APP_URL` for the same purpose. |
| `headless_chrome`, `screenshot_on_failure`, `gauge_screenshots_dir` | Gauge                  | Browser and screenshot behaviour (set by the `test:e2e:ci` scripts).                              |
| `CI`                                                                | Playwright             | Enables retries and single-worker mode in CI.                                                     |

## Casdoor application settings

In Casdoor, the IMQueryRunner application needs:

- **Redirect URL:** `<this app's origin>/auth/oidc`, e.g. `http://localhost:3000/auth/oidc` for development.
- **Grant types:** Authorization Code and Refresh Token; also Client Credentials if the worker uses this application's credentials.

