# E2E Testing Guide

This guide covers the End-to-End testing setup for the RECO Admin Client.

## Overview

The E2E tests use **Playwright** with a **Page Object Model (POM)** pattern for maintainable, reusable test code.

## Test Structure

```
e2e/
├── pages/                    # Page Object Models
│   ├── base.page.ts         # Base page with common methods
│   ├── login.page.ts        # Login page object
│   ├── admin-module.page.ts # Generic admin module POM and module configs
│   └── index.ts             # Exports all page objects
├── fixtures/                 # Test fixtures and data
│   ├── auth.fixture.ts      # Authentication fixture
│   ├── api-cleanup.ts       # Removes E2E records through the API
│   └── test-data.ts         # Test accounts and test data
├── .auth/                    # Auth state storage (gitignored)
├── global-setup.ts          # Logs in once and saves the auth state
├── global-teardown.ts       # Removes E2E records after the run
├── auth.spec.ts             # Authentication tests
├── dashboard.spec.ts        # Dashboard tests
├── simple-crud.spec.ts      # Simple CRUD modules (POM-based)
├── users.spec.ts            # Users module tests
├── products.spec.ts         # Products module tests
├── accounts.spec.ts         # Accounts module tests
├── documentation.spec.ts    # Documentation module tests
├── shop-orders.spec.ts      # Shop Orders (read-only) tests
├── support-tickets.spec.ts  # Support Tickets tests
└── README.md                # This file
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
- Product Groups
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

Tests use a global setup to authenticate once and reuse the session:

1. `global-setup.ts` logs in and saves auth state to `e2e/.auth/user.json`
2. Tests use the saved auth state via `storageState` config
3. Auth state is cached for the test session

### Test Credentials

Credentials are **not** committed. They are read from environment variables, and a
run fails with a clear `Missing environment variable ...` error when one it needs is
not set:

| Variable | Used for |
|----------|----------|
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | Admin account (`ROLE_ADMIN`) - global setup, auth tests, teardown/cleanup. **Required.** |
| `E2E_CLIENT_ADMIN_EMAIL` / `E2E_CLIENT_ADMIN_PASSWORD` | Client admin account (`ROLE_CLIENT_ADMIN`) - only needed by tests that use `TEST_USERS.clientAdmin`. |
| `E2E_CLIENT_EMAIL` / `E2E_CLIENT_PASSWORD` | Client account (`ROLE_CLIENT`) - only needed by tests that use `TEST_USERS.client`. |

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
- Delete `e2e/.auth/user.json` and re-run
- Verify credentials are correct
- Check if backend is responding

### Flaky Tests
- Add explicit waits for data loading
- Use `toPass()` for polling assertions
- Check for race conditions

## Configuration

See `playwright.config.ts` for:
- Browser settings
- Timeout configurations
- Base URL
- Screenshot/video settings
- Retry policies
