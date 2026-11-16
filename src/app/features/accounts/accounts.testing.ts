import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture } from '@angular/core/testing';
import { ParamMap, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { environment } from '@env/environment';

/** Base URL of the versioned API, built the same way the HTTP services build it. */
export const API = `${environment.apiBaseUrl}${environment.apiPath}`;
export const CLIENTS_URL = `${API}/clients`;

export const JSON_LD = 'application/ld+json';
export const MERGE_PATCH = 'application/merge-patch+json';

/** Stand-in for ActivatedRoute whose data, params and query params can change during a test. */
export class RouteStub {
  private readonly dataSubject: BehaviorSubject<Record<string, unknown>>;
  private readonly paramSubject: BehaviorSubject<ParamMap>;
  private readonly querySubject: BehaviorSubject<ParamMap>;

  readonly data;
  readonly paramMap;
  readonly queryParamMap;

  constructor(
    data: Record<string, unknown> = {},
    params: Record<string, string> = {},
    queryParams: Record<string, string> = {}
  ) {
    this.dataSubject = new BehaviorSubject(data);
    this.paramSubject = new BehaviorSubject(convertToParamMap(params));
    this.querySubject = new BehaviorSubject(convertToParamMap(queryParams));
    this.data = this.dataSubject.asObservable();
    this.paramMap = this.paramSubject.asObservable();
    this.queryParamMap = this.querySubject.asObservable();
  }

  setData(data: Record<string, unknown>): void {
    this.dataSubject.next(data);
  }

  setParams(params: Record<string, string>): void {
    this.paramSubject.next(convertToParamMap(params));
  }

  setQueryParams(queryParams: Record<string, string>): void {
    this.querySubject.next(convertToParamMap(queryParams));
  }
}

export function loggerStub(): jasmine.SpyObj<{ debug: unknown; info: unknown; warn: unknown; error: unknown }> {
  return jasmine.createSpyObj('LoggerService', ['debug', 'info', 'warn', 'error']);
}

/** A client as the API serializes it; override only what the test cares about. */
export function apiClient(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const id = (overrides['id'] as number | undefined) ?? 7;
  return {
    '@id': `/api/v1/clients/${id}`,
    '@type': 'Client',
    id,
    name: 'Acme Recycling',
    code: 'ACME',
    email: 'office@acme.test',
    vatNumber: 'ATU12345678',
    phoneNumber: '+43 1 234',
    otherPhone: null,
    otherEmail: null,
    fax: null,
    web: 'https://acme.test',
    isActive: true,
    isArchived: false,
    isClientAgent: false,
    purchaseLimit: null,
    amountSpent: null,
    createdAt: '2026-01-10T08:00:00+00:00',
    updatedAt: '2026-01-10T08:00:00+00:00',
    ...overrides
  };
}

export function collection<T>(member: T[], totalItems = member.length): { member: T[]; totalItems: number } {
  return { member, totalItems };
}

/** Requests to one exact URL (query string excluded), optionally narrowed by method. */
export function requestsTo(httpMock: HttpTestingController, url: string, method?: string): TestRequest[] {
  return httpMock.match(req => req.url === url && (!method || req.method === method));
}

/** The single pending request to one exact URL; fails the test when there is none or several. */
export function expectRequest(httpMock: HttpTestingController, url: string, method = 'GET'): TestRequest {
  const matches = requestsTo(httpMock, url, method);
  expect(matches.length).withContext(`${method} ${url}`).toBe(1);
  return matches[0];
}

/** Query parameters of a request as a plain object. */
export function queryOf(req: TestRequest): Record<string, string | null> {
  const params = req.request.params;
  return Object.fromEntries(params.keys().map(key => [key, params.get(key)]));
}

export function textOf(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function textsOf(root: ParentNode, selector: string): string[] {
  return Array.from(root.querySelectorAll(selector)).map(el => textOf(el));
}

/** First button below `root` whose visible text equals `label`. */
export function buttonByText(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(b => textOf(b) === label);
}

export function typeInto<T>(fixture: ComponentFixture<T>, input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

/** Opens the row actions menu of the table row containing `rowText` and clicks one action. */
export function clickRowAction<T>(fixture: ComponentFixture<T>, rowText: string, action: string): void {
  const host: HTMLElement = fixture.nativeElement;
  const row = Array.from(host.querySelectorAll<HTMLElement>('tr.data-table__row'))
    .find(r => textOf(r).includes(rowText)) as HTMLElement;
  (row.querySelector('.actions-trigger') as HTMLButtonElement).click();
  fixture.detectChanges();
  (buttonByText(row, action) as HTMLButtonElement).click();
  fixture.detectChanges();
}
