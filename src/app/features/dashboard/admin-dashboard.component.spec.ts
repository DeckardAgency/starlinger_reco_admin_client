import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { environment } from '@env/environment';
import { LoggerService } from '@core/services/logger.service';
import { PerformanceOverviewComponent } from '@shared/components/performance-overview/performance-overview.component';
import { AdminDashboardComponent } from './admin-dashboard.component';

@Component({ selector: 'app-performance-overview', standalone: true, template: '' })
class PerformanceOverviewStubComponent {}

describe('AdminDashboardComponent', () => {
  const API = `${environment.apiBaseUrl}${environment.apiPath}`;
  const ORDERS_URL = `${API}/orders`;
  const DISTRIBUTION_URL = `${API}/dashboard/order-status-distribution`;

  let fixture: ComponentFixture<AdminDashboardComponent>;
  let httpMock: HttpTestingController;
  let host: HTMLElement;

  const order = (id: number, overrides: Record<string, unknown> = {}) => ({
    id,
    orderNumber: `ORD-${id}`,
    status: 'new',
    createdAt: '2026-03-05T10:15:00',
    totalAmount: 1234.5,
    user: { id: 7, firstName: 'Ana', lastName: 'Kovac', email: 'ana@acme.test' },
    ...overrides
  });

  function text(selector: string): string[] {
    return Array.from(host.querySelectorAll(selector)).map(el => (el.textContent ?? '').replace(/\s+/g, ' ').trim());
  }

  function answer(orders: object[] | 'error', distribution: object | 'error' = { distribution: [], total: 0 }): void {
    const ordersRequest = httpMock.expectOne(request => request.url === ORDERS_URL);
    if (orders === 'error') {
      ordersRequest.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      ordersRequest.flush({ member: orders, totalItems: orders.length });
    }
    const distributionRequest = httpMock.expectOne(DISTRIBUTION_URL);
    if (distribution === 'error') {
      distributionRequest.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      distributionRequest.flush(distribution);
    }
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']) }
      ]
    }).overrideComponent(AdminDashboardComponent, {
      remove: { imports: [PerformanceOverviewComponent] },
      add: { imports: [PerformanceOverviewStubComponent] }
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminDashboardComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  it('formats each recent order in the currency of the order', () => {
    answer([order(1), order(2, { currency: 'USD' }), order(3, { currency: 'GBP' })]);

    expect(text('.dashboard__list-item-amount')).toEqual(['1.234,50 €', '1.234,50 $', '1.234,50 £']);
  });

  it('separates status and date with a plain character', () => {
    answer([order(1)]);

    expect(text('.dashboard__list-item-separator')).toEqual(['|']);
  });

  it('shows the empty state when there are no orders', () => {
    answer([]);

    expect(text('.dashboard__empty')).toContain('No orders yet');
    expect(host.querySelector('ui-load-error')).toBeNull();
  });

  it('shows load errors instead of the empty states when the requests fail', () => {
    answer('error', 'error');

    expect(text('ui-load-error .load-error__message')).toEqual([
      'The recent orders could not be loaded.',
      'The order status distribution could not be loaded.'
    ]);
    expect(host.textContent).not.toContain('No orders yet');
    expect(host.textContent).not.toContain('No data available');
  });

  it('loads both widgets again from Retry', () => {
    answer('error', 'error');

    host.querySelector<HTMLButtonElement>('ui-load-error .load-error__retry')!.click();
    answer([order(1)], { distribution: [{ status: 'new', count: 1, label: 'New' }], total: 1 });

    expect(host.querySelector('ui-load-error')).toBeNull();
    expect(text('.dashboard__list-item-title')).toEqual(['ORD-1']);
  });
});
