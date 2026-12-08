import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { environment } from '@env/environment';
import { Order } from '@core/models/order.model';
import { LoggerService } from '@core/services/logger.service';
import { AlertService } from '@services/alert.service';
import { ShopOrdersListComponent } from './shop-orders-list.component';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';

describe('ShopOrdersListComponent', () => {
  const ordersUrl = `${environment.apiBaseUrl}${environment.apiPath}/orders`;
  const exportUrl = `${environment.apiBaseUrl}/api/orders/export/excel`;
  const COLUMN_STORAGE_KEY = 'table-columns-shop-orders';
  const SEARCH_DEBOUNCE_MS = 300;

  let fixture: ComponentFixture<ShopOrdersListComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let alert: jasmine.SpyObj<AlertService>;
  let toastError: jasmine.Spy;

  function makeOrder(id: number, overrides: Record<string, unknown> = {}): Order {
    return {
      '@id': `/api/v1/orders/${id}`,
      '@type': 'Order',
      id,
      orderNumber: `ORD-${id}`,
      status: 'new',
      totalAmount: 1234.5,
      billingAddress: 'Main St 1, Vienna',
      shippingAddress: 'Main St 1, Vienna',
      createdAt: '2026-03-05T10:15:00',
      updatedAt: '2026-03-05T10:15:00',
      lastSavedAt: '2026-03-05T10:15:00',
      isDraft: false,
      itemsCount: 2,
      totalQuantity: 5,
      user: { id: 7, email: 'ana@acme.test', roles: ['ROLE_CLIENT'], firstName: 'Ana', lastName: 'Kovac' },
      ...overrides
    } as Order;
  }

  const defaultOrders = (): Order[] => [
    makeOrder(1),
    makeOrder(2, { status: 'delivered', totalAmount: 80, user: { id: 8, email: 'ben@acme.test', roles: [], firstName: 'Ben', lastName: 'Novak' } }),
    makeOrder(3, { status: 'waiting_for_payment' })
  ];

  function listRequests(): TestRequest[] {
    return httpMock.match(req => req.method === 'GET' && req.url === ordersUrl);
  }

  function expectListRequest(): TestRequest {
    const requests = listRequests();
    expect(requests.length).withContext('order list requests').toBe(1);
    return requests[0];
  }

  function respond(request: TestRequest, member: Order[] = defaultOrders(), totalItems = member.length): void {
    request.flush({ member, totalItems });
    fixture.detectChanges();
  }

  // Creates the component and answers the first list request.
  function load(member: Order[] = defaultOrders(), totalItems = member.length): TestRequest {
    fixture = TestBed.createComponent(ShopOrdersListComponent);
    fixture.detectChanges();
    const request = expectListRequest();
    respond(request, member, totalItems);
    return request;
  }

  function clean(value: string | null | undefined): string {
    return (value ?? '').replace(/\s+/g, ' ').trim();
  }

  function text(selector?: string): string {
    const root: HTMLElement = fixture.nativeElement;
    return clean((selector ? root.querySelector(selector) : root)?.textContent);
  }

  function headers(): string[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('th')).map(th => clean(th.textContent));
  }

  function rows(): string[][] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'))
      .map(tr => Array.from(tr.querySelectorAll('td')).map(td => clean(td.textContent)));
  }

  function customerNames(): string[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr .customer-name'))
      .map(el => clean(el.textContent));
  }

  function clickHeader(label: string): void {
    const th = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('th'))
      .find(el => clean(el.textContent) === label);
    if (!th) {
      throw new Error(`Column header "${label}" not found`);
    }
    th.click();
    fixture.detectChanges();
  }

  function clickTab(label: string): void {
    const tab = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tab"]'))
      .find(el => clean(el.textContent) === label);
    if (!tab) {
      throw new Error(`Tab "${label}" not found`);
    }
    tab.click();
    fixture.detectChanges();
  }

  function typeSearch(value: string): void {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('.search-input__field');
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function goToPage(page: number): void {
    fixture.debugElement.query(By.css('ui-table-footer')).triggerEventHandler('pageChange', page);
    fixture.detectChanges();
  }

  function exportButton(): HTMLButtonElement | undefined {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.list-header button.btn--icon'))
      .find(b => !b.closest('app-column-selector'));
  }

  function clickExport(): void {
    const button = exportButton();
    if (!button) {
      throw new Error('Export button not found');
    }
    button.click();
    fixture.detectChanges();
  }

  function expectExportRequest(): TestRequest {
    return httpMock.expectOne(req => req.method === 'GET' && req.url === exportUrl);
  }

  // Opens the row menu of the given row and returns the labels of its actions.
  function openRowMenu(rowIndex: number): HTMLButtonElement[] {
    const row = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')[rowIndex];
    (row.querySelector('.actions-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    return Array.from(row.querySelectorAll<HTMLButtonElement>('.dropdown-menu__item'));
  }

  function clickRowAction(rowIndex: number, label: string): void {
    const action = openRowMenu(rowIndex).find(b => clean(b.textContent) === label);
    if (!action) {
      throw new Error(`Row action "${label}" not found`);
    }
    action.click();
    fixture.detectChanges();
  }

  function openColumnSelector(): HTMLInputElement[] {
    (fixture.nativeElement.querySelector('.column-selector__trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('.column-selector__checkbox'));
  }

  function columnCheckbox(label: string): HTMLInputElement {
    const item = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.column-selector__item'))
      .find(el => clean(el.querySelector('.column-selector__label')?.textContent) === label);
    if (!item) {
      throw new Error(`Column "${label}" not found in the column selector`);
    }
    return item.querySelector('input') as HTMLInputElement;
  }

  beforeEach(() => {
    localStorage.removeItem(COLUMN_STORAGE_KEY);
    alert = jasmine.createSpyObj<AlertService>('AlertService', ['prompt', 'error']);
    alert.error.and.resolveTo(true);

    TestBed.configureTestingModule({
      imports: [ShopOrdersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AlertService, useValue: alert },
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['error', 'warn', 'info', 'debug']) }
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    toastError = spyOn(TestBed.inject(ToastService), 'error').and.returnValue('toast-id');
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.removeItem(COLUMN_STORAGE_KEY);
  });

  describe('loading', () => {
    it('requests the first page of non-draft orders, newest first', () => {
      const request = load();
      const params = request.request.params;

      expect(params.keys().sort()).toEqual(['isDraft', 'itemsPerPage', 'order[createdAt]', 'page']);
      expect(params.get('page')).toBe('1');
      expect(params.get('itemsPerPage')).toBe('30');
      expect(params.get('isDraft')).toBe('false');
      expect(params.get('order[createdAt]')).toBe('desc');
    });

    it('shows a loading message until the orders arrive', () => {
      fixture = TestBed.createComponent(ShopOrdersListComponent);
      fixture.detectChanges();

      expect(text('.loading-state')).toBe('Loading shop orders...');
      expect(fixture.nativeElement.querySelector('table')).toBeNull();

      respond(expectListRequest());

      expect(fixture.nativeElement.querySelector('.loading-state')).toBeNull();
      expect(rows().length).toBe(3);
    });

    it('renders one row per order with reference, customer, quantity and status', () => {
      load();

      expect(headers()).toEqual([
        'Order ID', 'Date Created', 'Internal reference number', 'Customer', 'Parts ordered', 'Amount', 'Status', ''
      ]);
      const [first, second, third] = rows();
      expect(first.slice(0, 3)).toEqual(['1', '05-03-2026', 'ORD-1']);
      expect(first[4]).toBe('5');
      expect(first[6]).toBe('New');
      expect(customerNames()).toEqual(['Ana Kovac', 'Ben Novak', 'Ana Kovac']);
      expect(second[6]).toBe('Delivered');
      expect(third[6]).toBe('Waiting for payment');
    });

    it('labels paid orders as paid', () => {
      load([makeOrder(1, { status: 'paid' })]);

      expect(rows()[0][6]).toBe('Paid');
    });

    it('falls back to the line count and to "Unknown" when quantity or customer are missing', () => {
      load([makeOrder(1, { totalQuantity: undefined, itemsCount: 4, user: null })]);

      expect(customerNames()).toEqual(['Unknown']);
      expect(rows()[0][4]).toBe('4');
    });

    it('formats the amount of a EUR order', () => {
      load([makeOrder(1, { totalAmount: 1234.5 })]);

      expect(rows()[0][5]).toBe('1.234,50 €');
    });

    it('formats the amount of a USD order in US dollars', () => {
      load([makeOrder(1, { totalAmount: 1234.5, currency: 'USD' })]);

      expect(rows()[0][5]).not.toContain('€');
      expect(rows()[0][5]).toMatch(/\$|USD/);
    });

    it('formats the amount of a GBP order in pounds sterling', () => {
      load([makeOrder(1, { totalAmount: 1234.5, currency: 'GBP' })]);

      expect(rows()[0][5]).not.toContain('€');
      expect(rows()[0][5]).toMatch(/£|GBP/);
    });

    it('shows the total count and the range of rows on the page', () => {
      load(defaultOrders(), 65);

      expect(text('.list-header__count')).toBe('65');
      expect(text('.table-footer__info')).toBe('Showing 1 to 30 from 65 results');
    });

    it('shows the empty state when there are no orders', () => {
      load([], 0);

      expect(text('.empty-state')).toBe('No shop orders found');
      expect(fixture.nativeElement.querySelector('table')).toBeNull();
      expect(text('.list-header__count')).toBe('0');
    });

    it('stops loading and shows a load error instead of "no orders" when the request fails', () => {
      fixture = TestBed.createComponent(ShopOrdersListComponent);
      fixture.detectChanges();

      expectListRequest().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.loading-state')).toBeNull();
      expect(text('ui-load-error .load-error__message')).toBe('The orders could not be loaded.');
      expect(fixture.nativeElement.querySelector('.empty-state')).toBeNull();
      expect(text('.list-header__count')).toBe('0');
    });

    it('loads the orders again from the Retry button of the load error', () => {
      fixture = TestBed.createComponent(ShopOrdersListComponent);
      fixture.detectChanges();
      expectListRequest().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('ui-load-error .load-error__retry')!.click();
      respond(expectListRequest());

      expect(fixture.nativeElement.querySelector('ui-load-error')).toBeNull();
      expect(rows().length).toBe(3);
    });

    it('can load again after a failed request', () => {
      fixture = TestBed.createComponent(ShopOrdersListComponent);
      fixture.detectChanges();
      expectListRequest().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      clickTab('Delivered');
      respond(expectListRequest(), [makeOrder(2, { status: 'delivered' })]);

      expect(rows().length).toBe(1);
    });
  });

  describe('abas state', () => {
    function abasLabels(): string[] {
      return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'))
        .map(tr => clean(tr.querySelector('.abas-badge')?.textContent));
    }

    const abasOrders = (): Order[] => [
      makeOrder(1, { erpStatus: 'failed' }),
      makeOrder(2, { erpStatus: 'rejected' }),
      makeOrder(3, { erpStatus: 'pending' }),
      makeOrder(4, { erpStatus: 'sending' }),
      makeOrder(5, { erpStatus: 'sent' }),
      makeOrder(6)
    ];

    it('marks orders whose send failed or that abas rejected, next to the order status', () => {
      load(abasOrders());

      expect(abasLabels()).toEqual(['abas: not sent', 'abas: rejected', '', '', '', '']);
      const firstStatus = (fixture.nativeElement as HTMLElement).querySelector('tbody tr .status-cell');
      expect(Array.from(firstStatus?.querySelectorAll('ui-badge') ?? []).map(b => clean(b.textContent)))
        .toEqual(['New', 'abas: not sent']);
    });

    it('marks waiting and stuck orders only on the Not in abas tab, where they waited too long', () => {
      load();
      clickTab('Not in abas');
      respond(expectListRequest(), abasOrders());

      expect(abasLabels()).toEqual(['abas: not sent', 'abas: rejected', 'abas: waiting', 'abas: stuck sending', '', '']);
    });
  });

  describe('pagination', () => {
    it('requests the selected page and updates the displayed range', () => {
      load(defaultOrders(), 65);

      goToPage(2);
      const request = expectListRequest();
      expect(request.request.params.get('page')).toBe('2');
      expect(request.request.params.get('itemsPerPage')).toBe('30');
      respond(request, [makeOrder(31)], 65);

      expect(text('.table-footer__info')).toBe('Showing 31 to 60 from 65 results');

      goToPage(3);
      respond(expectListRequest(), [makeOrder(61)], 65);

      expect(text('.table-footer__info')).toBe('Showing 61 to 65 from 65 results');
    });

    it('offers pagination only when there is more than one page', () => {
      load(defaultOrders(), 30);
      expect(fixture.nativeElement.querySelector('ui-pagination')).toBeNull();

      clickTab('Delivered');
      respond(expectListRequest(), defaultOrders(), 31);
      expect(fixture.nativeElement.querySelector('ui-pagination')).not.toBeNull();
    });

    it('keeps tab, search and sort when changing the page', fakeAsync(() => {
      load(defaultOrders(), 65);
      clickTab('Delivered');
      respond(expectListRequest(), defaultOrders(), 65);
      clickHeader('Order ID');
      respond(expectListRequest(), defaultOrders(), 65);
      typeSearch('ORD');
      tick(SEARCH_DEBOUNCE_MS);
      respond(expectListRequest(), defaultOrders(), 65);

      goToPage(2);
      const params = expectListRequest().request.params;

      expect(params.get('page')).toBe('2');
      expect(params.get('status')).toBe('delivered');
      expect(params.get('order[id]')).toBe('asc');
      expect(params.get('orderNumber')).toBe('ORD');
    }));
  });

  describe('sorting', () => {
    it('sorts by order id ascending, then descending, then back to newest first', () => {
      load(defaultOrders(), 65);
      goToPage(2);
      respond(expectListRequest(), defaultOrders(), 65);

      clickHeader('Order ID');
      let request = expectListRequest();
      expect(request.request.params.get('order[id]')).toBe('asc');
      expect(request.request.params.has('order[createdAt]')).toBeFalse();
      expect(request.request.params.get('page')).toBe('1');
      respond(request, defaultOrders(), 65);

      clickHeader('Order ID');
      request = expectListRequest();
      expect(request.request.params.get('order[id]')).toBe('desc');
      respond(request, defaultOrders(), 65);

      clickHeader('Order ID');
      request = expectListRequest();
      expect(request.request.params.has('order[id]')).toBeFalse();
      expect(request.request.params.get('order[createdAt]')).toBe('desc');
    });

    it('sorts by status', () => {
      load();

      clickHeader('Status');

      expect(expectListRequest().request.params.get('order[status]')).toBe('asc');
    });

    it('does not reload when a column that cannot be sorted is clicked', () => {
      load();

      clickHeader('Customer');
      clickHeader('Amount');
      clickHeader('Parts ordered');

      expect(listRequests().length).toBe(0);
    });

    it('sorts by creation date using the API field name', () => {
      load();

      clickHeader('Date Created');
      const params = expectListRequest().request.params;

      expect(params.get('order[createdAt]')).toBe('asc');
      expect(params.has('order[dateCreated]')).toBeFalse();
    });

    it('sorts by internal reference using the API field name', () => {
      load();

      clickHeader('Internal reference number');
      const params = expectListRequest().request.params;

      expect(params.get('order[orderNumber]')).toBe('asc');
      expect(params.has('order[internalRef]')).toBeFalse();
    });
  });

  describe('status tabs', () => {
    it('offers the Latest, Delivered, Cancelled, Drafts and Not in abas tabs with Latest active', () => {
      load();

      const tabs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[role="tab"]'));
      expect(tabs.map(t => clean(t.textContent))).toEqual(['Latest', 'Delivered', 'Cancelled', 'Drafts', 'Not in abas']);
      expect(tabs.map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false', 'false']);
    });

    it('asks for the placed orders that need a person before they reach abas on the Not in abas tab', () => {
      load();

      clickTab('Not in abas');
      const params = expectListRequest().request.params;

      expect(params.get('erpAttention')).toBe('true');
      expect(params.get('isDraft')).toBe('false');
      expect(params.has('status')).toBeFalse();
    });

    it('filters by delivered status on the Delivered tab', () => {
      load();

      clickTab('Delivered');
      const params = expectListRequest().request.params;

      expect(params.get('status')).toBe('delivered');
      expect(params.get('isDraft')).toBe('false');
    });

    it('filters by canceled status on the Cancelled tab', () => {
      load();

      clickTab('Cancelled');
      const params = expectListRequest().request.params;

      expect(params.get('status')).toBe('canceled');
      expect(params.get('isDraft')).toBe('false');
    });

    it('requests drafts without a status filter on the Drafts tab', () => {
      load();

      clickTab('Drafts');
      const params = expectListRequest().request.params;

      expect(params.get('isDraft')).toBe('true');
      expect(params.has('status')).toBeFalse();
    });

    it('drops the status filter when returning to Latest', () => {
      load();
      clickTab('Delivered');
      respond(expectListRequest());

      clickTab('Latest');
      const params = expectListRequest().request.params;

      expect(params.has('status')).toBeFalse();
      expect(params.get('isDraft')).toBe('false');
    });

    it('returns to the first page when the tab changes', () => {
      load(defaultOrders(), 65);
      goToPage(2);
      respond(expectListRequest(), defaultOrders(), 65);

      clickTab('Delivered');

      expect(expectListRequest().request.params.get('page')).toBe('1');
    });

    it('cancels the request of the previous tab so a late answer cannot replace the new one', () => {
      load();

      clickTab('Delivered');
      const delivered = expectListRequest();
      clickTab('Drafts');
      const drafts = expectListRequest();

      expect(delivered.cancelled).toBeTrue();
      respond(drafts, [makeOrder(9, { status: 'draft', isDraft: true })]);
      expect(rows().length).toBe(1);
      expect(rows()[0][2]).toBe('ORD-9');
    });
  });

  describe('search', () => {
    it('searches by order number after the debounce and returns to the first page', fakeAsync(() => {
      load(defaultOrders(), 65);
      goToPage(2);
      respond(expectListRequest(), defaultOrders(), 65);

      typeSearch('ORD-4');
      tick(SEARCH_DEBOUNCE_MS - 1);
      expect(listRequests().length).toBe(0);

      tick(1);
      const params = expectListRequest().request.params;
      expect(params.get('orderNumber')).toBe('ORD-4');
      expect(params.get('page')).toBe('1');
      expect(params.get('isDraft')).toBe('false');
    }));

    it('sends one request for a burst of keystrokes', fakeAsync(() => {
      load();

      typeSearch('O');
      tick(100);
      typeSearch('OR');
      tick(100);
      typeSearch('ORD');
      tick(SEARCH_DEBOUNCE_MS);

      expect(expectListRequest().request.params.get('orderNumber')).toBe('ORD');
    }));

    it('trims the search term', fakeAsync(() => {
      load();

      typeSearch('  ORD-4  ');
      tick(SEARCH_DEBOUNCE_MS);

      expect(expectListRequest().request.params.get('orderNumber')).toBe('ORD-4');
    }));

    it('removes the filter when the search is cleared', fakeAsync(() => {
      load();
      typeSearch('ORD-4');
      tick(SEARCH_DEBOUNCE_MS);
      respond(expectListRequest(), [makeOrder(4)]);

      typeSearch('');
      tick(SEARCH_DEBOUNCE_MS);

      expect(expectListRequest().request.params.has('orderNumber')).toBeFalse();
    }));

    it('combines the search with the active tab', fakeAsync(() => {
      load();
      clickTab('Cancelled');
      respond(expectListRequest());

      typeSearch('ORD-4');
      tick(SEARCH_DEBOUNCE_MS);
      const params = expectListRequest().request.params;

      expect(params.get('orderNumber')).toBe('ORD-4');
      expect(params.get('status')).toBe('canceled');
    }));
  });

  describe('export', () => {
    let downloaded: { href: string; download: string } | undefined;
    let createUrl: jasmine.Spy;
    let revokeUrl: jasmine.Spy;

    beforeEach(() => {
      downloaded = undefined;
      createUrl = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:orders-export');
      revokeUrl = spyOn(window.URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        downloaded = { href: this.href, download: this.download };
      });
    });

    it('requests the Excel export of the Latest tab as a blob', () => {
      load();

      clickExport();
      const request = expectExportRequest();

      expect(request.request.responseType).toBe('blob');
      expect(request.request.headers.get('Accept')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      // Latest shows every non-draft order, which is what the endpoint exports without parameters.
      expect(request.request.params.keys()).toEqual([]);
      request.flush(new Blob(['xlsx']));
    });

    it('downloads the returned file named after the tab and the date', () => {
      jasmine.clock().install();
      try {
        jasmine.clock().mockDate(new Date('2026-03-05T12:00:00Z'));
        load();
        const blob = new Blob(['xlsx']);

        clickExport();
        expectExportRequest().flush(blob);

        expect(createUrl).toHaveBeenCalledOnceWith(blob);
        expect(downloaded).toEqual({ href: 'blob:orders-export', download: 'orders-latest-2026-03-05.xlsx' });
        expect(revokeUrl).toHaveBeenCalledOnceWith('blob:orders-export');
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('exports with the status filter of the active tab', () => {
      load();
      clickTab('Delivered');
      respond(expectListRequest());

      clickExport();
      const delivered = expectExportRequest();
      expect(delivered.request.params.getAll('status[]')).toEqual(['delivered']);
      expect(delivered.request.params.keys()).toEqual(['status[]']);
      delivered.flush(new Blob(['xlsx']));
      expect(downloaded?.download).toMatch(/^orders-delivered-\d{4}-\d{2}-\d{2}\.xlsx$/);

      clickTab('Cancelled');
      respond(expectListRequest());
      clickExport();
      const cancelled = expectExportRequest();
      expect(cancelled.request.params.getAll('status[]')).toEqual(['canceled']);
      cancelled.flush(new Blob(['xlsx']));
    });

    it('offers no export on the Drafts tab because the endpoint never exports drafts', () => {
      load();
      expect(exportButton()).toBeDefined();

      clickTab('Drafts');
      respond(expectListRequest(), []);

      expect(exportButton()).toBeUndefined();
      fixture.componentInstance.onExport();
      httpMock.expectNone(req => req.url === exportUrl);
    });

    it('offers no export on the Not in abas tab because the endpoint cannot filter by abas state', () => {
      load();

      clickTab('Not in abas');
      respond(expectListRequest(), []);

      expect(exportButton()).toBeUndefined();
      fixture.componentInstance.onExport();
      httpMock.expectNone(req => req.url === exportUrl);
    });

    it('names the export after what it contains', () => {
      load();

      expect(exportButton()!.title).toBe('Export the orders of this tab');
      expect(exportButton()!.getAttribute('aria-label')).toBe('Export the orders of this tab');
    });

    it('exports with the current search and leaves out the sort the endpoint ignores', fakeAsync(() => {
      load();
      clickHeader('Order ID');
      respond(expectListRequest());
      typeSearch('ORD-4');
      tick(SEARCH_DEBOUNCE_MS);
      respond(expectListRequest());

      clickExport();
      const request = expectExportRequest();

      expect(request.request.params.keys()).toEqual(['orderNumber']);
      expect(request.request.params.get('orderNumber')).toBe('ORD-4');
      request.flush(new Blob(['xlsx']));
    }));

    it('downloads nothing when the export fails', () => {
      load();

      clickExport();
      expectExportRequest().flush(new Blob([]), { status: 500, statusText: 'Server Error' });

      expect(createUrl).not.toHaveBeenCalled();
      expect(downloaded).toBeUndefined();
    });

    it('tells the user when the export fails', () => {
      load();

      clickExport();
      expectExportRequest().flush(new Blob([]), { status: 500, statusText: 'Server Error' });

      expect(toastError).toHaveBeenCalledOnceWith('Failed to export the orders');
    });
  });

  describe('row actions', () => {
    it('offers View and Cancel for an order that can still be canceled', () => {
      load();

      expect(openRowMenu(0).map(b => clean(b.textContent))).toEqual(['View', 'Cancel']);
    });

    ['delivered', 'canceled', 'reversal'].forEach(status => {
      it(`offers only View for a ${status} order`, () => {
        load([makeOrder(1, { status })]);

        expect(openRowMenu(0).map(b => clean(b.textContent))).toEqual(['View']);
      });
    });

    ['waiting_for_payment', 'paid', 'shipped'].forEach(status => {
      it(`still offers Cancel for an order in status ${status}`, () => {
        load([makeOrder(1, { status })]);

        expect(openRowMenu(0).map(b => clean(b.textContent))).toContain('Cancel');
      });
    });

    it('opens the order from the View action', () => {
      load();

      clickRowAction(1, 'View');

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/shop-orders', 2, 'edit']);
    });

    it('asks for a cancellation reason and sends it with the canceled status', async () => {
      alert.prompt.and.resolveTo('Customer request');
      load();

      clickRowAction(0, 'Cancel');
      await fixture.whenStable();

      expect(alert.prompt).toHaveBeenCalledTimes(1);
      expect(alert.prompt.calls.mostRecent().args[0]).toContain('ORD-1');
      const patch = httpMock.expectOne(req => req.method === 'PATCH' && req.url === `${ordersUrl}/1`);
      expect(patch.request.body).toEqual({ status: 'canceled', cancellationReason: 'Customer request' });
      expect(patch.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      patch.flush(makeOrder(1, { status: 'canceled' }));
      respond(expectListRequest(), [makeOrder(1, { status: 'canceled' })]);
    });

    it('reloads the list after the order was canceled', async () => {
      alert.prompt.and.resolveTo('Customer request');
      load();

      clickRowAction(0, 'Cancel');
      await fixture.whenStable();
      expect(listRequests().length).toBe(0);
      httpMock.expectOne(req => req.method === 'PATCH' && req.url === `${ordersUrl}/1`)
        .flush(makeOrder(1, { status: 'canceled' }));

      respond(expectListRequest(), [makeOrder(1, { status: 'canceled' })]);
      expect(rows()[0][6]).toBe('Canceled');
    });

    it('sends nothing when the cancellation prompt is dismissed', async () => {
      alert.prompt.and.resolveTo(null);
      load();

      clickRowAction(0, 'Cancel');
      await fixture.whenStable();

      expect(alert.prompt).toHaveBeenCalledTimes(1);
      httpMock.expectNone(req => req.method === 'PATCH');
      expect(listRequests().length).toBe(0);
    });

    it('keeps the list unchanged when the cancellation is rejected', async () => {
      alert.prompt.and.resolveTo('Customer request');
      load();

      clickRowAction(0, 'Cancel');
      await fixture.whenStable();
      httpMock.expectOne(req => req.method === 'PATCH' && req.url === `${ordersUrl}/1`)
        .flush({ detail: 'Order can no longer be canceled.' }, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();

      expect(listRequests().length).toBe(0);
      expect(rows()[0][6]).toBe('New');
    });

    it('tells the user when the cancellation is rejected', async () => {
      alert.prompt.and.resolveTo('Customer request');
      load();

      clickRowAction(0, 'Cancel');
      await fixture.whenStable();
      httpMock.expectOne(req => req.method === 'PATCH' && req.url === `${ordersUrl}/1`)
        .flush({ detail: 'Order can no longer be canceled.' }, { status: 400, statusText: 'Bad Request' });

      expect(toastError).toHaveBeenCalledOnceWith('Failed to cancel order "ORD-1": Order can no longer be canceled.');
    });
  });

  describe('column visibility', () => {
    it('shows every column by default and locks Order ID and Status', () => {
      load();

      const checkboxes = openColumnSelector();

      expect(checkboxes.every(c => c.checked)).toBeTrue();
      expect(columnCheckbox('Order ID').disabled).toBeTrue();
      expect(columnCheckbox('Status').disabled).toBeTrue();
      expect(columnCheckbox('Customer').disabled).toBeFalse();
    });

    it('hides a column that is switched off and remembers the choice', () => {
      load();
      openColumnSelector();

      columnCheckbox('Customer').dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(headers()).toEqual([
        'Order ID', 'Date Created', 'Internal reference number', 'Parts ordered', 'Amount', 'Status', ''
      ]);
      expect(customerNames()).toEqual([]);
      expect(JSON.parse(localStorage.getItem(COLUMN_STORAGE_KEY) as string)).toEqual({
        id: true, dateCreated: true, internalRef: true, customer: false, partsOrdered: true, amount: true, status: true
      });
    });

    it('shows a hidden column again when it is switched back on', () => {
      localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify({ amount: false }));
      load();
      expect(headers()).not.toContain('Amount');
      openColumnSelector();

      columnCheckbox('Amount').dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(headers()).toContain('Amount');
      expect(JSON.parse(localStorage.getItem(COLUMN_STORAGE_KEY) as string).amount).toBeTrue();
    });

    it('applies the stored column settings on load and always keeps the actions column', () => {
      localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify({ dateCreated: false, partsOrdered: false, amount: false }));
      load();

      expect(headers()).toEqual(['Order ID', 'Internal reference number', 'Customer', 'Status', '']);
      expect(fixture.nativeElement.querySelector('tbody tr .actions-trigger')).not.toBeNull();
    });

    it('ignores stored settings that cannot be parsed', () => {
      localStorage.setItem(COLUMN_STORAGE_KEY, '{not json');
      load();

      expect(headers().length).toBe(8);
    });
  });
});
