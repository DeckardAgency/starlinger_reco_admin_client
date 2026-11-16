# E2E Testing Guide

This guide covers the End-to-End testing setup for the RECO Admin Client.

## Overview

The E2E tests use **Playwright** with a **Page Object Model (POM)** pattern for maintainable, reusable test code.

## Test Structure

```
e2e/
  pages/
    base.page.ts          Base page with common waits and helpers
    admin-module.page.ts  Generic page object for the CRUD modules, and the module configs
    index.ts              Exports the page objects
  fixtures/
    api-cleanup.ts        API session (cookie login) and removal of E2E records
    test-data.ts          Test account, read from the environment
  .auth/                  Saved browser state (not committed)
  global-setup.ts         Logs in once through the login page and saves the browser state
  global-teardown.ts      Removes E2E records after the run
  tsconfig.json           Type-check configuration (`npx tsc --noEmit -p e2e/tsconfig.json`)
  auth.spec.ts            Login, logout redirect, session reload, forgot password
  dashboard.spec.ts       Dashboard
  simple-crud.spec.ts     The simple CRUD modules, driven by the module configs
  users.spec.ts           Users
  products.spec.ts        Products
  accounts.spec.ts        Customers (companies)
  documentation.spec.ts   Documentation
  shop-orders.spec.ts     Shop orders (read-only)
  support-tickets.spec.ts Support tickets
```

## Running Tests

### Prerequisites

1. **Start the backend API** (it lives in a separate repository) so that it listens on
   `http://localhost:8000`. The tests and the cleanup code call it at that address.

2. **Set the test credentials** (see "Test Credentials" below).

3. The frontend dev server is started by Playwright (`npm start`, port 4201). A server
   that is already running on that port is reused.

### Run All Tests

```bash
npx playwright test
```

### Run Specific Test File

```bash
npx playwright test simple-crud.spec.ts
```

### Run Tests with UI

```bash
npx playwright test --ui
```

### Run Tests in Debug Mode

```bash
npx playwright test --debug
```

### Run Tests with HTML Report

```bash
npx playwright test --reporter=html
npx playwright show-report
```

### Type-check Without a Backend

The suite cannot run without a backend, but it can always be compiled. CI does this on
every push and pull request:

```bash
npx tsc --noEmit -p e2e/tsconfig.json
```

Run it after changing a page object, a fixture or a spec, so a renamed helper or a
wrong argument is caught before the next run against a backend.

## Test Categories

### 1. Authentication Tests (`auth.spec.ts`)
- Login with valid credentials
- Login with invalid credentials
- Session persistence
- Redirect to login for unauthenticated users

### 2. Simple CRUD Modules (`simple-crud.spec.ts`)
Uses the generic `AdminModulePage` POM to test:
- Countries
- Warehouses
- Delivery Types
- Payment Types
- Tax Types
- Discounts
- Product Categories (API resource `product_groups`)
- Delivery Prices
- Packaging Prices
- Fuel Surcharges

Each module has 8 tests:
1. List view displays data
2. Navigate to create form
3. Create new item
4. Navigate to edit page
5. Edit existing item
6. Delete item
7. Search/filter
8. Cancel and go back

### 3. Complex Module Tests
These modules have custom logic that requires dedicated test files:

- **Users** (`users.spec.ts`) - Role selection, password handling
- **Products** (`products.spec.ts`) - Tabs, toggles, related products
- **Accounts** (`accounts.spec.ts`) - Tabs, contacts, addresses
- **Documentation** (`documentation.spec.ts`) - Editor, search, create, edit and delete

### 4. Other Module Tests
- **Dashboard** (`dashboard.spec.ts`) - Performance overview, quick actions, recent orders
- **Shop Orders** (`shop-orders.spec.ts`) - List, tabs, order details, status badges
- **Support Tickets** (`support-tickets.spec.ts`) - List, status tabs, search, detail view

## Page Object Model

### AdminModulePage

The generic POM for simple CRUD modules:

```typescript
import { AdminModulePage, MODULE_CONFIGS } from './pages';

const modulePage = new AdminModulePage(page, MODULE_CONFIGS.countries);

// Navigation
await modulePage.gotoList();
await modulePage.gotoCreate();
await modulePage.clickAdd();
await modulePage.clickEdit(0);

// Form interactions
await modulePage.fillField('Enter name', 'Test');
await modulePage.selectFirstOption(0);
await modulePage.saveAndExpectList();

// List interactions
await modulePage.search('query');
const rowIndex = await modulePage.findRowWithText('E2E');
await modulePage.clickDeleteAndConfirm(rowIndex);
```

### Adding a New Module

1. Add config to `admin-module.page.ts`:
```typescript
export const MODULE_CONFIGS = {
  // ...
  newModule: {
    name: 'New Module',
    listPath: 'new-module',
    apiEndpoint: '/new_modules',
    primaryField: 'name',
    formFields: [
      { name: 'name', placeholder: 'Enter name', required: true },
      { name: 'description', placeholder: 'Enter description' },
    ],
  },
};
```

2. Add to `SIMPLE_CRUD_MODULES` in `simple-crud.spec.ts`:
```typescript
const SIMPLE_CRUD_MODULES = [
  // ...
  'newModule',
];
```

## Authentication

The backend keeps the session in HttpOnly cookies. `POST /api/login_check` answers with
`204 No Content` and sets the cookies; no token is returned and none is stored by the
application or by the tests.

1. `global-setup.ts` logs in through the login page and saves the browser state
   (cookies and the cached user profile) to `e2e/.auth/user.json`.
2. The `chromium` project starts every test from that state (`storageState` in
   `playwright.config.ts`). The `auth-tests` project runs `auth.spec.ts` without it.
3. Cleanup code does not use the browser. `createApiSession()` in
   `fixtures/api-cleanup.ts` logs in with a Playwright request context, which keeps the
   cookies for the following API calls. `cleanupE2ERecords()` uses it in `afterAll`
   hooks, and `global-teardown.ts` uses it once more for all endpoints.

The setup logs in on every run. The saved state is only valid as long as the session
cookies are.

### Test Credentials

Credentials are **not** committed. They are read from environment variables, and a
run fails with a clear `Missing environment variable ...` error when one it needs is
not set:

| Variable | Used for |
|----------|----------|
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | Admin account (`ROLE_ADMIN`): global setup, auth tests and cleanup. **Required.** |

Export them in your shell (or configure them as CI secrets) before running the tests:

```bash
export E2E_ADMIN_EMAIL=...
export E2E_ADMIN_PASSWORD=...
npx playwright test
```

Use a dedicated test account on a non-production backend; never put the values in
a committed file.

## Best Practices

### 1. Use Page Objects
Always use page objects instead of raw selectors:
```typescript
// Good
await modulePage.clickAdd();

// Avoid
await page.locator('button:has-text("Add")').click();
```

### 2. Wait for Data
Use explicit waits for API responses:
```typescript
await page.waitForResponse(
  resp => resp.url().includes('/api') && resp.status() === 200
);
```

### 3. Handle Missing Data
Skip tests gracefully when test data doesn't exist:
```typescript
if (rowIndex === -1) {
  test.skip(true, 'No test data found');
  return;
}
```

### 4. Use Test Data Prefixes
Mark test data with 'E2E' prefix for easy cleanup:
```typescript
const testData = {
  name: `E2E Test ${Date.now()}`,
};
```

### 5. Clean Up Test Data
Delete test data at the end of test runs to prevent accumulation.

## Troubleshooting

### Tests Timing Out
- Check if servers are running
- Increase timeout in `playwright.config.ts`
- Use `--debug` flag to see what's happening

### Authentication Failures
- Verify that `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` are set and that the account has `ROLE_ADMIN`
- Check that the backend is responding on `http://localhost:8000`
- The session cookies must be accepted for `localhost`: if the backend marks them
  `Secure`, run it so that the cookies are valid over the URL the tests use

### Flaky Tests
- Add explicit waits for data loading
- Use `toPass()` for polling assertions
- Check for race conditions

## Status

The suite needs a running backend and was last changed without one: the session
handling was moved from a stored token to cookies, unused helpers were removed and the
paths were aligned with the current routes (`customers`, `product-categories`). Expect
to adjust selectors or labels on the first run against a backend.

## Configuration

See `playwright.config.ts` for:
- Browser settings
- Timeout configurations
- Base URL
- Screenshot/video settings
- Retry policies
