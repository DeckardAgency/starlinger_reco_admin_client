import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, HttpErrorResponse, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { TokenRefreshService } from '@services/http/token-refresh.service';
import { Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

describe('AuthInterceptor (cookie auth)', () => {
  let httpMock: HttpTestingController;
  let httpClient: HttpClient;
  let authService: jasmine.SpyObj<AuthService>;
  let tokenRefreshService: jasmine.SpyObj<TokenRefreshService>;
  let router: jasmine.SpyObj<Router>;

  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  beforeEach(() => {
    authService = jasmine.createSpyObj('AuthService', ['logout']);
    tokenRefreshService = jasmine.createSpyObj('TokenRefreshService', ['refreshToken']);
    router = jasmine.createSpyObj('Router', ['navigate']);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
        { provide: AuthService, useValue: authService },
        { provide: TokenRefreshService, useValue: tokenRefreshService },
        { provide: Router, useValue: router }
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    httpClient = TestBed.inject(HttpClient);
  });

  afterEach(() => httpMock.verify());

  it('sends requests with credentials and no Authorization header', () => {
    httpClient.get('/api/test').subscribe();
    const req = httpMock.expectOne('/api/test');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('sends writes with credentials and leaves body and headers untouched', () => {
    httpClient.patch('/api/v1/users/5', { firstName: 'A' }, {
      headers: { 'Content-Type': 'application/merge-patch+json' }
    }).subscribe();
    const req = httpMock.expectOne('/api/v1/users/5');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({ firstName: 'A' });
    expect(req.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
    req.flush({});
  });

  it('passes auth endpoints through (still credentialed, no refresh loop)', () => {
    httpClient.post('/api/login_check', {}).subscribe();
    const req = httpMock.expectOne('/api/login_check');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({}, { status: 204, statusText: 'No Content' });
  });

  for (const url of ['/api/login_check', '/api/token/refresh', '/api/token/refresh/logout', 'https://api.example.test/api/token/refresh']) {
    it(`does not try to refresh when ${url} answers 401`, () => {
      let error: HttpErrorResponse | undefined;
      httpClient.post(url, {}).subscribe({ error: (e: HttpErrorResponse) => (error = e) });

      const req = httpMock.expectOne(url);
      expect(req.request.withCredentials).toBe(true);
      req.flush({}, unauthorized);

      expect(error?.status).toBe(401);
      expect(tokenRefreshService.refreshToken).not.toHaveBeenCalled();
      expect(authService.logout).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
    });
  }

  it('on 401 attempts a cookie refresh and replays the request', () => {
    tokenRefreshService.refreshToken.and.returnValue(of({}));
    let data: unknown;
    httpClient.post('/api/protected', { a: 1 }).subscribe(value => (data = value));

    httpMock.expectOne('/api/protected').flush({}, unauthorized);
    // The replay carries no token: the server has rotated the cookie.
    const retry = httpMock.expectOne('/api/protected');
    expect(retry.request.method).toBe('POST');
    expect(retry.request.body).toEqual({ a: 1 });
    expect(retry.request.withCredentials).toBe(true);
    expect(retry.request.headers.has('Authorization')).toBe(false);
    retry.flush({ ok: true });

    expect(data).toEqual({ ok: true });
    expect(tokenRefreshService.refreshToken).toHaveBeenCalledTimes(1);
    expect(authService.logout).not.toHaveBeenCalled();
  });

  it('refreshes once only: a replay that is rejected again is not retried', () => {
    tokenRefreshService.refreshToken.and.returnValue(of({}));
    let error: HttpErrorResponse | undefined;
    httpClient.get('/api/protected').subscribe({ error: (e: HttpErrorResponse) => (error = e) });

    httpMock.expectOne('/api/protected').flush({}, unauthorized);
    httpMock.expectOne('/api/protected').flush({}, unauthorized);

    expect(error?.status).toBe(401);
    expect(tokenRefreshService.refreshToken).toHaveBeenCalledTimes(1);
  });

  it('shares one refresh between concurrent 401 responses and replays all of them', () => {
    const refresh = new Subject<unknown>();
    tokenRefreshService.refreshToken.and.returnValue(refresh);
    const results: Record<string, unknown> = {};
    for (const name of ['a', 'b', 'c']) {
      httpClient.get(`/api/${name}`).subscribe(value => (results[name] = value));
    }

    for (const name of ['a', 'b', 'c']) {
      httpMock.expectOne(`/api/${name}`).flush({}, unauthorized);
    }
    expect(tokenRefreshService.refreshToken).toHaveBeenCalledTimes(1);
    // Nothing is replayed before the refresh has finished.
    httpMock.expectNone('/api/a');
    httpMock.expectNone('/api/b');

    refresh.next({});
    refresh.complete();
    for (const name of ['a', 'b', 'c']) {
      httpMock.expectOne(`/api/${name}`).flush({ name });
    }

    expect(results).toEqual({ a: { name: 'a' }, b: { name: 'b' }, c: { name: 'c' } });
    expect(tokenRefreshService.refreshToken).toHaveBeenCalledTimes(1);
  });

  it('starts a new refresh for a 401 that arrives after an earlier refresh completed', () => {
    tokenRefreshService.refreshToken.and.returnValue(of({}));

    httpClient.get('/api/first').subscribe();
    httpMock.expectOne('/api/first').flush({}, unauthorized);
    httpMock.expectOne('/api/first').flush({});

    httpClient.get('/api/second').subscribe();
    httpMock.expectOne('/api/second').flush({}, unauthorized);
    httpMock.expectOne('/api/second').flush({});

    expect(tokenRefreshService.refreshToken).toHaveBeenCalledTimes(2);
  });

  it('on refresh failure logs out and redirects to /login', () => {
    tokenRefreshService.refreshToken.and.returnValue(throwError(() => new Error('refresh failed')));
    let error: Error | undefined;
    httpClient.get('/api/protected').subscribe({ error: (e: Error) => (error = e) });

    httpMock.expectOne('/api/protected').flush({}, unauthorized);

    expect(error?.message).toBe('refresh failed');
    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login']);
  });

  it('fails the waiting requests too when the shared refresh fails, logging out once', () => {
    const refresh = new Subject<unknown>();
    tokenRefreshService.refreshToken.and.returnValue(refresh);
    const errors: string[] = [];
    httpClient.get('/api/a').subscribe({ error: () => errors.push('a') });
    httpClient.get('/api/b').subscribe({ error: () => errors.push('b') });
    httpMock.expectOne('/api/a').flush({}, unauthorized);
    httpMock.expectOne('/api/b').flush({}, unauthorized);

    refresh.error(new Error('refresh failed'));

    expect(errors.sort()).toEqual(['a', 'b']);
    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login']);
    // No replay is sent.
    httpMock.expectNone('/api/a');
    httpMock.expectNone('/api/b');
  });

  it('passes non-401 errors through without refresh or logout', () => {
    for (const status of [400, 403, 404, 422, 500]) {
      let error: HttpErrorResponse | undefined;
      httpClient.get('/api/failing').subscribe({ error: (e: HttpErrorResponse) => (error = e) });
      httpMock.expectOne('/api/failing').flush({}, { status, statusText: 'Error' });
      expect(error?.status).withContext(String(status)).toBe(status);
    }
    expect(tokenRefreshService.refreshToken).not.toHaveBeenCalled();
    expect(authService.logout).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('passes successful requests through', () => {
    let data: unknown;
    httpClient.get('/api/data').subscribe(value => (data = value));
    httpMock.expectOne('/api/data').flush({ id: 1 });
    expect(data).toEqual({ id: 1 });
  });
});
