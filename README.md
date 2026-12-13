# RECO Admin

The admin application for the RECO spare-parts webshop. It is an Angular single-page
application used by administrators to manage customers and agents, users, products,
orders, prices, delivery and payment settings, documentation and support tickets.

The application has no backend of its own. It talks to the RECO backend API, which
lives in a separate repository, as does the customer webshop.

## Requirements

- Node.js 24 (see `.nvmrc`; run `nvm use` if you use nvm)
- npm

## Local setup

Install the dependencies:

```bash
npm ci
```

Start the backend API so that it listens on `http://localhost:8000`. In development
the application calls the API directly at that address: `src/environments/environment.ts`
sets `apiBaseUrl` to `http://localhost:8000`, and every service builds its URLs from
`apiBaseUrl` (`/api/...` for authentication and exports, `/api/v1/...` for resources).

The dev server also loads `proxy.conf.json`, which forwards `/api` and `/uploads` to a
local backend. The proxy only takes effect for relative URLs, that is when `apiBaseUrl`
is set to an empty string. Adjust the targets in `proxy.conf.json` to your backend if
you work that way.

Start the dev server:

```bash
npm start
```

The application is served at `http://localhost:4201` (the port is set in `angular.json`).

To log in you need an account with the `ROLE_ADMIN` role, created in the backend.
Accounts without that role are signed out again with a "no access" message, because
this application only has an admin area.

## Build configurations

```bash
npm run build                          # production (default)
npx ng build --configuration staging
npx ng build --configuration development
```

| Configuration | Environment file | Notes |
|---------------|------------------|-------|
| `production` | `src/environments/environment.prod.ts` | Default for `ng build`. Optimized, hashed file names, bundle size budgets. |
| `staging` | `src/environments/environment.staging.ts` | Same build settings as `production` with its own environment file. |
| `development` | `src/environments/environment.ts` | Unoptimized, with source maps. Default for `ng serve`. |

The build is written to `dist/admin-app`; the files to deploy are in
`dist/admin-app/browser`.

An environment file holds the API base URL, the API path and, for deployed builds,
`idleTimeoutMinutes`. There is no mock or offline login: every environment needs a
running backend. An environment file must never contain keys, passwords or tokens:
everything in it ships to the browser.

## Tests

Unit tests run with Karma and Jasmine:

```bash
npm test                                                  # watch mode
npx ng test --watch=false --browsers=ChromeHeadless       # single run, as in CI
```

End-to-end tests run with Playwright against a running backend on
`http://localhost:8000`. Playwright starts the dev server itself (or reuses one that is
already running on port 4201).

```bash
npm run e2e
```

The test accounts are read from environment variables and are never committed:

- `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`: an account with `ROLE_ADMIN`

See `e2e/README.md` for the test layout, the page objects and troubleshooting.

The CI workflow in `.github/workflows/ci.yml` runs `npm audit` on the runtime
dependencies, the type check, the unit tests, a production build and a secret scan.
A finding of the secret scan that was read and is not a secret goes into
`.gitleaksignore` with a line saying what it is; a real secret is replaced on the
server and removed from the code instead.

## Project structure

```
src/
  app/
    core/        Authentication, route guards, data models and services
      auth/        AuthService, HTTP interceptor, auth and role guards, idle timeout, password policy
      models/      TypeScript interfaces for the API resources
      services/    Application services (logger, alerts, API failure feedback, column settings); services/http holds one API service per resource
    features/    One folder per screen or resource, loaded lazily from app.routes.ts
    layout/      Application shell: sidebar, top bar, mobile menu; navigation.ts defines the menu entries both menus render
    shared/      Components and helpers used by several features (alert dialog, address modal, date picker, text editor, column selector)
    ui-kit/      Generic UI components grouped as atoms, molecules and organisms, plus shared SCSS mixins
    app.routes.ts, app.config.ts, app.component.*
  environments/  One environment file per build configuration
  index.html     Page shell, including the content security policy
  styles.scss    Global styles
public/          Static assets copied to the build as they are
e2e/             Playwright tests
```

Import aliases are defined in `tsconfig.json`: `@core/*`, `@shared/*`, `@features/*`,
`@models/*`, `@services/*`, `@env/*` and `@app/ui-kit`.

## Conventions

- **Authentication uses HttpOnly cookies.** The backend sets the access and refresh
  cookies on `POST /api/login_check`; the application loads the current user from
  `GET /api/me`. No token is stored in `localStorage`, `sessionStorage` or in code. Only
  a non-sensitive copy of the user profile is cached in `localStorage` so the guards can
  decide on reload, and it is checked against `/api/me` on startup.
- **The HTTP interceptor** (`core/auth/auth.interceptor.ts`) sends every request with
  credentials. On a 401 it calls `POST /api/token/refresh` once and replays the request;
  requests that fail while a refresh is running wait for it. If the refresh fails, the
  user is logged out and sent to `/login`. Login, refresh and logout requests are not
  retried.
- **Admin only.** Every route under `/admin` is protected by `AuthGuard` and `RoleGuard`
  and requires `ROLE_ADMIN`.
- **Idle logout.** `IdleTimeoutService` logs the user out after a period without
  activity: 30 minutes by default, configurable per environment with
  `idleTimeoutMinutes`. The last activity is shared between browser tabs.
- **Signals and OnPush.** Components are standalone and use
  `ChangeDetectionStrategy.OnPush`; most component state is held in signals. Code that
  changes a plain field from an asynchronous callback has to call `markForCheck()`.
- **Failed requests.** The API services pass errors on to their callers; none turns a
  failed request into an empty result. A list or edit screen whose data could not be
  loaded shows an error state with Retry (`ui-load-error`, or the `loadError` input of
  `ui-data-table`), and an edit screen keeps Save disabled until its record is loaded.
  A failed delete, export or update is reported through `ApiFeedbackService`, which logs
  the error and shows the reason the API gave in a toast.
- **Exports.** The Excel exports of companies, users and products ignore the list
  filters, so their buttons are labelled "Export all". The order export follows the
  search and the status tab and is not offered on the Drafts tab.
- **Rich text.** The text editor stores alignment as a `text-align-left`, `-center`,
  `-right` or `-justify` class, because the HTML sanitizer removes inline styles. A page
  that displays this content needs CSS rules for these four classes.
- **Logging.** Application code logs through `LoggerService` (`core/services/logger.service.ts`),
  not `console`. Production builds log warnings and errors only, and an HTTP error is
  reduced to its status and URL so that response bodies never reach the console.
- **API format.** Requests use JSON-LD (`application/ld+json`), and `PATCH` requests use
  `application/merge-patch+json`. Collections return their items in `member` and the
  total count in `totalItems`.

## Deployment

The build is a set of static files, served by a web server. The server must return
`index.html` for unknown paths so that the client-side routes work.

- The content security policy is a `<meta>` tag in `src/index.html`. It allows API calls
  and uploads from the application's own origin only (plus `localhost:8000` for
  development). Headers that cannot be set from a `<meta>` tag, such as
  `X-Frame-Options: DENY`, have to be set by the web server.
- In the `staging` and `production` environment files `apiBaseUrl` is the admin
  application's own host. The web server for that host is expected to route `/api` and
  `/uploads` to the backend, which keeps the admin session cookie separate from the
  webshop's.
- A deployment needs an environment file with the right `apiBaseUrl` for its host.

See `SECURITY.md` for how to report a vulnerability and for the rules on secrets and data.
