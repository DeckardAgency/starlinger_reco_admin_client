import { chromium, FullConfig } from '@playwright/test';
import { TEST_USERS } from './fixtures/test-data';

const AUTH_FILE = 'e2e/.auth/user.json';

/**
 * Global setup: logs in once through the login page and saves the browser state.
 * The session lives in HttpOnly cookies, and the application caches the user
 * profile in localStorage; the saved state holds both, so the tests start signed in.
 */
async function globalSetup(config: FullConfig) {
  const { baseURL } = config.projects[0].use;

  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto(`${baseURL}/login`);
  await page.waitForLoadState('networkidle');

  await page.locator('input[name="username"]').fill(TEST_USERS.admin.email);
  await page.locator('input[type="password"]').first().fill(TEST_USERS.admin.password);

  await Promise.all([
    page.waitForResponse(resp => resp.url().includes('login_check')),
    page.locator('button[type="submit"]').first().click(),
  ]);

  await page.waitForURL(/\/admin\//, { timeout: 30000 });

  await context.storageState({ path: AUTH_FILE });
  console.log(`Logged in, auth state saved to ${AUTH_FILE}`);

  await browser.close();
}

export default globalSetup;
