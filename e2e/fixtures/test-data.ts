/**
 * Read a required environment variable. Credentials are never committed: export
 * them in your shell (or CI secrets) before running the suite - see e2e/README.md.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. E2E credentials are read from the environment - see e2e/README.md ("Test Credentials").`
    );
  }
  return value;
}

// Test credentials, resolved lazily so a missing variable fails the step that needs it
export const TEST_USERS = {
  admin: {
    get email() { return requireEnv('E2E_ADMIN_EMAIL'); },
    get password() { return requireEnv('E2E_ADMIN_PASSWORD'); },
    role: 'ROLE_ADMIN',
  },
};
