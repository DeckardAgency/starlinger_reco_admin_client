import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpParams, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { BaseHttpService } from './base-http.service';

type ParamValue = string | number | boolean | undefined | null;

// Exposes the protected helpers the API services are built on.
@Injectable()
class ProbeService extends BaseHttpService {
  url(...segments: string[]): string { return this.buildUrl(...segments); }
  params(values: Record<string, ParamValue>): HttpParams { return this.buildParams(values); }
  read<T>(url: string, params?: HttpParams): Observable<T> { return this.getWithJsonLd<T>(url, params); }
  create<T>(url: string, body: unknown): Observable<T> { return this.postWithJsonLd<T>(url, body); }
  patch<T>(url: string, body: unknown): Observable<T> { return this.patchWithJsonLd<T>(url, body); }
  removeJsonLd<T>(url: string): Observable<T> { return this.deleteWithJsonLd<T>(url); }
  remove<T>(url: string): Observable<T> { return this.delete<T>(url); }
}

describe('BaseHttpService', () => {
  const api = `${environment.apiBaseUrl}${environment.apiPath}`;
  let service: ProbeService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ProbeService]
    });
    service = TestBed.inject(ProbeService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  describe('URL building', () => {
    it('puts the segments after the API base URL and path', () => {
      expect(service.url('users')).toBe(`${api}/users`);
      expect(service.url('orders', '15', 'tracking', 'refresh')).toBe(`${api}/orders/15/tracking/refresh`);
    });
  });

  describe('query parameters', () => {
    it('turns numbers and booleans into strings', () => {
      const params = service.params({ page: 2, itemsPerPage: 30, isActive: false, name: 'bolt' });

      expect(params.get('page')).toBe('2');
      expect(params.get('itemsPerPage')).toBe('30');
      expect(params.get('isActive')).toBe('false');
      expect(params.get('name')).toBe('bolt');
    });

    it('leaves out undefined and null but keeps zero, false and the empty string', () => {
      const params = service.params({ a: undefined, b: null, c: 0, d: false, e: '' });

      expect(params.keys().sort()).toEqual(['c', 'd', 'e']);
      expect(params.get('c')).toBe('0');
      expect(params.get('d')).toBe('false');
      expect(params.get('e')).toBe('');
    });

    it('keeps bracketed filter names such as order[name] and encodes an ampersand in a value', () => {
      const params = service.params({ 'order[name]': 'asc', search: 'a&b c' });
      service.read(`${api}/things`, params).subscribe();

      const req = httpMock.expectOne(r => r.url === `${api}/things`);
      expect(req.request.params.get('order[name]')).toBe('asc');
      expect(req.request.params.get('search')).toBe('a&b c');
      expect(req.request.urlWithParams).toContain('search=a%26b%20c');
      req.flush({ member: [], totalItems: 0 });
    });
  });

  describe('requests', () => {
    it('reads with JSON-LD headers and returns the collection as the API sends it', () => {
      let result: unknown;
      service.read(`${api}/things`).subscribe(value => (result = value));

      const req = httpMock.expectOne(`${api}/things`);
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('Accept')).toBe('application/ld+json');
      req.flush({ member: [{ id: 1 }], totalItems: 41 });

      expect(result).toEqual({ member: [{ id: 1 }], totalItems: 41 });
    });

    it('creates with POST and application/ld+json', () => {
      service.create(`${api}/things`, { name: 'A' }).subscribe();

      const req = httpMock.expectOne(`${api}/things`);
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(req.request.headers.get('Accept')).toBe('application/ld+json');
      expect(req.request.body).toEqual({ name: 'A' });
      req.flush({ id: 1, name: 'A' });
    });

    it('updates with PATCH and application/merge-patch+json', () => {
      service.patch(`${api}/things/1`, { name: null }).subscribe();

      const req = httpMock.expectOne(`${api}/things/1`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      expect(req.request.headers.get('Accept')).toBe('application/ld+json');
      // A null in a merge patch removes the value, so it must reach the API.
      expect(req.request.body).toEqual({ name: null });
      req.flush({ id: 1 });
    });

    it('deletes with DELETE and no body', () => {
      service.removeJsonLd(`${api}/things/1`).subscribe();
      service.remove(`${api}/things/2`).subscribe();

      const first = httpMock.expectOne(`${api}/things/1`);
      expect(first.request.method).toBe('DELETE');
      expect(first.request.body).toBeNull();
      expect(first.request.headers.get('Accept')).toBe('application/ld+json');
      first.flush(null, { status: 204, statusText: 'No Content' });

      const second = httpMock.expectOne(`${api}/things/2`);
      expect(second.request.method).toBe('DELETE');
      second.flush(null, { status: 204, statusText: 'No Content' });
    });

    it('lets API errors reach the caller with status and body', () => {
      const calls: Array<[string, Observable<unknown>]> = [
        ['GET', service.read(`${api}/things/9`)],
        ['POST', service.create(`${api}/things/9`, {})],
        ['PATCH', service.patch(`${api}/things/9`, {})],
        ['DELETE', service.removeJsonLd(`${api}/things/9`)]
      ];
      for (const [method, call] of calls) {
        let error: HttpErrorResponse | undefined;
        call.subscribe({ error: (e: HttpErrorResponse) => (error = e) });
        httpMock.expectOne(r => r.method === method).flush(
          { violations: [{ propertyPath: 'name', message: 'This value should not be blank.' }] },
          { status: 422, statusText: 'Unprocessable Content' }
        );
        expect(error?.status).withContext(method).toBe(422);
        expect(error?.error.violations[0].propertyPath).withContext(method).toBe('name');
      }
    });
  });
});
