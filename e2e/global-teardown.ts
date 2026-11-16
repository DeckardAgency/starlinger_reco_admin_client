import { APIRequestContext } from '@playwright/test';
import { createApiSession, deleteE2ERecords } from './fixtures/api-cleanup';

/** Endpoints that tests create records in, with the field that carries the "E2E" marker. */
const ENDPOINTS: Array<{ path: string; field: string }> = [
  { path: '/countries', field: 'name' },
  { path: '/warehouses', field: 'name' },
  { path: '/delivery_types', field: 'name' },
  { path: '/payment_types', field: 'name' },
  { path: '/tax_types', field: 'name' },
  { path: '/discounts', field: 'name' },
  { path: '/product_groups', field: 'name' },
  { path: '/delivery_prices', field: 'name' },
  { path: '/packaging_prices', field: 'name' },
  { path: '/fuel_surcharges', field: 'name' },
  { path: '/clients', field: 'name' },
  { path: '/products', field: 'name' },
  { path: '/users', field: 'firstName' },
  { path: '/documentations', field: 'title' },
];

/**
 * Global teardown: removes the records the tests created. Logs in through the API
 * and deletes every record that carries the "E2E" marker. Cleanup problems are
 * reported but never fail the run.
 */
async function globalTeardown() {
  console.log('\nCleaning up E2E test data');

  let api: APIRequestContext;
  try {
    api = await createApiSession();
  } catch (err) {
    console.log(`  Cleanup skipped: ${(err as Error).message}`);
    return;
  }

  let totalDeleted = 0;

  for (const { path, field } of ENDPOINTS) {
    try {
      const count = await deleteE2ERecords(api, path, field);
      if (count > 0) {
        console.log(`  Removed ${count} E2E record(s) from ${path}`);
        totalDeleted += count;
      }
    } catch (err) {
      console.log(`  ${path}: ${(err as Error).message}`);
    }
  }

  await api.dispose();

  console.log(
    totalDeleted > 0
      ? `  Total E2E records removed: ${totalDeleted}`
      : '  No E2E test data found'
  );
}

export default globalTeardown;
