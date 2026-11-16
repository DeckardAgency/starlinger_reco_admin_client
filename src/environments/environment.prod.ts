export const environment = {
  production: true,
  // Same values as environment.staging.ts. The admin calls the API through its own
  // origin so its session stays separate from the webshop's.
  apiBaseUrl: 'https://admin-webshop.grafit.net', // API + asset URLs
  apiPath: '/api/v1', // for API endpoints
  serverUrl: 'https://admin-webshop.grafit.net', // for server-side rendering
  useDummyAuth: false,
  useMocks: false,
  // Automatic logout after this many minutes without user activity (IdleTimeoutService)
  idleTimeoutMinutes: 30
};
