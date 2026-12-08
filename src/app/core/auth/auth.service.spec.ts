import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { LoggerService } from '@services/logger.service';
import { environment } from '@env/environment';

/**
 * Auth is cookie-based: the service stores no tokens, authenticates via /api/login_check
 * (which sets HttpOnly cookies and returns 204), and hydrates the user from /api/me. The
 * constructor defers a /api/me validation to a microtask, so tests flush that first.
 */
describe('AuthService (cookie auth)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  const meUrl = `${environment.apiBaseUrl}/api/me`;
  const loginUrl = `${environment.apiBaseUrl}/api/login_check`;
  const logoutUrl = `${environment.apiBaseUrl}/api/token/refresh/logout`;
  const forgotPasswordUrl = `${environment.apiBaseUrl}/api/auth/forgot-password`;
  const USER_KEY = 'currentUser';

  const meUser = {
    id: 1, email: 'test@test.com', username: 'test',
    firstName: 'Test', lastName: 'User', roles: ['ROLE_USER'], client: null
  };
  const archivedClient = { id: 9, name: 'X', code: 'X', isActive: false, isArchived: true };

  function build(): void {
    const noop = () => {};
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: LoggerService,
          useValue: { createLogger: () => ({ debug: noop, info: noop, warn: noop, error: noop }) }
        }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AuthService);
  }

  // Builds the service and answers the deferred /api/me validation.
  function boot(meStatus = 401, meBody: object = {}): void {
    build();
    flushMicrotasks();
    const req = httpMock.expectOne(meUrl);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    if (meStatus >= 400) {
      req.flush({}, { status: meStatus, statusText: 'Error' });
    } else {
      req.flush(meBody);
    }
  }

  function cachedUser(): unknown {
    const raw = localStorage.getItem(USER_KEY);
    return raw === null ? null : JSON.parse(raw);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('startup', () => {
    it('is unauthenticated when /me returns 401', fakeAsync(() => {
      boot(401);
      expect(service.isAuthenticated()).toBeFalse();
      expect(service.getCurrentUser()).toBeNull();
    }));

    it('authenticates from /me when the session cookie is still valid', fakeAsync(() => {
      boot(200, meUser);
      expect(service.isAuthenticated()).toBeTrue();
      expect(service.getCurrentUser()?.email).toBe('test@test.com');
      expect(cachedUser()).toEqual(jasmine.objectContaining({ id: 1, email: 'test@test.com' }));
    }));

    it('restores a cached user synchronously, then validates via /me', fakeAsync(() => {
      localStorage.setItem(USER_KEY, JSON.stringify({
        id: 1, email: 'c@c.com', firstName: 'C', lastName: 'D', roles: ['ROLE_CLIENT']
      }));
      build();
      expect(service.isAuthenticated()).toBeTrue();
      expect(service.getCurrentUser()?.email).toBe('c@c.com');
      flushMicrotasks();
      httpMock.expectOne(meUrl).flush({ ...meUser, email: 'c@c.com' });
      expect(service.isAuthenticated()).toBeTrue();
    }));

    it('replaces the cached profile with the one the server returns', fakeAsync(() => {
      localStorage.setItem(USER_KEY, JSON.stringify({ ...meUser, roles: ['ROLE_ADMIN'] }));
      boot(200, { ...meUser, roles: ['ROLE_CLIENT'] });

      expect(service.hasRole('ROLE_ADMIN')).toBeFalse();
      expect(service.hasRole('ROLE_CLIENT')).toBeTrue();
      expect(cachedUser()).toEqual(jasmine.objectContaining({ roles: ['ROLE_CLIENT'] }));
    }));

    it('clears the cached profile when /me returns 401', fakeAsync(() => {
      localStorage.setItem(USER_KEY, JSON.stringify(meUser));
      const states: boolean[] = [];
      build();
      service.isAuthenticated$.subscribe(value => states.push(value));
      expect(service.isAuthenticated()).toBeTrue();

      flushMicrotasks();
      httpMock.expectOne(meUrl).flush({}, { status: 401, statusText: 'Unauthorized' });

      expect(service.isAuthenticated()).toBeFalse();
      expect(service.getCurrentUser()).toBeNull();
      expect(localStorage.getItem(USER_KEY)).toBeNull();
      expect(states).toEqual([true, false]);
    }));

    it('ends the session when the validated user belongs to an archived client', fakeAsync(() => {
      localStorage.setItem(USER_KEY, JSON.stringify(meUser));
      boot(200, { ...meUser, client: archivedClient });

      const logoutReq = httpMock.expectOne(logoutUrl);
      expect(logoutReq.request.method).toBe('POST');
      logoutReq.flush({});
      expect(service.isAuthenticated()).toBeFalse();
      expect(localStorage.getItem(USER_KEY)).toBeNull();
    }));

    for (const raw of ['{not json', 'undefined', 'null', '']) {
      it(`ignores an unusable cached profile (${JSON.stringify(raw)})`, fakeAsync(() => {
        localStorage.setItem(USER_KEY, raw);
        build();
        expect(service.isAuthenticated()).toBeFalse();
        expect(service.getCurrentUser()).toBeNull();
        flushMicrotasks();
        httpMock.expectOne(meUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
      }));
    }
  });

  describe('login', () => {
    it('posts the credentials then hydrates via /me, storing no tokens', fakeAsync(() => {
      boot(401);
      let result: boolean | undefined;
      service.login('test@test.com', 'pw').subscribe(r => (result = r));

      const loginReq = httpMock.expectOne(loginUrl);
      expect(loginReq.request.method).toBe('POST');
      expect(loginReq.request.body).toEqual({ username: 'test@test.com', password: 'pw' });
      expect(loginReq.request.withCredentials).toBe(true);
      loginReq.flush(null, { status: 204, statusText: 'No Content' });

      const meReq = httpMock.expectOne(meUrl);
      expect(meReq.request.withCredentials).toBe(true);
      meReq.flush(meUser);

      expect(result).toBeTrue();
      expect(service.isAuthenticated()).toBeTrue();
      expect(service.getCurrentUser()?.email).toBe('test@test.com');
      expect(localStorage.getItem('auth_token')).toBeNull();
      expect(localStorage.getItem('refresh_token')).toBeNull();
    }));

    it('caches only the profile fields, never the password', fakeAsync(() => {
      boot(401);
      service.login('test@test.com', 'S3cret-pw').subscribe();
      httpMock.expectOne(loginUrl).flush(null, { status: 204, statusText: 'No Content' });
      httpMock.expectOne(meUrl).flush({
        ...meUser,
        client: { id: 3, name: 'Acme', code: 'AC', isActive: true, isArchived: false, secret: 'x' }
      });

      expect(cachedUser()).toEqual({
        id: 1, username: 'test', email: 'test@test.com', firstName: 'Test', lastName: 'User',
        roles: ['ROLE_USER'],
        client: { id: 3, name: 'Acme', code: 'AC', isActive: true, isArchived: false }
      });
      expect(localStorage.getItem(USER_KEY)).not.toContain('S3cret-pw');
      expect(Object.keys(localStorage)).toEqual([USER_KEY]);
    }));

    it('fills in defaults for fields /me leaves out', fakeAsync(() => {
      boot(401);
      service.login('a@b.c', 'pw').subscribe();
      httpMock.expectOne(loginUrl).flush(null, { status: 204, statusText: 'No Content' });
      httpMock.expectOne(meUrl).flush({ id: 7, email: 'a@b.c' });

      expect(service.getCurrentUser()).toEqual(jasmine.objectContaining({
        id: 7, username: 'a@b.c', email: 'a@b.c', firstName: '', lastName: '', roles: []
      }));
      expect(service.getCurrentUser()?.client).toBeUndefined();
    }));

    it('rejects an archived client and does not authenticate', fakeAsync(() => {
      boot(401);
      let error: Error | undefined;
      service.login('t@t.com', 'pw').subscribe({ error: (e: Error) => (error = e) });
      httpMock.expectOne(loginUrl).flush(null, { status: 204, statusText: 'No Content' });
      httpMock.expectOne(meUrl).flush({ ...meUser, client: archivedClient });
      // The server session is ended as well.
      const logoutReq = httpMock.expectOne(logoutUrl);
      expect(logoutReq.request.method).toBe('POST');
      expect(logoutReq.request.withCredentials).toBe(true);
      logoutReq.flush({});

      expect(error?.message).toBe('Your company account has been archived. Please contact support for assistance.');
      expect(service.isAuthenticated()).toBeFalse();
      expect(localStorage.getItem(USER_KEY)).toBeNull();
    }));

    it('surfaces a 401 without asking for the profile', fakeAsync(() => {
      boot(401);
      let error: HttpErrorResponse | undefined;
      service.login('bad', 'bad').subscribe({ error: (e: HttpErrorResponse) => (error = e) });
      httpMock.expectOne(loginUrl).flush({}, { status: 401, statusText: 'Unauthorized' });

      expect(error?.status).toBe(401);
      expect(service.isAuthenticated()).toBeFalse();
      httpMock.expectNone(meUrl);
    }));

    it('fails with a readable message when the profile cannot be loaded after login', fakeAsync(() => {
      boot(401);
      let error: Error | undefined;
      service.login('test@test.com', 'pw').subscribe({ error: (e: Error) => (error = e) });
      httpMock.expectOne(loginUrl).flush(null, { status: 204, statusText: 'No Content' });
      httpMock.expectOne(meUrl).flush({}, { status: 500, statusText: 'Server Error' });

      expect(error?.message).toBe('Could not load your profile. Please try again.');
      expect(service.isAuthenticated()).toBeFalse();
      expect(localStorage.getItem(USER_KEY)).toBeNull();
    }));
  });

  describe('logout', () => {
    it('posts to /api/token/refresh/logout and clears the user', fakeAsync(() => {
      boot(200, meUser);
      expect(service.isAuthenticated()).toBeTrue();
      service.logout();
      const req = httpMock.expectOne(logoutUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.withCredentials).toBe(true);
      req.flush({});
      expect(service.isAuthenticated()).toBeFalse();
      expect(service.getCurrentUser()).toBeNull();
      expect(localStorage.getItem(USER_KEY)).toBeNull();
    }));

    it('clears the local session even when the server call fails', fakeAsync(() => {
      boot(200, meUser);
      let current: unknown = 'unset';
      service.currentUser$.subscribe(user => (current = user));

      service.logout();
      // The local state is cleared without waiting for the response.
      expect(service.isAuthenticated()).toBeFalse();
      httpMock.expectOne(logoutUrl).flush({}, { status: 500, statusText: 'Server Error' });

      expect(current).toBeNull();
      expect(localStorage.getItem(USER_KEY)).toBeNull();
    }));
  });

  describe('forgotPassword', () => {
    it('posts the email to the public endpoint', fakeAsync(() => {
      boot(401);
      let completed = false;
      service.forgotPassword('someone@example.com').subscribe({ complete: () => (completed = true) });

      const req = httpMock.expectOne(forgotPasswordUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ email: 'someone@example.com' });
      req.flush(null, { status: 204, statusText: 'No Content' });
      expect(completed).toBeTrue();
    }));

    it('passes a failure on to the caller', fakeAsync(() => {
      boot(401);
      let error: HttpErrorResponse | undefined;
      service.forgotPassword('someone@example.com').subscribe({ error: (e: HttpErrorResponse) => (error = e) });
      httpMock.expectOne(forgotPasswordUrl).flush({}, { status: 429, statusText: 'Too Many Requests' });
      expect(error?.status).toBe(429);
    }));
  });

  it('hasRole and isClientArchived read the current user', fakeAsync(() => {
    boot(200, {
      ...meUser, roles: ['ROLE_ADMIN', 'ROLE_USER'],
      client: { id: 3, name: 'Acme', code: 'AC', isActive: true, isArchived: false }
    });
    expect(service.hasRole('ROLE_ADMIN')).toBeTrue();
    expect(service.hasRole('ROLE_MISSING')).toBeFalse();
    expect(service.isClientArchived()).toBeFalse();
  }));

  it('hasRole is false for everyone when nobody is logged in', fakeAsync(() => {
    boot(401);
    expect(service.hasRole('ROLE_USER')).toBeFalse();
    expect(service.isClientArchived()).toBeFalse();
  }));
});
