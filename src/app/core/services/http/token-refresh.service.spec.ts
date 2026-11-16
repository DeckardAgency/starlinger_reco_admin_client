import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env/environment';
import { LoggerService } from '@services/logger.service';
import { TokenRefreshService } from './token-refresh.service';

describe('TokenRefreshService', () => {
  const refreshUrl = `${environment.apiBaseUrl}/api/token/refresh`;
  let service: TokenRefreshService;
  let httpMock: HttpTestingController;
  let logError: jasmine.Spy;

  beforeEach(() => {
    logError = jasmine.createSpy('error');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LoggerService, useValue: { createLogger: () => ({ error: logError }) } }
      ]
    });
    service = TestBed.inject(TokenRefreshService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('posts an empty body with credentials: the refresh token travels only as a cookie', () => {
    let done = false;
    service.refreshToken().subscribe(() => (done = true));

    const req = httpMock.expectOne(refreshUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({});
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(done).toBeTrue();
  });

  it('passes a rejected refresh on to the caller', () => {
    let error: HttpErrorResponse | undefined;
    service.refreshToken().subscribe({ error: (e: HttpErrorResponse) => (error = e) });

    httpMock.expectOne(refreshUrl).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(error?.status).toBe(401);
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
