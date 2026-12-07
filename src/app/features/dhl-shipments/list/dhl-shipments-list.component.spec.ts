import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { environment } from '@env/environment';
import { DhlShipment } from '@core/models/dhl-shipment.model';
import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { DhlShipmentsListComponent } from './dhl-shipments-list.component';

describe('DhlShipmentsListComponent', () => {
  const shipmentsUrl = `${environment.apiBaseUrl}/api/v1/dhl_shipments`;
  const SEARCH_DEBOUNCE_MS = 300;
  // The blob URL of an opened label is released this long after it was opened.
  const BLOB_URL_LIFETIME_MS = 60000;

  let fixture: ComponentFixture<DhlShipmentsListComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let toast: jasmine.SpyObj<ToastService>;
  let logger: jasmine.SpyObj<LoggerService>;

  function makeShipment(id: number, overrides: Partial<DhlShipment> = {}): DhlShipment {
    return {
      id,
      order: `/api/v1/orders/${id + 100}`,
      status: 'booked',
      awb: `85018133${id}`,
      reference: `EA-${id}`,
      errorMessage: null,
      orderNumber: `40000${id}`,
      orderStatus: 'in_process',
      customerName: 'Acme',
      productCode: 'U',
      productName: 'Express Worldwide',
      plannedShippingAt: '2026-03-06T13:00:00',
      isCustomsDeclarable: false,
      packages: [
        { weight: 2, length: 30, width: 20, height: 10 },
        { weight: 2.5, length: 30, width: 20, height: 10 }
      ],
      totalWeight: '4.500',
      shipper: {} as DhlShipment['shipper'],
      receiver: {} as DhlShipment['receiver'],
      documentTypes: ['label'],
      labelFormat: 'a4',
      price: '45.20',
      currency: 'EUR',
      estimatedDeliveryAt: null,
      pickupConfirmationNumber: null,
      pickupReadyAt: null,
      pickupCloseTime: null,
      pickupCancelledAt: null,
      pickupError: null,
      warnings: [],
      cancelledAt: null,
      createdAt: '2026-03-05T10:15:00',
      updatedAt: '2026-03-05T10:15:00',
      ...overrides
    };
  }

  const defaultShipments = (): DhlShipment[] => [
    makeShipment(1),
    makeShipment(2, {
      status: 'failed', awb: null, reference: 'EA-2', errorMessage: 'Receiver postal code is invalid', documentTypes: []
    }),
    makeShipment(3, { status: 'cancelled', reference: null, cancelledAt: '2026-03-05T12:00:00' })
  ];

  function listRequests(): TestRequest[] {
    return httpMock.match(req => req.method === 'GET' && req.url === shipmentsUrl);
  }

  function expectListRequest(): TestRequest {
    const requests = listRequests();
    expect(requests.length).withContext('shipment list requests').toBe(1);
    return requests[0];
  }

  function respond(request: TestRequest, member: DhlShipment[] = defaultShipments(), totalItems = member.length): void {
    request.flush({ member, totalItems });
    fixture.detectChanges();
  }

  // Creates the component and answers the first list request.
  function load(member: DhlShipment[] = defaultShipments(), totalItems = member.length): TestRequest {
    fixture = TestBed.createComponent(DhlShipmentsListComponent);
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

  function rowElements(): HTMLTableRowElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLTableRowElement>('tbody tr'));
  }

  function rows(): string[][] {
    return rowElements().map(tr => Array.from(tr.querySelectorAll('td')).map(td => clean(td.textContent)));
  }

  function rowButton(row: number, label: string): HTMLButtonElement | undefined {
    return Array.from(rowElements()[row].querySelectorAll<HTMLButtonElement>('button'))
      .find(b => clean(b.textContent) === label);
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

  function clickHeader(label: string): void {
    const th = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('th'))
      .find(el => clean(el.textContent) === label);
    if (!th) {
      throw new Error(`Column header "${label}" not found`);
    }
    th.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['error', 'warn', 'info', 'debug']);

    TestBed.configureTestingModule({
      imports: [DhlShipmentsListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ToastService, useValue: toast },
        { provide: LoggerService, useValue: logger }
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('loading', () => {
    it('shows a loading message until the shipments arrive', () => {
      fixture = TestBed.createComponent(DhlShipmentsListComponent);
      fixture.detectChanges();

      expect(text('.loading-state')).toBe('Loading DHL shipments...');

      respond(expectListRequest());

      expect(fixture.nativeElement.querySelector('.loading-state')).toBeNull();
      expect(rows().length).toBe(3);
    });

    it('asks for the first page of 30, newest first, without a status filter', () => {
      const request = load();

      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('itemsPerPage')).toBe('30');
      expect(request.request.params.get('order[createdAt]')).toBe('desc');
      expect(request.request.params.has('status')).toBeFalse();
      expect(request.request.params.has('order.orderNumber')).toBeFalse();
    });

    it('shows the number of shipments in the header and the footer', () => {
      load(defaultShipments(), 75);

      expect(text('.list-header__count')).toBe('75');
      const footer = fixture.debugElement.query(By.css('ui-table-footer')).componentInstance;
      expect(footer.showingFrom).toBe(1);
      expect(footer.showingTo).toBe(30);
      expect(footer.totalItems).toBe(75);
    });

    it('lists the columns of the overview', () => {
      load();

      expect(headers()).toEqual(['Requested', 'Order', 'Waybill', 'Status', 'Shipping', 'Packages', 'Courier pickup', '']);
    });
  });

  describe('rows', () => {
    it('shows request time, order, waybill, status, shipping time, packages and pickup', () => {
      load([makeShipment(1)]);

      const [requested, , waybill, , shipping, packages, pickup] = rows()[0];
      const row = rowElements()[0];
      expect(requested).toBe('05 Mar 2026, 10:15');
      expect(clean(row.querySelector('td:nth-child(2) .cell__primary')?.textContent)).toBe('400001');
      expect(clean(row.querySelector('td:nth-child(2) .cell__secondary')?.textContent)).toBe('Acme, In process');
      expect(waybill).toBe('850181331');
      expect(clean(row.querySelector('td:nth-child(4) ui-badge')?.textContent)).toBe('Booked');
      expect(clean(row.querySelector('td:nth-child(4) .cell__secondary')?.textContent)).toBe('Ref. EA-1');
      expect(shipping).toBe('06 Mar 2026, 13:00');
      expect(packages).toBe('2 (4.500 kg)');
      expect(pickup).toBe('-');
    });

    it('links the order number to the order page', () => {
      load([makeShipment(1)]);

      const link = rowElements()[0].querySelector<HTMLAnchorElement>('td:nth-child(2) a');
      expect(link?.getAttribute('href')).toBe('/admin/shop-orders/101/edit');
    });

    it('shows the order number without a link when the order reference cannot be read', () => {
      load([makeShipment(1, { order: '' })]);

      const cell = rowElements()[0].querySelector('td:nth-child(2)')!;
      expect(cell.querySelector('a')).toBeNull();
      expect(clean(cell.textContent)).toContain('400001');
    });

    it('shows a dash for a shipment without an order number', () => {
      load([makeShipment(1, { orderNumber: null, customerName: null, orderStatus: null })]);

      expect(rows()[0][1]).toBe('-');
    });

    it('links the waybill to the DHL tracking page in a new tab', () => {
      load([makeShipment(1, { awb: '85 01/3' })]);

      const link = rowElements()[0].querySelector<HTMLAnchorElement>('td:nth-child(3) a')!;
      expect(link.getAttribute('href'))
        .toBe('https://www.dhl.com/global-en/home/tracking/tracking-express.html?submit=1&tracking-id=85%2001%2F3');
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    it('shows a dash instead of a waybill for a request DHL refused', () => {
      load();

      expect(rows()[1][2]).toBe('-');
      expect(rowElements()[1].querySelector('td:nth-child(3) a')).toBeNull();
    });

    it('marks a refused request and shows the reason DHL gave', () => {
      load();

      const badge = rowElements()[1].querySelector('ui-badge')!;
      expect(clean(badge.textContent)).toBe('Request failed');
      expect(badge.querySelector('.ui-badge--danger')).not.toBeNull();
      expect(clean(rowElements()[1].querySelector('.cell__error')?.textContent)).toBe('Receiver postal code is invalid');
      expect(rows()[1][3]).not.toContain('Ref.');
    });

    it('marks booked and cancelled shipments', () => {
      load();

      const badges = rowElements().map(tr => tr.querySelector('ui-badge')!);
      expect(clean(badges[0].textContent)).toBe('Booked');
      expect(badges[0].querySelector('.ui-badge--success')).not.toBeNull();
      expect(clean(badges[2].textContent)).toBe('Cancelled');
      expect(badges[2].querySelector('.ui-badge--secondary')).not.toBeNull();
      expect(rows()[2][3]).toBe('Cancelled');
    });

    it('describes the state of the courier pickup', () => {
      load([
        makeShipment(1, { pickupConfirmationNumber: 'PRG-77' }),
        makeShipment(2, { pickupConfirmationNumber: 'PRG-78', pickupCancelledAt: '2026-03-05T11:00:00' }),
        makeShipment(3, { pickupError: 'Pickup window is too short' }),
        makeShipment(4)
      ]);

      expect(rows().map(row => row[6])).toEqual(['Booked, PRG-77', 'Cancelled', 'Not booked', '-']);
      expect(rowElements()[2].querySelector('td:nth-child(7) span')?.getAttribute('title')).toBe('Pickup window is too short');
    });

    it('shows a date that cannot be parsed as it was sent, and a dash for a missing one', () => {
      load([makeShipment(1, { createdAt: 'yesterday', plannedShippingAt: '' })]);

      expect(rows()[0][0]).toBe('yesterday');
      expect(rows()[0][4]).toBe('-');
    });

    it('counts no packages when the shipment has none', () => {
      load([makeShipment(1, { packages: undefined as unknown as DhlShipment['packages'], totalWeight: '0' })]);

      expect(rows()[0][5]).toBe('0 (0 kg)');
    });
  });

  describe('empty and failed lists', () => {
    it('explains how a shipment is requested while there are none', () => {
      load([]);

      expect(text('.empty-state')).toBe('No DHL shipments yet. Open an order that is in process and use "Request DHL".');
    });

    it('says that nothing matches when a tab filter is active', () => {
      load();
      clickTab('Failed');
      respond(expectListRequest(), []);

      expect(text('.empty-state')).toBe('No shipments match.');
    });

    it('says that nothing matches when a search is active', fakeAsync(() => {
      load();
      typeSearch('999');
      tick(SEARCH_DEBOUNCE_MS);
      respond(expectListRequest(), []);

      expect(text('.empty-state')).toBe('No shipments match.');
    }));

    it('shows an error with Retry instead of the empty state when the list cannot be loaded', () => {
      fixture = TestBed.createComponent(DhlShipmentsListComponent);
      fixture.detectChanges();
      expectListRequest().flush('Server error', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.empty-state')).toBeNull();
      expect(text('.load-error__message')).toBe('The DHL shipments could not be loaded.');
      expect(logger.error).toHaveBeenCalled();
    });

    it('loads the list again on Retry', () => {
      fixture = TestBed.createComponent(DhlShipmentsListComponent);
      fixture.detectChanges();
      expectListRequest().flush('Server error', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      (fixture.nativeElement.querySelector('.load-error__retry') as HTMLButtonElement).click();
      fixture.detectChanges();
      respond(expectListRequest());

      expect(fixture.nativeElement.querySelector('.load-error__message')).toBeNull();
      expect(rows().length).toBe(3);
    });
  });

  describe('filters', () => {
    it('offers a tab for every shipment state', () => {
      load();

      const tabs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[role="tab"]')).map(t => clean(t.textContent));
      expect(tabs).toEqual(['All', 'Booked', 'Failed', 'Cancelled']);
    });

    it('filters by the state of the selected tab and returns to the first page', () => {
      load(defaultShipments(), 90);
      goToPage(3);
      respond(expectListRequest(), defaultShipments(), 90);

      clickTab('Cancelled');

      const request = expectListRequest();
      expect(request.request.params.get('status')).toBe('cancelled');
      expect(request.request.params.get('page')).toBe('1');
      respond(request, []);
    });

    it('drops the state filter again on the All tab', () => {
      load();
      clickTab('Booked');
      respond(expectListRequest());

      clickTab('All');

      const request = expectListRequest();
      expect(request.request.params.has('status')).toBeFalse();
      respond(request);
    });

    it('searches by order number once typing has paused', fakeAsync(() => {
      load();

      typeSearch(' 4000');
      tick(SEARCH_DEBOUNCE_MS - 1);
      expect(listRequests().length).toBe(0);

      tick(1);
      const request = expectListRequest();
      expect(request.request.params.get('order.orderNumber')).toBe('4000');
      expect(request.request.params.get('page')).toBe('1');
      respond(request);
    }));

    it('keeps only the answer of the latest request', () => {
      load();
      clickTab('Failed');
      const stale = expectListRequest();

      clickTab('Cancelled');
      const latest = expectListRequest();

      expect(stale.cancelled).toBeTrue();
      respond(latest, [makeShipment(9, { status: 'cancelled' })]);
      expect(rows().length).toBe(1);
    });
  });

  describe('sorting and paging', () => {
    it('sorts by the request time in the direction of the header', () => {
      load();

      clickHeader('Requested');
      // Newest first is the start; the next click clears the direction, which keeps the default.
      const cleared = expectListRequest();
      expect(cleared.request.params.get('order[createdAt]')).toBe('desc');
      respond(cleared);

      clickHeader('Requested');
      const ascending = expectListRequest();
      expect(ascending.request.params.get('order[createdAt]')).toBe('asc');
      respond(ascending);
    });

    it('requests the selected page', () => {
      load(defaultShipments(), 75);

      goToPage(2);

      const request = expectListRequest();
      expect(request.request.params.get('page')).toBe('2');
      respond(request, defaultShipments(), 75);

      const footer = fixture.debugElement.query(By.css('ui-table-footer')).componentInstance;
      expect(footer.showingFrom).toBe(31);
      expect(footer.showingTo).toBe(60);
    });

    it('shows 0 to 0 of 0 for an empty list', () => {
      load([]);

      const footer = fixture.debugElement.query(By.css('ui-table-footer')).componentInstance;
      expect(footer.showingFrom).toBe(0);
      expect(footer.showingTo).toBe(0);
    });
  });

  describe('row actions', () => {
    it('opens the order of a shipment', () => {
      load();

      rowButton(0, 'Open order')!.click();

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/shop-orders', 101, 'edit']);
    });

    it('does not navigate when the order reference cannot be read', () => {
      load([makeShipment(1, { order: '/api/v1/orders/abc' })]);

      rowButton(0, 'Open order')!.click();

      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('offers Print label only for a booked shipment that has a label', () => {
      load([
        makeShipment(1),
        makeShipment(2, { status: 'failed', documentTypes: [] }),
        makeShipment(3, { status: 'cancelled' }),
        makeShipment(4, { documentTypes: ['invoice'] })
      ]);

      expect([0, 1, 2, 3].map(row => !!rowButton(row, 'Print label'))).toEqual([true, false, false, false]);
    });

    it('opens the label in a new tab and releases the blob URL afterwards', fakeAsync(() => {
      const open = spyOn(window, 'open');
      spyOn(window.URL, 'createObjectURL').and.returnValue('blob:label');
      const revoke = spyOn(window.URL, 'revokeObjectURL');
      load();

      rowButton(0, 'Print label')!.click();
      const request = httpMock.expectOne(`${shipmentsUrl}/1/documents/label`);
      expect(request.request.responseType).toBe('blob');
      request.flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));

      expect(open).toHaveBeenCalledOnceWith('blob:label', '_blank');
      expect(revoke).not.toHaveBeenCalled();
      tick(BLOB_URL_LIFETIME_MS);
      expect(revoke).toHaveBeenCalledOnceWith('blob:label');
    }));

    it('reports a label that cannot be downloaded', () => {
      const open = spyOn(window, 'open');
      load();

      rowButton(0, 'Print label')!.click();
      httpMock.expectOne(`${shipmentsUrl}/1/documents/label`)
        .flush(new Blob(), { status: 404, statusText: 'Not Found' });

      expect(open).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledOnceWith('Could not download the label.');
      expect(logger.error).toHaveBeenCalled();
    });
  });
});
