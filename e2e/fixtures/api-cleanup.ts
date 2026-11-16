import { APIRequestContext, request } from '@playwright/test';
import { TEST_USERS } from './test-data';

const API_ORIGIN = 'http://localhost:8000';
const API_BASE = `${API_ORIGIN}/api/v1`;
const JSON_LD = { Accept: 'application/ld+json' };

/**
 * Opens an API session as the admin test user. The backend answers the login with
 * HttpOnly cookies and an empty body; the request context stores the cookies and
 * sends them with every later call. Dispose the context when done.
 */
export async function createApiSession(): Promise<APIRequestContext> {
  const api = await request.newContext();
  const response = await api.post(`${API_ORIGIN}/api/login_check`, {
    data: {
      username: TEST_USERS.admin.email,
      password: TEST_USERS.admin.password,
    },
  });

  if (!response.ok()) {
    await api.dispose();
    throw new Error(`API login failed: ${response.status()} ${response.statusText()}`);
  }

  return api;
}

/**
 * Deletes every record of an endpoint whose match field marks it as test data:
 * it contains "e2e" or starts with "edited_" (case-insensitive). Reads up to 500
 * items. Returns the number of deleted records and throws when the list call fails.
 */
export async function deleteE2ERecords(
  api: APIRequestContext,
  endpoint: string,
  matchField: string = 'name',
): Promise<number> {
  const listResponse = await api.get(`${API_BASE}${endpoint}`, {
    headers: JSON_LD,
    params: { itemsPerPage: 500 },
  });
  if (!listResponse.ok()) {
    throw new Error(`list failed (HTTP ${listResponse.status()})`);
  }

  const data = await listResponse.json();
  const items: Array<Record<string, unknown>> = data.member ?? [];
  let deleted = 0;

  for (const item of items) {
    const value = item[matchField];
    const lower = typeof value === 'string' ? value.toLowerCase() : '';
    if (!lower.includes('e2e') && !lower.startsWith('edited_')) continue;

    const deleteResponse = await api.delete(`${API_BASE}${endpoint}/${item['id']}`, { headers: JSON_LD });
    if (deleteResponse.ok()) {
      deleted++;
    }
  }

  return deleted;
}

// One API session per worker process, opened on first use
let workerSession: Promise<APIRequestContext> | null = null;

/**
 * Best-effort cleanup for test.afterAll(): removes the test records of one endpoint
 * and never fails the run. The global teardown repeats the cleanup for all endpoints.
 */
export async function cleanupE2ERecords(
  endpoint: string,
  matchField: string = 'name',
): Promise<number> {
  try {
    workerSession ??= createApiSession();
    return await deleteE2ERecords(await workerSession, endpoint, matchField);
  } catch {
    workerSession = null;
    return 0;
  }
}
