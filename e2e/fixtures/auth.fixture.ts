import { test as base } from '@playwright/test';

/**
 * Auth fixture.
 *
 * The global setup logs in once and saves the storage state, which every test
 * reuses. Use `authenticatedPage` to make the auth requirement explicit; the
 * regular `page` is authenticated as well.
 */
export const test = base.extend<{ authenticatedPage: typeof base.prototype.page }>({
  authenticatedPage: async ({ page }, use) => {
    // Page is already authenticated via storageState in playwright.config.ts
    await use(page);
  },
});

export { expect } from '@playwright/test';
