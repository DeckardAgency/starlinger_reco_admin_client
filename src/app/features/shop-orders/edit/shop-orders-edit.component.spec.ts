import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { environment } from '@env/environment';
import { Order } from '@core/models/order.model';
import { DhlBookingResponse, DhlOrderState, DhlParty, DhlPrefill, DhlShipment } from '@core/models/dhl-shipment.model';
import { ErpLogEntry, OrderErpSendResponse, OrderErpState } from '@core/models/order-erp.model';
import { DhlShipmentService } from '@core/services/http/dhl-shipment.service';
import { OrderErpService } from '@core/services/http/order-erp.service';
import { DeliveryTypeService } from '@core/services/http/delivery-type.service';
import { PaymentTypeService } from '@core/services/http/payment-type.service';
import { UserService } from '@core/services/http/user.service';
import { ClientService } from '@core/services/http/client.service';
import { AddressService } from '@core/services/http/address.service';
import { LoggerService } from '@core/services/logger.service';
import { AlertService } from '@services/alert.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { DhlShipmentModalComponent } from './dhl-shipment-modal/dhl-shipment-modal.component';
import { ShopOrdersEditComponent } from './shop-orders-edit.component';

describe('ShopOrdersEditComponent', () => {
  const ordersUrl = `${environment.apiBaseUrl}${environment.apiPath}/orders`;
  const orderUrl = `${ordersUrl}/42`;
  const exportUrl = `${environment.apiBaseUrl}/api/orders/export/excel`;

  // The client typeahead debounces its first lookup.
  const CLIENT_SEARCH_DEBOUNCE_MS = 300;
  // The order is reloaded this long after a successful save.
  const RELOAD_AFTER_SAVE_MS = 1200;
  // The order is reloaded this long after a DHL shipment was booked or cancelled.
  const RELOAD_AFTER_DHL_MS = 800;

  let fixture: ComponentFixture<ShopOrdersEditComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let toast: jasmine.SpyObj<ToastService>;
  let alert: jasmine.SpyObj<AlertService>;
  let userService: jasmine.SpyObj<UserService>;
  let clientService: jasmine.SpyObj<ClientService>;
  let addressService: jasmine.SpyObj<AddressService>;
  let dhlService: jasmine.SpyObj<DhlShipmentService>;
  let erpService: jasmine.SpyObj<OrderErpService>;

  // abas state of an order that was never handed over and cannot be sent from the page.
  function makeErpState(overrides: Partial<OrderErpState> = {}): OrderErpState {
    return {
      mode: 'log',
      status: null,
      attempts: 0,
      error: null,
      erpReference: null,
      abasReference: null,
      sentAt: null,
      resultAt: null,
      confirmedAt: null,
      deliveryCost: null,
      problems: [],
      payload: null,
      canSend: false,
      logs: [],
      ...overrides
    };
  }

  function makeOrder(overrides: Record<string, unknown> = {}): Order {
    return {
      '@id': '/api/v1/orders/42',
      '@type': 'Order',
      id: 42,
      orderNumber: 'ORD-42',
      status: 'new',
      totalAmount: 1234.5,
      subtotalBeforeDiscount: 1300,
      totalDiscount: 65.5,
      totalTax: 246.9,
      billingAddress: 'Main St 1, Vienna',
      shippingAddress: 'Main St 1, Vienna',
      createdAt: '2026-03-05T10:15:00',
      updatedAt: '2026-03-05T10:15:00',
      lastSavedAt: '2026-03-05T10:15:00',
      isDraft: false,
      items: [
        {
          '@id': '/api/v1/order_items/1', '@type': 'OrderItem', id: 1,
          product: { '@id': '/api/v1/products/1', '@type': 'Product', id: 1, name: 'Blade', partNo: 'P-100', weight: '1 kg', price: 100 },
          quantity: 2, unitPrice: 100, subtotal: 200, discountPercent: 5,
          createdAt: '2026-03-05T10:15:00', updatedAt: '2026-03-05T10:15:00'
        },
        {
          '@id': '/api/v1/order_items/2', '@type': 'OrderItem', id: 2,
          product: { '@id': '/api/v1/products/2', '@type': 'Product', id: 2, name: 'Filter', partNo: 'P-200', weight: '2 kg', price: 50 },
          quantity: 3, unitPrice: 50, subtotal: 150,
          createdAt: '2026-03-05T10:15:00', updatedAt: '2026-03-05T10:15:00'
        }
      ],
      user: {
        id: 7, email: 'ana@acme.test', roles: ['ROLE_CLIENT'], firstName: 'Ana', lastName: 'Kovac',
        client: { '@id': '/api/v1/clients/3', '@type': 'Client', id: 3, name: 'Acme', code: 'ACME', isActive: true, isArchived: false }
      },
      paymentType: { id: 2, name: 'Invoice' },
      deliveryType: { id: 1, name: 'DHL Express' },
      logs: [],
      ...overrides
    } as Order;
  }

  function makeAgentOrder(overrides: Record<string, unknown> = {}): Order {
    const base = makeOrder();
    return makeOrder({
      user: {
        ...base.user,
        id: 8, email: 'agent@agency.test', firstName: 'Ivo', lastName: 'Agent',
        client: { '@id': '/api/v1/clients/5', '@type': 'Client', id: 5, name: 'Agency', code: 'AGENCY', isActive: true, isArchived: false }
      },
      onBehalfOfClient: { id: 9, name: 'Beta GmbH', code: 'BETA' },
      checkoutReference: 'CHK-77',
      ...overrides
    });
  }

  function orderRequests(method: string, url = orderUrl): TestRequest[] {
    return httpMock.match(req => req.method === method && req.url === url);
  }

  function expectOrderRequest(method: string, url = orderUrl): TestRequest {
    const requests = orderRequests(method, url);
    expect(requests.length).withContext(`${method} ${url}`).toBe(1);
    return requests[0];
  }

  // Creates the component and answers the initial order request. Call inside fakeAsync.
  function load(order: Order = makeOrder()): void {
    fixture = TestBed.createComponent(ShopOrdersEditComponent);
    fixture.detectChanges();
    expectOrderRequest('GET').flush(order);
    tick(CLIENT_SEARCH_DEBOUNCE_MS);
    fixture.detectChanges();
  }

  function text(selector?: string): string {
    const root: HTMLElement = fixture.nativeElement;
    const el = selector ? root.querySelector(selector) : root;
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function button(label: string): HTMLButtonElement {
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    const match = buttons.find(b => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label);
    if (!match) {
      throw new Error(`Button "${label}" not found`);
    }
    return match as HTMLButtonElement;
  }

  function hasButton(label: string): boolean {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .some(b => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label);
  }

  function field(label: string): DebugElement | undefined {
    return fixture.debugElement.queryAll(By.css('ui-form-field')).find(de => de.componentInstance.label === label);
  }

  function requireField(label: string): DebugElement {
    const de = field(label);
    if (!de) {
      throw new Error(`Form field "${label}" not found`);
    }
    return de;
  }

  function fieldInput(label: string): HTMLInputElement {
    return requireField(label).query(By.css('input')).nativeElement as HTMLInputElement;
  }

  function selectOf(label: string): DebugElement {
    return requireField(label).query(By.css('ui-select'));
  }

  function choose(label: string, value: string | number): void {
    selectOf(label).triggerEventHandler('selectChange', value);
    fixture.detectChanges();
  }

  function type(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    el.value = value;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function summaryRows(): string[][] {
    const clean = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.order-summary__row'))
      .map(row => [clean(row.querySelector('.order-summary__label')), clean(row.querySelector('.order-summary__value'))]);
  }

  function save(): void {
    button('Save').click();
    fixture.detectChanges();
  }

  // Saves and returns the PATCH request without answering it.
  function saveAndExpectPatch(): TestRequest {
    save();
    return expectOrderRequest('PATCH');
  }

  // Answers a PATCH and the reload that follows it.
  function completeSave(patch: TestRequest, reloaded: Order = makeOrder()): void {
    patch.flush(reloaded);
    tick(RELOAD_AFTER_SAVE_MS);
    expectOrderRequest('GET').flush(reloaded);
    fixture.detectChanges();
  }

  beforeEach(() => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);
    alert = jasmine.createSpyObj<AlertService>('AlertService', ['error', 'confirm']);
    alert.error.and.resolveTo(true);
    alert.confirm.and.resolveTo(true);

    const deliveryTypeService = jasmine.createSpyObj<DeliveryTypeService>('DeliveryTypeService', ['getAllDeliveryTypes']);
    deliveryTypeService.getAllDeliveryTypes.and.returnValue(of({
      member: [
        { id: 1, name: 'DHL Express', isActive: true, carrierCode: 'dhl' },
        { id: 4, name: 'Pickup', isActive: true, carrierCode: '' }
      ]
    } as any));

    const paymentTypeService = jasmine.createSpyObj<PaymentTypeService>('PaymentTypeService', ['getAllPaymentTypes']);
    paymentTypeService.getAllPaymentTypes.and.returnValue(of({
      member: [{ id: 2, name: 'Invoice', isActive: true }, { id: 3, name: 'Prepayment', isActive: true }]
    } as any));

    userService = jasmine.createSpyObj<UserService>('UserService', ['getUsers']);
    userService.getUsers.and.returnValue(of({
      member: [
        { id: 7, firstName: 'Ana', lastName: 'Kovac', email: 'ana@acme.test', isActive: true },
        { id: 8, firstName: 'Ivo', lastName: 'Agent', email: 'agent@agency.test', isActive: true }
      ]
    } as any));

    clientService = jasmine.createSpyObj<ClientService>('ClientService', ['getClients']);
    clientService.getClients.and.returnValue(of({
      clients: [{ id: 3, name: 'Acme', code: 'ACME', isActive: true }]
    } as any));

    addressService = jasmine.createSpyObj<AddressService>('AddressService', ['getAddressesByClient']);
    addressService.getAddressesByClient.and.returnValue(of([
      { id: 11, street: 'Main St 1', city: 'Vienna', isBilling: true, isDelivery: true, isActive: true },
      { id: 12, street: 'Dock Rd 5', city: 'Linz', isBilling: false, isDelivery: true, isActive: true }
    ]));

    dhlService = jasmine.createSpyObj<DhlShipmentService>(
      'DhlShipmentService',
      ['getLatestForOrder', 'prefill', 'book', 'bookPickup', 'cancelPickup', 'cancel', 'downloadDocument']
    );
    dhlService.getLatestForOrder.and.returnValue(of(null));

    erpService = jasmine.createSpyObj<OrderErpService>('OrderErpService', ['get', 'send', 'downloadDocument']);
    erpService.get.and.returnValue(of(makeErpState()));

    TestBed.configureTestingModule({
      imports: [ShopOrdersEditComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '42' })) } },
        { provide: DeliveryTypeService, useValue: deliveryTypeService },
        { provide: PaymentTypeService, useValue: paymentTypeService },
        { provide: UserService, useValue: userService },
        { provide: ClientService, useValue: clientService },
        { provide: AddressService, useValue: addressService },
        { provide: DhlShipmentService, useValue: dhlService },
        { provide: OrderErpService, useValue: erpService },
        { provide: ToastService, useValue: toast },
        { provide: AlertService, useValue: alert },
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['error', 'warn', 'info', 'debug']) }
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
    it('shows a loading message until the order arrives', fakeAsync(() => {
      fixture = TestBed.createComponent(ShopOrdersEditComponent);
      fixture.detectChanges();

      expect(text()).toContain('Loading order...');
      expect(hasButton('Save')).toBeFalse();

      expectOrderRequest('GET').flush(makeOrder());
      tick(CLIENT_SEARCH_DEBOUNCE_MS);
      fixture.detectChanges();

      expect(text()).not.toContain('Loading order...');
      expect(text('.section-header__title')).toBe('Order ID: #ORD-42');
    }));

    it('renders the order header, company, dates and part count', fakeAsync(() => {
      load();

      expect(text('.section-header__title-group')).toContain('New');
      expect(text('.order-info-row')).toContain('Internal reference number: ORD-42');
      expect(text('.order-info-row')).toContain('Company: Acme');
      expect(text('.order-info-row')).toContain('Date created: 05-03-2026');
      expect(text('.order-info-row')).toContain('Parts ordered: 5');
      expect(text('.order-info-row')).not.toContain('Checkout ref');
    }));

    it('preselects client, contact, addresses, payment type and delivery type from the order', fakeAsync(() => {
      load();

      expect(selectOf('Client').componentInstance.value()).toBe('3');
      expect(selectOf('Contact').componentInstance.value()).toBe('7');
      expect(selectOf('Billing address').componentInstance.value()).toBe('11');
      expect(selectOf('Shipping address').componentInstance.value()).toBe('11');
      expect(selectOf('Status').componentInstance.value()).toBe('new');
      expect(selectOf('Payment type').componentInstance.value()).toBe('2');
      expect(selectOf('Delivery type').componentInstance.value()).toBe('1');
    }));

    it('locks the client of a placed order, which stays with the company it was placed for', fakeAsync(() => {
      load();

      expect(selectOf('Client').componentInstance.disabled()).toBeTrue();
      expect(text()).toContain('A placed order stays with the company it was placed for.');
    }));

    it('leaves the client of a draft open', fakeAsync(() => {
      load(makeOrder({ status: 'draft', isDraft: true }));

      expect(selectOf('Client').componentInstance.disabled()).toBeFalse();
    }));

    it('names the company stored on the order, not the user\'s current one', fakeAsync(() => {
      load(makeOrder({ client: { id: 12, name: 'Former Employer AG', code: 'FORMER' } }));

      expect(selectOf('Client').componentInstance.value()).toBe('12');
      expect(text('.order-info-row')).toContain('Company: Former Employer AG');
    }));

    it('loads contacts and addresses by the client id', fakeAsync(() => {
      load();

      expect(userService.getUsers).toHaveBeenCalledWith({ 'client.id': '3', itemsPerPage: 100 });
      expect(addressService.getAddressesByClient).toHaveBeenCalledWith('3');
    }));

    it('loads contacts and addresses of a company without an abas customer number', fakeAsync(() => {
      const base = makeOrder();
      load(makeOrder({
        user: { ...base.user, client: { '@id': '/api/v1/clients/3', '@type': 'Client', id: 3, name: 'Acme', code: null, isActive: true, isArchived: false } },
        client: { id: 3, name: 'Acme', code: null }
      }));

      expect(userService.getUsers).toHaveBeenCalledWith({ 'client.id': '3', itemsPerPage: 100 });
      expect(addressService.getAddressesByClient).toHaveBeenCalledWith('3');
      expect(selectOf('Contact').componentInstance.value()).toBe('7');
      expect(text('.order-info-row')).toContain('Company: Acme');
      expect(text('.order-info-row')).not.toContain('null');
    }));

    it('loads contacts and addresses by id when a client without a code is chosen on a draft', fakeAsync(() => {
      clientService.getClients.and.returnValue(of({
        clients: [
          { id: 3, name: 'Acme', code: 'ACME', isActive: true },
          { id: 14, name: 'Old Imported GmbH', code: null, isActive: true }
        ]
      } as any));
      load(makeOrder({ status: 'draft', isDraft: true }));
      userService.getUsers.calls.reset();
      addressService.getAddressesByClient.calls.reset();

      choose('Client', 14);

      expect(userService.getUsers).toHaveBeenCalledOnceWith({ 'client.id': '14', itemsPerPage: 100 });
      expect(addressService.getAddressesByClient).toHaveBeenCalledOnceWith('14');
    }));

    it('shows the load error and no form when the order cannot be loaded', fakeAsync(() => {
      fixture = TestBed.createComponent(ShopOrdersEditComponent);
      fixture.detectChanges();
      expectOrderRequest('GET').flush({ detail: 'Not Found' }, { status: 404, statusText: 'Not Found' });
      tick(CLIENT_SEARCH_DEBOUNCE_MS);
      fixture.detectChanges();

      expect(text('.error-message')).toBe('The order was not found.');
      expect(text()).not.toContain('Loading order...');
      expect(hasButton('Save')).toBeFalse();
      expect(fixture.nativeElement.querySelector('.form-cards')).toBeNull();
    }));

    it('does not show the raw HTTP failure text and loads the order again on Retry', fakeAsync(() => {
      fixture = TestBed.createComponent(ShopOrdersEditComponent);
      fixture.detectChanges();
      expectOrderRequest('GET').flush(null, { status: 500, statusText: 'Server Error' });
      tick(CLIENT_SEARCH_DEBOUNCE_MS);
      fixture.detectChanges();

      expect(text('.error-message')).toBe('The order could not be loaded.');

      button('Retry').click();
      fixture.detectChanges();
      expectOrderRequest('GET').flush(makeOrder());
      tick(CLIENT_SEARCH_DEBOUNCE_MS);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.error-message')).toBeNull();
      expect(fixture.nativeElement.querySelector('.form-cards')).not.toBeNull();
    }));

    it('navigates back to the list from the load error', fakeAsync(() => {
      fixture = TestBed.createComponent(ShopOrdersEditComponent);
      fixture.detectChanges();
      expectOrderRequest('GET').flush(null, { status: 500, statusText: 'Server Error' });
      tick(CLIENT_SEARCH_DEBOUNCE_MS);
      fixture.detectChanges();

      button('Back to shop orders').click();

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/shop-orders/list']);
    }));
  });

  describe('status', () => {
    it('offers every order status, including paid and waiting for payment', fakeAsync(() => {
      load();

      const options = selectOf('Status').componentInstance.options() as Array<{ value: string; label: string }>;

      expect(options.map(o => o.value)).toEqual([
        'draft', 'new', 'in_process', 'waiting_for_payment', 'ready_for_shipment',
        'shipped', 'delivered', 'canceled', 'reversal', 'paid'
      ]);
      expect(options.find(o => o.value === 'paid')?.label).toBe('Paid');
      expect(options.find(o => o.value === 'waiting_for_payment')?.label).toBe('Waiting for payment');
    }));

    ['in_process', 'waiting_for_payment', 'paid', 'ready_for_shipment', 'shipped', 'delivered', 'reversal'].forEach(status => {
      it(`sends status "${status}" when it is selected and saved`, fakeAsync(() => {
        load();

        choose('Status', status);
        const patch = saveAndExpectPatch();

        expect(patch.request.body.status).toBe(status);
        expect(patch.request.body.cancellationReason).toBeNull();
        completeSave(patch, makeOrder({ status }));
      }));
    });

    it('sends the complete update with merge-patch headers', fakeAsync(() => {
      load();

      choose('Status', 'in_process');
      const patch = saveAndExpectPatch();

      expect(patch.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      expect(patch.request.headers.get('Accept')).toBe('application/ld+json');
      expect(patch.request.body).toEqual({
        status: 'in_process',
        billingAddress: 'Main St 1, Vienna',
        shippingAddress: 'Main St 1, Vienna',
        cancellationReason: null,
        user: '/api/v1/users/7',
        paymentType: '/api/v1/payment_types/2',
        deliveryType: '/api/v1/delivery_types/1',
        trackingNumber: null,
        trackingCarrier: null,
        trackingUrl: null
      });
      completeSave(patch);
    }));

    it('never sends isDraft or paidAt, which the server derives', fakeAsync(() => {
      load(makeOrder({ status: 'paid', paidAt: '2026-03-06T09:00:00' }));

      choose('Status', 'draft');
      const patch = saveAndExpectPatch();

      expect(patch.request.body.status).toBe('draft');
      expect('isDraft' in patch.request.body).toBeFalse();
      expect('paidAt' in patch.request.body).toBeFalse();
      completeSave(patch);
    }));

    it('shows when a paid order was paid', fakeAsync(() => {
      load(makeOrder({ status: 'paid', paidAt: '2026-03-06T09:00:00' }));

      expect(text('.section-header__title-group')).toContain('Paid');
      expect(text('.section-header__meta')).toContain('Paid on');
      expect(text('.section-header__meta')).toContain('2026');
    }));

    it('shows no payment date for an unpaid order', fakeAsync(() => {
      load(makeOrder({ status: 'waiting_for_payment' }));

      expect(text('.section-header__title-group')).toContain('Waiting for payment');
      expect(fixture.nativeElement.querySelector('.section-header__meta')).toBeNull();
    }));

    it('sends null references when payment and delivery type are cleared', fakeAsync(() => {
      load();

      selectOf('Payment type').triggerEventHandler('cleared');
      selectOf('Delivery type').triggerEventHandler('cleared');
      fixture.detectChanges();
      const patch = saveAndExpectPatch();

      expect(patch.request.body.paymentType).toBeNull();
      expect(patch.request.body.deliveryType).toBeNull();
      completeSave(patch);
    }));

    it('sends the newly selected payment type, delivery type and shipping address', fakeAsync(() => {
      load();

      choose('Payment type', 3);
      choose('Delivery type', 4);
      choose('Shipping address', 12);
      const patch = saveAndExpectPatch();

      expect(patch.request.body.paymentType).toBe('/api/v1/payment_types/3');
      expect(patch.request.body.deliveryType).toBe('/api/v1/delivery_types/4');
      expect(patch.request.body.shippingAddress).toBe('Dock Rd 5, Linz');
      expect(patch.request.body.billingAddress).toBe('Main St 1, Vienna');
      completeSave(patch);
    }));

    it('turning "Enable sale" off saves the order as draft', fakeAsync(() => {
      load();

      fixture.debugElement.query(By.css('ui-toggle')).triggerEventHandler('toggleChange', false);
      fixture.detectChanges();

      expect(selectOf('Status').componentInstance.value()).toBe('draft');
      const patch = saveAndExpectPatch();
      expect(patch.request.body.status).toBe('draft');
      completeSave(patch);
    }));

    it('turning "Enable sale" on moves a draft to new', fakeAsync(() => {
      load(makeOrder({ status: 'draft', isDraft: true }));

      fixture.debugElement.query(By.css('ui-toggle')).triggerEventHandler('toggleChange', true);
      fixture.detectChanges();

      const patch = saveAndExpectPatch();
      expect(patch.request.body.status).toBe('new');
      completeSave(patch);
    }));

    it('turning "Enable sale" on keeps a status that is already past draft', fakeAsync(() => {
      load(makeOrder({ status: 'in_process' }));

      fixture.debugElement.query(By.css('ui-toggle')).triggerEventHandler('toggleChange', true);
      fixture.detectChanges();

      expect(selectOf('Status').componentInstance.value()).toBe('in_process');
    }));
  });

  describe('cancellation', () => {
    it('asks for a reason only when the status is canceled', fakeAsync(() => {
      load();
      expect(field('Cancellation reason')).toBeUndefined();

      choose('Status', 'canceled');
      expect(field('Cancellation reason')).toBeDefined();

      choose('Status', 'in_process');
      expect(field('Cancellation reason')).toBeUndefined();
    }));

    it('does not save a canceled order without a reason', fakeAsync(() => {
      load();

      choose('Status', 'canceled');
      save();

      expect(orderRequests('PATCH').length).toBe(0);
      expect(alert.error).toHaveBeenCalledOnceWith(
        'Cancellation reason is required when canceling an order',
        'Validation Error'
      );
      expect(text()).toContain('Cancellation reason is required when canceling an order');
    }));

    it('does not accept a reason that is only whitespace', fakeAsync(() => {
      load();

      choose('Status', 'canceled');
      type(requireField('Cancellation reason').query(By.css('textarea')).nativeElement, '   ');
      save();

      expect(orderRequests('PATCH').length).toBe(0);
      expect(alert.error).toHaveBeenCalledTimes(1);
    }));

    it('sends the canceled status together with the reason', fakeAsync(() => {
      load();

      choose('Status', 'canceled');
      type(requireField('Cancellation reason').query(By.css('textarea')).nativeElement, 'Customer changed their mind');
      const patch = saveAndExpectPatch();

      expect(patch.request.body.status).toBe('canceled');
      expect(patch.request.body.cancellationReason).toBe('Customer changed their mind');
      expect(alert.error).not.toHaveBeenCalled();
      completeSave(patch, makeOrder({ status: 'canceled', cancellationReason: 'Customer changed their mind' }));
    }));

    it('shows the stored reason of an order that is already canceled', fakeAsync(() => {
      load(makeOrder({ status: 'canceled', cancellationReason: 'Out of stock' }));

      const textarea: HTMLTextAreaElement = requireField('Cancellation reason').query(By.css('textarea')).nativeElement;
      expect(textarea.value).toBe('Out of stock');
    }));
  });

  describe('validation', () => {
    it('does not save when a required field is empty and names the missing fields', fakeAsync(() => {
      load();

      selectOf('Billing address').triggerEventHandler('cleared');
      selectOf('Status').triggerEventHandler('cleared');
      fixture.detectChanges();
      save();

      expect(orderRequests('PATCH').length).toBe(0);
      expect(alert.error).toHaveBeenCalledOnceWith(
        'Billing address is required\nStatus is required',
        'Validation Error'
      );
      expect(requireField('Billing address').componentInstance.error).toBe('Billing address is required');
      expect(requireField('Status').componentInstance.error).toBe('Status is required');
    }));

    it('requires a contact and addresses again after the client is cleared', fakeAsync(() => {
      load();

      selectOf('Client').triggerEventHandler('cleared');
      fixture.detectChanges();
      save();

      expect(orderRequests('PATCH').length).toBe(0);
      expect(alert.error).toHaveBeenCalledOnceWith(
        'Account is required\nContact is required\nBilling address is required\nShipping address is required',
        'Validation Error'
      );
    }));

    it('tells the user when the addresses of the customer cannot be loaded', fakeAsync(() => {
      addressService.getAddressesByClient.and.returnValue(throwError(() => new Error('offline')));
      load();

      expect(toast.error).toHaveBeenCalledWith('The addresses of this customer could not be loaded');
    }));

    it('shows no field errors before the user touches anything', fakeAsync(() => {
      addressService.getAddressesByClient.and.returnValue(of([]));
      load();

      expect(requireField('Billing address').componentInstance.error).toBe('');
      expect(requireField('Shipping address').componentInstance.error).toBe('');
    }));
  });

  describe('saving', () => {
    it('disables Save while the request is pending and sends it only once', fakeAsync(() => {
      load();

      save();
      expect(button('Save').disabled).toBeTrue();
      fixture.componentInstance.onSave();

      const patch = expectOrderRequest('PATCH');
      completeSave(patch);
      expect(button('Save').disabled).toBeFalse();
    }));

    it('confirms a successful save and reloads the order afterwards', fakeAsync(() => {
      load();
      choose('Status', 'in_process');

      const patch = saveAndExpectPatch();
      patch.flush(makeOrder({ status: 'in_process' }));

      expect(toast.success).toHaveBeenCalledOnceWith('Order saved successfully');
      expect(orderRequests('GET').length).toBe(0);

      tick(RELOAD_AFTER_SAVE_MS);
      expectOrderRequest('GET').flush(makeOrder({
        status: 'in_process',
        logs: [{ '@id': '/api/v1/order_logs/1', '@type': 'OrderLog', id: 1, previousStatus: 'new', newStatus: 'in_process', comment: 'Status changed by admin', createdAt: '2026-03-05T11:00:00' }]
      }));
      fixture.detectChanges();

      expect(text('.section-header__title-group')).toContain('In process');
      expect(text('.log-section')).toContain('Status changed by admin');
    }));

    it('reports the server message when the save is rejected and keeps the form', fakeAsync(() => {
      load();
      choose('Status', 'shipped');

      const patch = saveAndExpectPatch();
      patch.flush({ detail: 'Order cannot be shipped yet.' }, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();
      tick(RELOAD_AFTER_SAVE_MS);

      expect(toast.error).toHaveBeenCalledOnceWith('Error saving order: Order cannot be shipped yet.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(orderRequests('GET').length).toBe(0);
      expect(button('Save').disabled).toBeFalse();
      expect(selectOf('Status').componentInstance.value()).toBe('shipped');
    }));

    it('reports a save failure that carries no server message', fakeAsync(() => {
      load();

      const patch = saveAndExpectPatch();
      patch.error(new ProgressEvent('error'));
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error.calls.mostRecent().args[0]).toMatch(/^Error saving order: .+/);
      expect(button('Save').disabled).toBeFalse();
    }));

    it('can be saved again after a failed attempt', fakeAsync(() => {
      load();

      saveAndExpectPatch().flush({ detail: 'Temporary failure' }, { status: 503, statusText: 'Service Unavailable' });
      fixture.detectChanges();

      const retry = saveAndExpectPatch();
      completeSave(retry);
      expect(toast.success).toHaveBeenCalledOnceWith('Order saved successfully');
    }));
  });

  describe('tracking', () => {
    it('hides the tracking fields for an order that is not shipped and has no number', fakeAsync(() => {
      load();

      expect(field('Tracking number')).toBeUndefined();
      expect(fixture.nativeElement.querySelector('.tracking-section')).toBeNull();
    }));

    it('shows the tracking fields once the status is set to shipped', fakeAsync(() => {
      load();

      choose('Status', 'shipped');

      expect(field('Tracking number')).toBeDefined();
      expect(fixture.nativeElement.querySelector('.tracking-section')).not.toBeNull();
    }));

    it('keeps the tracking fields visible for any status when a number exists', fakeAsync(() => {
      load(makeOrder({ status: 'in_process', trackingNumber: 'JD014600' }));

      expect(fieldInput('Tracking number').value).toBe('JD014600');
      expect(fixture.nativeElement.querySelector('.input-warning-icon')).toBeNull();
    }));

    it('warns when an order is marked shipped without a tracking number', fakeAsync(() => {
      load();

      choose('Status', 'shipped');

      expect(fixture.nativeElement.querySelector('.input-warning-icon')).not.toBeNull();
      expect(text('#tracking-number-warning')).toContain('This order is shipped without a tracking number.');
    }));

    it('warns for a delivered order without a tracking number', fakeAsync(() => {
      load(makeOrder({ status: 'delivered' }));

      expect(text('#tracking-number-warning')).toContain('This order is delivered without a tracking number.');
    }));

    it('removes the warning once a tracking number is entered', fakeAsync(() => {
      load(makeOrder({ status: 'shipped' }));
      expect(fixture.nativeElement.querySelector('.input-warning-icon')).not.toBeNull();

      type(fieldInput('Tracking number'), 'JD014600');

      expect(fixture.nativeElement.querySelector('.input-warning-icon')).toBeNull();
    }));

    it('still saves a shipped order without a tracking number, sending null', fakeAsync(() => {
      load();

      choose('Status', 'shipped');
      const patch = saveAndExpectPatch();

      expect(patch.request.body.status).toBe('shipped');
      expect(patch.request.body.trackingNumber).toBeNull();
      expect(alert.error).not.toHaveBeenCalled();
      completeSave(patch, makeOrder({ status: 'shipped' }));
    }));

    it('sends the entered tracking number and leaves the carrier to the server', fakeAsync(() => {
      load();

      choose('Status', 'shipped');
      type(fieldInput('Tracking number'), 'JD014600');
      const patch = saveAndExpectPatch();

      expect(patch.request.body.trackingNumber).toBe('JD014600');
      expect(patch.request.body.trackingCarrier).toBeNull();
      expect(patch.request.body.trackingUrl).toBeNull();
      completeSave(patch, makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));
    }));

    it('shows the carrier derived from the delivery type as read-only', fakeAsync(() => {
      load(makeOrder({ status: 'shipped' }));

      const carrier = fieldInput('Tracking carrier');
      expect(carrier.value).toBe('DHL');
      expect(carrier.disabled).toBeTrue();

      choose('Delivery type', 4);
      expect(fieldInput('Tracking carrier').value).toBe('');
    }));

    it('sends an overridden carrier and drops it again with "Auto"', fakeAsync(() => {
      load(makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));

      button('Override').click();
      fixture.detectChanges();
      choose('Tracking carrier', 'ups');

      const patch = saveAndExpectPatch();
      expect(patch.request.body.trackingCarrier).toBe('ups');
      patch.flush({ detail: 'rejected' }, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();

      button('Auto').click();
      fixture.detectChanges();

      expect(fieldInput('Tracking carrier').value).toBe('DHL');
      const second = saveAndExpectPatch();
      expect(second.request.body.trackingCarrier).toBeNull();
      completeSave(second, makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));
    }));

    it('keeps the stored carrier and tracking link of the order', fakeAsync(() => {
      load(makeOrder({
        status: 'shipped',
        trackingNumber: 'JD014600',
        trackingCarrier: 'ups',
        trackingUrl: 'https://carrier.test/track/JD014600',
        dispatchedAt: '2026-03-07T08:00:00'
      }));

      expect(fieldInput('Tracking carrier').value).toBe('UPS');
      expect(fieldInput('Dispatched at').value).toBe('07-03-2026');
      const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.tracking-section__carrier-link');
      expect(link.getAttribute('href')).toBe('https://carrier.test/track/JD014600');
      expect(link.target).toBe('_blank');
      expect(link.rel).toContain('noopener');

      const patch = saveAndExpectPatch();
      expect(patch.request.body.trackingCarrier).toBe('ups');
      expect(patch.request.body.trackingUrl).toBe('https://carrier.test/track/JD014600');
      completeSave(patch, makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));
    }));

    it('lists the tracking events that come with the order', fakeAsync(() => {
      load(makeOrder({
        status: 'shipped',
        trackingNumber: 'JD014600',
        trackingEvents: [
          { id: 1, status: 'in_transit', location: 'Vienna Hub', description: 'Processed at hub', occurredAt: '2026-03-08T06:00:00', source: 'dhl_api' },
          { id: 2, status: 'picked_up', occurredAt: '2026-03-07T09:00:00' }
        ]
      }));

      const events = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.tracking-event'))
        .map(e => (e.textContent ?? '').replace(/\s+/g, ' ').trim());

      expect(events.length).toBe(2);
      expect(events[0]).toContain('In Transit');
      expect(events[0]).toContain('08-03-2026');
      expect(events[0]).toContain('DHL API');
      expect(events[0]).toContain('Vienna Hub');
      expect(events[0]).toContain('Processed at hub');
      expect(events[1]).toContain('Picked Up');
      expect(events[1]).toContain('Manual');
    }));

    it('shows an empty timeline message when there are no events', fakeAsync(() => {
      load(makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));

      expect(text('.tracking-empty')).toContain('No tracking events yet.');
    }));
  });

  describe('tracking refresh', () => {
    const refreshUrl = `${orderUrl}/tracking/refresh`;

    it('refuses to refresh without a tracking number and sends nothing', fakeAsync(() => {
      load(makeOrder({ status: 'shipped' }));

      button('Refresh tracking').click();
      fixture.detectChanges();

      expect(orderRequests('POST', refreshUrl).length).toBe(0);
      expect(toast.error).toHaveBeenCalledOnceWith(
        'Enter a tracking number (and save the order) before refreshing tracking.'
      );
    }));

    it('posts the refresh, disables the button meanwhile and shows the returned events', fakeAsync(() => {
      load(makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));

      button('Refresh tracking').click();
      fixture.detectChanges();

      const refresh = expectOrderRequest('POST', refreshUrl);
      expect(refresh.request.body).toEqual({});
      expect(button('Refreshing...').disabled).toBeTrue();

      refresh.flush({
        created: 2,
        orderStatus: 'shipped',
        events: [
          { id: 5, status: 'out_for_delivery', location: 'Graz', description: 'With courier', occurredAt: '2026-03-09T07:00:00', source: 'dhl_api' },
          { id: 4, status: 'in_transit', occurredAt: '2026-03-08T06:00:00' }
        ]
      });
      fixture.detectChanges();

      expect(button('Refresh tracking').disabled).toBeFalse();
      expect(fixture.nativeElement.querySelectorAll('.tracking-event').length).toBe(2);
      expect(text('.tracking-timeline')).toContain('Out For Delivery');
      expect(text('.tracking-timeline')).toContain('Graz');
      expect(toast.success).toHaveBeenCalledOnceWith('2 new tracking event(s) recorded.');
    }));

    it('says tracking is up to date when nothing new was recorded', fakeAsync(() => {
      load(makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));

      button('Refresh tracking').click();
      expectOrderRequest('POST', refreshUrl).flush({ created: 0, orderStatus: 'shipped', events: [] });
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Tracking is up to date.');
      expect(text('.tracking-empty')).toContain('No tracking events yet.');
    }));

    it('adopts a status the carrier advanced, so a later save does not write the old one back', fakeAsync(() => {
      load(makeOrder({ status: 'shipped', trackingNumber: 'JD014600' }));

      button('Refresh tracking').click();
      expectOrderRequest('POST', refreshUrl).flush({
        created: 1,
        orderStatus: 'delivered',
        events: [{ id: 6, status: 'delivered', occurredAt: '2026-03-10T12:00:00', source: 'dhl_api' }]
      });
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledWith('Order status updated to "Delivered" from carrier tracking.');
      expect(text('.section-header__title-group')).toContain('Delivered');
      expect(selectOf('Status').componentInstance.value()).toBe('delivered');

      const patch = saveAndExpectPatch();
      expect(patch.request.body.status).toBe('delivered');
      completeSave(patch, makeOrder({ status: 'delivered', trackingNumber: 'JD014600' }));
    }));

    it('reports a failed refresh and enables the button again', fakeAsync(() => {
      load(makeOrder({
        status: 'shipped',
        trackingNumber: 'JD014600',
        trackingEvents: [{ id: 1, status: 'in_transit', occurredAt: '2026-03-08T06:00:00', source: 'dhl_api' }]
      }));

      button('Refresh tracking').click();
      expectOrderRequest('POST', refreshUrl).flush({ detail: 'DHL unavailable' }, { status: 502, statusText: 'Bad Gateway' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to refresh tracking.');
      expect(button('Refresh tracking').disabled).toBeFalse();
      expect(fixture.nativeElement.querySelectorAll('.tracking-event').length).toBe(1);
    }));
  });

  describe('agent orders', () => {
    it('shows no agent banner for an order a client placed for itself', fakeAsync(() => {
      load();

      expect(fixture.nativeElement.querySelector('.agent-banner')).toBeNull();
      expect(fixture.nativeElement.querySelector('.client-group')).toBeNull();
    }));

    it('shows who placed the order and the client it was placed for', fakeAsync(() => {
      load(makeAgentOrder());

      const banner = text('.agent-banner');
      expect(banner).toContain('Agent order');
      expect(banner).toContain('On behalf of 1 client');
      expect(banner).not.toContain('1 clients');
      expect(banner).toContain('Placed by agent: Ivo Agent (agent@agency.test)');
      expect(banner).toContain('Beta GmbH (BETA): 2 items');
      expect(text('.order-info-row')).toContain('Company: Beta GmbH');
      expect(text('.order-info-row')).toContain('Checkout ref: CHK-77');
    }));

    it('uses the on-behalf-of client for the account and its addresses, and the agent company for contacts', fakeAsync(() => {
      load(makeAgentOrder());

      const client = selectOf('Client').componentInstance;
      expect(client.value()).toBe('9');
      expect((client.options() as Array<{ value: unknown; label: string }>).some(o => String(o.value) === '9' && o.label === 'Beta GmbH')).toBeTrue();
      expect(addressService.getAddressesByClient).toHaveBeenCalledWith('9');
      expect(addressService.getAddressesByClient).not.toHaveBeenCalledWith('5');
      expect(userService.getUsers).toHaveBeenCalledWith({ 'client.id': '5', itemsPerPage: 100 });
    }));

    it('groups the products by the client each line was ordered for', fakeAsync(() => {
      const order = makeAgentOrder({ onBehalfOfClient: null });
      order.items![0].onBehalfOfClient = { id: 9, name: 'Beta GmbH', code: 'BETA' };
      order.items![1].onBehalfOfClient = { id: 10, name: 'Gamma AG' };
      load(order);

      expect(text('.agent-banner')).toContain('On behalf of 2 clients');
      expect(text('.agent-banner')).toContain('Beta GmbH (BETA): 1 item');
      expect(text('.agent-banner')).toContain('Gamma AG: 1 item');

      const groups = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.client-group'))
        .map(g => (g.textContent ?? '').replace(/\s+/g, ' ').trim());
      expect(groups.length).toBe(2);
      expect(groups[0]).toContain('Client: Beta GmbH');
      expect(groups[0]).toContain('(BETA)');
      expect(groups[0]).toContain('Blade');
      expect(groups[0]).not.toContain('Filter');
      expect(groups[1]).toContain('Client: Gamma AG');
      expect(groups[1]).toContain('Filter');
    }));

    it('resolves an on-behalf-of client that arrives as an IRI', fakeAsync(() => {
      load(makeAgentOrder({ onBehalfOfClient: '/api/v1/clients/12' }));

      expect(text('.agent-banner')).toContain('On behalf of 1 client');
      expect(text('.order-info-row')).toContain('Company: Client #12');
      expect(addressService.getAddressesByClient).toHaveBeenCalledWith('12');
    }));

    it('saves the agent as the order user and does not send the on-behalf-of client', fakeAsync(() => {
      load(makeAgentOrder());

      const patch = saveAndExpectPatch();

      expect(patch.request.body.user).toBe('/api/v1/users/8');
      expect('onBehalfOfClient' in patch.request.body).toBeFalse();
      completeSave(patch, makeAgentOrder());
    }));
  });

  describe('products and totals', () => {
    it('lists each ordered product with quantity, unit price, discount and line price', fakeAsync(() => {
      load();

      const groups = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.product-group'))
        .map(g => (g.textContent ?? '').replace(/\s+/g, ' ').trim());

      expect(groups.length).toBe(2);
      expect(groups[0]).toContain('P-100');
      expect(groups[0]).toContain('Blade');
      expect(groups[0]).toContain('5.0%');
      expect(groups[0]).toContain('€ 100,00');
      expect(groups[0]).toContain('€ 200,00');
      expect(groups[1]).toContain('P-200');
      expect(groups[1]).toContain('€ 50,00');
      expect(groups[1]).toContain('€ 150,00');
    }));

    it('collapses and expands a product group', fakeAsync(() => {
      load();
      const firstGroup = (): HTMLElement => fixture.nativeElement.querySelector('.product-group');

      (firstGroup().querySelector('.product-group__toggle') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(firstGroup().querySelector('.product-group__content')).toBeNull();
      expect(firstGroup().querySelector('.product-group__toggle')!.textContent).toContain('Open');

      (firstGroup().querySelector('.product-group__toggle') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(firstGroup().querySelector('.product-group__content')).not.toBeNull();
    }));

    it('shows net, tax and gross amounts of a EUR order', fakeAsync(() => {
      load();

      expect(fieldInput('Price without tax').value).toBe('€ 1.234,50');
      expect(fieldInput('Price tax').value).toBe('€ 246,90');
      expect(fieldInput('Total price').value).toBe('€ 1.481,40');
      expect(fieldInput('Total price').disabled).toBeTrue();
      expect(field('Delivery (net)')).toBeUndefined();
    }));

    it('shows the stored VAT of a VAT-free company\'s order: no tax, gross equals net', fakeAsync(() => {
      const base = makeOrder();
      load(makeOrder({
        deliveryCost: 40,
        totalTax: 0,
        items: (base.items ?? []).map(item => ({ ...item, taxPercent: 0, taxAmount: 0 }))
      }));

      expect(fieldInput('Price without tax').value).toBe('€ 1.274,50');
      expect(fieldInput('Price tax').value).toBe('€ 0,00');
      expect(fieldInput('Total price').value).toBe('€ 1.274,50');
    }));

    it('counts the delivery charge in the price without tax, like the old shop', fakeAsync(() => {
      load(makeOrder({ deliveryCost: 40 }));

      expect(fieldInput('Delivery (net)').value).toBe('€ 40,00');
      expect(fieldInput('Price without tax').value).toBe('€ 1.274,50');
      expect(fieldInput('Total price').value).toBe('€ 1.521,40');
    }));

    it('shows subtotal, discount and total in the order summary', fakeAsync(() => {
      load();

      const rows = summaryRows();

      expect(rows).toEqual([['Subtotal', '€ 1.300,00'], ['Discount', '- € 65,50'], ['Total', '€ 1.234,50']]);
    }));

    it('omits the discount row and falls back to the total when nothing was discounted', fakeAsync(() => {
      load(makeOrder({ subtotalBeforeDiscount: 0, totalDiscount: 0 }));

      const rows = summaryRows();

      expect(rows).toEqual([['Subtotal', '€ 1.234,50'], ['Total', '€ 1.234,50']]);
    }));

    it('shows the amounts of a USD order in US dollars', fakeAsync(() => {
      load(makeOrder({ currency: 'USD', currencyRate: 1.08 }));

      expect(fieldInput('Total price').value).not.toContain('€');
      expect(fieldInput('Total price').value).toMatch(/\$|USD/);
      expect(text('.order-summary')).not.toContain('€');
      expect(text('.order-summary')).toMatch(/\$|USD/);
      expect(text('.product-group')).not.toContain('€');
    }));

    it('shows the amounts of a GBP order in pounds sterling', fakeAsync(() => {
      load(makeOrder({ currency: 'GBP', currencyRate: 0.85 }));

      expect(fieldInput('Total price').value).not.toContain('€');
      expect(fieldInput('Total price').value).toMatch(/£|GBP/);
      expect(text('.order-summary')).not.toContain('€');
      expect(text('.order-summary')).toMatch(/£|GBP/);
      expect(text('.product-group')).not.toContain('€');
    }));
  });

  describe('log messages', () => {
    it('lists the status changes with their comments', fakeAsync(() => {
      load(makeOrder({
        status: 'paid',
        logs: [
          { '@id': '/api/v1/order_logs/1', '@type': 'OrderLog', id: 1, previousStatus: 'new', newStatus: 'waiting_for_payment', comment: 'Invoice sent', createdAt: '2026-03-05T11:30:00' },
          { '@id': '/api/v1/order_logs/2', '@type': 'OrderLog', id: 2, previousStatus: 'waiting_for_payment', newStatus: 'paid', comment: 'Payment received', createdAt: '2026-03-06T09:05:00' }
        ]
      }));

      const log = text('.log-section');
      expect(log).toContain('Waiting for payment');
      expect(log).toContain('05-03-2026 11:30');
      expect(log).toContain('Invoice sent');
      expect(log).toContain('Paid');
      expect(log).toContain('06-03-2026 09:05');
      expect(log).toContain('Payment received');
    }));

    it('shows the current status with the ordering user when the order has no log yet', fakeAsync(() => {
      load();

      const log = text('.log-section');
      expect(log).toContain('New');
      expect(log).toContain('05-03-2026 10:15');
      expect(log).toContain('Ana Kovac');
    }));
  });

  describe('export and print', () => {
    it('exports the order to Excel and downloads the file under the order number', fakeAsync(() => {
      load();
      const blob = new Blob(['xlsx']);
      const createUrl = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:order-export');
      const revokeUrl = spyOn(window.URL, 'revokeObjectURL');
      let downloaded: { href: string; download: string } | undefined;
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        downloaded = { href: this.href, download: this.download };
      });

      button('Export').click();

      const request = httpMock.expectOne(req => req.method === 'GET' && req.url === exportUrl);
      expect(request.request.params.keys()).toEqual(['orderNumber']);
      expect(request.request.params.get('orderNumber')).toBe('ORD-42');
      expect(request.request.responseType).toBe('blob');
      expect(request.request.headers.get('Accept')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      request.flush(blob);

      expect(createUrl).toHaveBeenCalledOnceWith(blob);
      expect(downloaded).toEqual({ href: 'blob:order-export', download: 'order-ORD-42.xlsx' });
      expect(revokeUrl).toHaveBeenCalledOnceWith('blob:order-export');
    }));

    it('tells the user when the export fails', fakeAsync(() => {
      load();
      const click = spyOn(HTMLAnchorElement.prototype, 'click');

      button('Export').click();
      httpMock.expectOne(req => req.url === exportUrl).flush(new Blob([]), { status: 500, statusText: 'Server Error' });

      expect(alert.error).toHaveBeenCalledOnceWith('Failed to export order to Excel.');
      expect(click).not.toHaveBeenCalled();
    }));

    it('requests the order PDF and opens it for printing', fakeAsync(() => {
      load();
      const blob = new Blob(['pdf'], { type: 'application/pdf' });
      spyOn(window.URL, 'createObjectURL').and.returnValue('blob:order-pdf');
      const open = spyOn(window, 'open').and.returnValue(null);

      button('Print').click();

      const request = expectOrderRequest('GET', `${orderUrl}/export/pdf`);
      expect(request.request.headers.get('Accept')).toBe('application/pdf');
      expect(request.request.responseType).toBe('blob');
      request.flush(blob);

      expect(open).toHaveBeenCalledOnceWith('blob:order-pdf');
    }));

    it('tells the user when the print preview cannot be generated', fakeAsync(() => {
      load();
      const open = spyOn(window, 'open');

      button('Print').click();
      expectOrderRequest('GET', `${orderUrl}/export/pdf`).flush(new Blob([]), { status: 500, statusText: 'Server Error' });

      expect(alert.error).toHaveBeenCalledOnceWith('Failed to generate print preview.');
      expect(open).not.toHaveBeenCalled();
    }));
  });

  describe('DHL Express shipment', () => {
    function party(overrides: Partial<DhlParty> = {}): DhlParty {
      return {
        companyName: 'Acme', fullName: 'Ana Kovac', addressLine1: 'Main St 1', addressLine2: '', postalCode: '10000',
        cityName: 'Zagreb', countryCode: 'HR', email: 'ana@acme.test', phone: '+385 1 444', vatNumber: '',
        ...overrides
      };
    }

    function makeShipment(overrides: Partial<DhlShipment> = {}): DhlShipment {
      return {
        id: 5,
        order: '/api/v1/orders/42',
        status: 'booked',
        awb: '8501813320',
        reference: 'EA2068302',
        errorMessage: null,
        orderNumber: 'ORD-42',
        orderStatus: 'shipped',
        customerName: 'Acme',
        productCode: 'U',
        productName: 'Express Worldwide',
        plannedShippingAt: '2099-01-05T13:00:00',
        isCustomsDeclarable: false,
        packages: [{ weight: 2, length: 30, width: 20, height: 10 }, { weight: 2.5, length: 30, width: 20, height: 10 }],
        totalWeight: '4.500',
        shipper: party({ companyName: 'Starlinger', countryCode: 'AT' }),
        receiver: party(),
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
        createdAt: '2026-12-07T10:00:00',
        updatedAt: '2026-12-07T10:00:00',
        ...overrides
      };
    }

    function makePrefill(overrides: Partial<DhlPrefill> = {}): DhlPrefill {
      return {
        shipper: party({ companyName: 'Starlinger', countryCode: 'AT' }),
        receiver: party(),
        isCustomsDeclarable: false,
        productCode: 'U',
        plannedShippingDate: '2099-01-05',
        plannedShippingTime: '13:00',
        reference: 'EA2068302',
        labelFormat: 'a4',
        packages: [{ weight: 2, length: 30, width: 20, height: 10 }],
        description: 'Spare parts',
        incoterm: 'DAP',
        currency: 'EUR',
        declaredValue: 0,
        lineItems: [],
        pickup: { requested: false, readyTime: '13:00', closeTime: '16:00', location: 'Reception' },
        rates: [],
        rateError: null,
        isTestEnvironment: false,
        issues: [],
        ...overrides
      };
    }

    function bookingResponse(shipment: DhlShipment = makeShipment(), order: Partial<DhlOrderState> = {}): DhlBookingResponse {
      return {
        shipment,
        order: {
          id: 42, status: 'shipped', trackingNumber: '8501813320', trackingCarrier: 'dhl',
          trackingUrl: 'https://dhl.test/track/8501813320', dispatchedAt: '2099-01-05T13:00:00',
          ...order
        }
      };
    }

    const inProcess = (overrides: Record<string, unknown> = {}): Order => makeOrder({ status: 'in_process', ...overrides });

    function clean(value: string | null | undefined): string {
      return (value ?? '').replace(/\s+/g, ' ').trim();
    }

    function card(): HTMLElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector('.dhl-card');
    }

    // Value shown for a term of the shipment card.
    function cardValue(term: string): string {
      const group = Array.from(card()!.querySelectorAll('dl > div')).find(g => clean(g.querySelector('dt')?.textContent) === term);
      if (!group) {
        throw new Error(`"${term}" is not on the DHL card`);
      }
      return clean(group.querySelector('dd')?.textContent);
    }

    function hasCardTerm(term: string): boolean {
      return Array.from(card()!.querySelectorAll('dl > div dt')).some(dt => clean(dt.textContent) === term);
    }

    function cardButtons(): string[] {
      return Array.from(card()!.querySelectorAll('.dhl-card__actions button')).map(b => clean(b.textContent));
    }

    function cardButton(label: string): HTMLButtonElement {
      const match = Array.from(card()!.querySelectorAll<HTMLButtonElement>('.dhl-card__actions button'))
        .find(b => clean(b.textContent) === label);
      if (!match) {
        throw new Error(`Card button "${label}" not found`);
      }
      return match;
    }

    function bookingModal(): DebugElement {
      return fixture.debugElement.query(By.directive(DhlShipmentModalComponent));
    }

    function bookingModalInstance(): DhlShipmentModalComponent {
      return bookingModal().componentInstance as DhlShipmentModalComponent;
    }

    function openBookingModal(prefill: DhlPrefill = makePrefill()): void {
      dhlService.prefill.and.returnValue(of(prefill));
      button('Request DHL').click();
      fixture.detectChanges();
    }

    function pickupSubmit(): HTMLButtonElement {
      return (fixture.nativeElement as HTMLElement).querySelector('.pickup-form__footer .btn--primary') as HTMLButtonElement;
    }

    // Loads an order that already has the given shipment.
    function loadWithShipment(shipment: DhlShipment, order: Order = makeOrder({ status: 'shipped' })): void {
      dhlService.getLatestForOrder.and.returnValue(of(shipment));
      load(order);
    }

    // Answers the reload that follows a booking or a cancellation.
    function completeReload(reloaded: Order = makeOrder({ status: 'shipped' })): void {
      tick(RELOAD_AFTER_DHL_MS);
      expectOrderRequest('GET').flush(reloaded);
      fixture.detectChanges();
    }

    describe('requesting a shipment', () => {
      it('asks for the latest shipment of the order', fakeAsync(() => {
        load();

        expect(dhlService.getLatestForOrder).toHaveBeenCalledOnceWith(42);
        expect(card()).toBeNull();
      }));

      it('offers "Request DHL" once the order is in process, paid or ready for shipment', fakeAsync(() => {
        load(inProcess());
        expect(hasButton('Request DHL')).toBeTrue();

        choose('Status', 'paid');
        expect(hasButton('Request DHL')).toBeTrue();

        choose('Status', 'ready_for_shipment');
        expect(hasButton('Request DHL')).toBeTrue();
      }));

      it('does not offer it for a new order', fakeAsync(() => {
        load();

        expect(hasButton('Request DHL')).toBeFalse();
      }));

      it('does not offer it when the order ships with another carrier', fakeAsync(() => {
        load(inProcess({ trackingCarrier: 'ups' }));

        expect(hasButton('Request DHL')).toBeFalse();
      }));

      it('does not offer it while a booked shipment exists', fakeAsync(() => {
        loadWithShipment(makeShipment(), inProcess());

        expect(hasButton('Request DHL')).toBeFalse();
      }));

      it('offers it again after the last request failed or was cancelled', fakeAsync(() => {
        loadWithShipment(makeShipment({ status: 'failed', awb: null }), inProcess());
        expect(hasButton('Request DHL')).toBeTrue();
      }));

      it('opens the booking form with the data prepared by the server', fakeAsync(() => {
        const prefill = makePrefill();
        load(inProcess());

        openBookingModal(prefill);

        expect(dhlService.prefill).toHaveBeenCalledOnceWith(42);
        expect(bookingModalInstance().isOpen).toBeTrue();
        expect(bookingModalInstance().prefill).toBe(prefill);
        expect(bookingModalInstance().orderNumber).toBe('ORD-42');
      }));

      it('shows that the form is being prepared and ignores a second click', fakeAsync(() => {
        const pending = new Subject<DhlPrefill>();
        dhlService.prefill.and.returnValue(pending);
        load(inProcess());

        button('Request DHL').click();
        fixture.detectChanges();

        expect(button('Preparing...').disabled).toBeTrue();
        fixture.componentInstance.openDhlModal();
        expect(dhlService.prefill).toHaveBeenCalledTimes(1);

        pending.next(makePrefill());
        pending.complete();
        fixture.detectChanges();

        expect(button('Request DHL').disabled).toBeFalse();
        expect(bookingModalInstance().isOpen).toBeTrue();
      }));

      it('reports the reason when the form cannot be prepared', fakeAsync(() => {
        dhlService.prefill.and.returnValue(throwError(() => ({ status: 422, error: { message: 'The order has no delivery address.' } })));
        load(inProcess());

        button('Request DHL').click();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith('The order has no delivery address.');
        expect(bookingModalInstance().isOpen).toBeFalse();
      }));

      it('reports a general message with the HTTP status when the server gave no reason', fakeAsync(() => {
        dhlService.prefill.and.returnValue(throwError(() => ({ status: 500, message: 'Http failure response for /api: 500' })));
        load(inProcess());

        button('Request DHL').click();

        expect(toast.error).toHaveBeenCalledOnceWith('Could not prepare the DHL shipment. (500)');
      }));

      it('leaves the status out when the request never reached the server', fakeAsync(() => {
        dhlService.prefill.and.returnValue(throwError(() => ({ status: 0, message: 'Http failure response for /api: 0 Unknown Error' })));
        load(inProcess());

        button('Request DHL').click();

        expect(toast.error).toHaveBeenCalledOnceWith('Could not prepare the DHL shipment.');
      }));
    });

    describe('booking', () => {
      it('books the shipment, closes the form and shows the shipment', fakeAsync(() => {
        dhlService.book.and.returnValue(of(bookingResponse()));
        load(inProcess());
        openBookingModal();
        const input = makePrefill({ reference: 'EA4109536' });

        bookingModal().triggerEventHandler('book', input);
        fixture.detectChanges();
        // The closing form leaves the page a moment later.
        tick();

        expect(dhlService.book).toHaveBeenCalledOnceWith(42, input);
        expect(bookingModalInstance().isOpen).toBeFalse();
        expect(toast.success).toHaveBeenCalledOnceWith('DHL shipment booked, waybill 8501813320.');
        expect(toast.warning).not.toHaveBeenCalled();
        expect(cardValue('Reference')).toBe('EA2068302');
        expect(hasButton('Request DHL')).toBeFalse();
        completeReload();
      }));

      it('takes over the status and tracking of the order, so a later save does not write old values back', fakeAsync(() => {
        dhlService.book.and.returnValue(of(bookingResponse()));
        load(inProcess());
        openBookingModal();

        bookingModal().triggerEventHandler('book', makePrefill());
        fixture.detectChanges();

        const component = fixture.componentInstance;
        expect(component.selectedStatus()).toBe('shipped');
        expect(component.order().status).toBe('shipped');
        expect(component.order().trackingNumber).toBe('8501813320');
        expect(component.order().trackingCarrier).toBe('dhl');
        expect(component.order().trackingUrl).toBe('https://dhl.test/track/8501813320');
        completeReload();
      }));

      it('reloads the order after the booking to show the tracking entry', fakeAsync(() => {
        dhlService.book.and.returnValue(of(bookingResponse()));
        load(inProcess());
        openBookingModal();

        bookingModal().triggerEventHandler('book', makePrefill());
        expect(orderRequests('GET').length).toBe(0);

        tick(RELOAD_AFTER_DHL_MS);
        expectOrderRequest('GET').flush(makeOrder({ status: 'shipped', trackingNumber: '8501813320' }));
        fixture.detectChanges();

        expect(fieldInput('Tracking number').value).toBe('8501813320');
      }));

      it('warns when the shipment was booked but the pickup was not', fakeAsync(() => {
        dhlService.book.and.returnValue(of(bookingResponse(makeShipment({ pickupError: 'The pickup window is too short' }))));
        load(inProcess());
        openBookingModal();

        bookingModal().triggerEventHandler('book', makePrefill());

        expect(toast.warning).toHaveBeenCalledOnceWith('Shipment booked, but the pickup was not: The pickup window is too short');
        completeReload();
      }));

      it('marks the form as busy while the booking is running and ignores a second request', fakeAsync(() => {
        const pending = new Subject<DhlBookingResponse>();
        dhlService.book.and.returnValue(pending);
        load(inProcess());
        openBookingModal();

        bookingModal().triggerEventHandler('book', makePrefill());
        fixture.detectChanges();
        expect(bookingModalInstance().saving).toBeTrue();
        bookingModal().triggerEventHandler('book', makePrefill());
        expect(dhlService.book).toHaveBeenCalledTimes(1);

        pending.next(bookingResponse());
        pending.complete();
        fixture.detectChanges();
        expect(bookingModalInstance().saving).toBeFalse();
        completeReload();
      }));

      it('keeps the form open and lists every reason when DHL refuses the request', fakeAsync(() => {
        dhlService.book.and.returnValue(throwError(() => ({
          status: 422,
          error: {
            message: 'DHL refused the request',
            errors: ['Receiver postal code is invalid'],
            details: ['Receiver postal code is invalid', 'Check the receiver address']
          }
        })));
        load(inProcess());
        openBookingModal();
        dhlService.getLatestForOrder.calls.reset();
        dhlService.getLatestForOrder.and.returnValue(of(makeShipment({ status: 'failed', awb: null, errorMessage: 'Receiver postal code is invalid' })));

        bookingModal().triggerEventHandler('book', makePrefill());
        fixture.detectChanges();

        expect(bookingModalInstance().isOpen).toBeTrue();
        expect(bookingModalInstance().errors).toEqual([
          'DHL refused the request',
          'Receiver postal code is invalid',
          'Check the receiver address'
        ]);
        expect(toast.error).toHaveBeenCalledOnceWith('DHL refused the request');
        // The refused request is stored, so the card behind the form shows it.
        expect(dhlService.getLatestForOrder).toHaveBeenCalledOnceWith(42);
        expect(cardValue('DHL refused the request')).toContain('Receiver postal code is invalid');
      }));

      it('shows a general message when a failed booking carries no reason', fakeAsync(() => {
        dhlService.book.and.returnValue(throwError(() => ({ status: 502 })));
        load(inProcess());
        openBookingModal();

        bookingModal().triggerEventHandler('book', makePrefill());
        fixture.detectChanges();

        expect(bookingModalInstance().errors).toEqual(['DHL booking failed. (502)']);
        expect(toast.error).toHaveBeenCalledOnceWith('DHL booking failed. (502)');
      }));

      it('clears the errors of the last attempt when the form is opened again', fakeAsync(() => {
        dhlService.book.and.returnValue(throwError(() => ({ status: 502 })));
        load(inProcess());
        openBookingModal();
        bookingModal().triggerEventHandler('book', makePrefill());
        bookingModal().triggerEventHandler('closeModal');
        fixture.detectChanges();
        expect(bookingModalInstance().isOpen).toBeFalse();

        openBookingModal();

        expect(bookingModalInstance().errors).toEqual([]);
      }));
    });

    describe('shipment card', () => {
      it('shows the details of a booked shipment', fakeAsync(() => {
        loadWithShipment(makeShipment({ estimatedDeliveryAt: '2099-01-06T12:00:00' }));

        expect(clean(card()!.querySelector('.dhl-card__title')?.textContent)).toBe('DHL Express shipment');
        expect(Array.from(card()!.querySelectorAll('.dhl-card__title-group ui-badge')).map(b => clean(b.textContent))).toEqual(['Booked']);
        expect(cardValue('Waybill (AWB)')).toBe('8501813320');
        expect(cardValue('Reference')).toBe('EA2068302');
        expect(cardValue('Product')).toBe('Express Worldwide (U)');
        expect(cardValue('Shipping date')).toBe('05-01-2099 13:00');
        expect(cardValue('Estimated delivery')).toBe('06-01-2099');
        expect(cardValue('Packages')).toBe('2 (4.500 kg)');
        expect(cardValue('DHL price')).toBe('45.20 EUR');
        expect(cardValue('Receiver')).toBe('Acme, 10000 Zagreb (HR)');
        expect(cardValue('Label')).toBe('A4');
        expect(cardValue('Courier pickup')).toBe('Not requested');
        expect(hasCardTerm('DHL notes')).toBeFalse();
        expect(hasCardTerm('Cancelled')).toBeFalse();
      }));

      it('links the waybill to the tracking page of the order', fakeAsync(() => {
        loadWithShipment(makeShipment(), makeOrder({ status: 'shipped', trackingNumber: '8501813320', trackingUrl: 'https://dhl.test/track/8501813320' }));

        const link = card()!.querySelector<HTMLAnchorElement>('dl a')!;
        expect(clean(link.textContent)).toBe('8501813320');
        expect(link.getAttribute('href')).toBe('https://dhl.test/track/8501813320');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      }));

      it('shows dashes and defaults for data DHL did not send', fakeAsync(() => {
        loadWithShipment(makeShipment({
          reference: null, productName: null, price: null, currency: null, labelFormat: 'thermal', isCustomsDeclarable: true
        }));

        expect(cardValue('Reference')).toBe('-');
        expect(cardValue('Product')).toBe('DHL Express (U)');
        expect(cardValue('Estimated delivery')).toBe('-');
        expect(cardValue('DHL price')).toBe('-');
        expect(cardValue('Label')).toBe('4 x 6" thermal');
        expect(Array.from(card()!.querySelectorAll('.dhl-card__title-group ui-badge')).map(b => clean(b.textContent)))
          .toEqual(['Booked', 'Customs']);
      }));

      it('shows a refused request with the reason and without booking actions', fakeAsync(() => {
        loadWithShipment(
          makeShipment({ status: 'failed', awb: null, documentTypes: [], errorMessage: 'Receiver postal code is invalid' }),
          inProcess()
        );

        expect(card()!.classList).toContain('dhl-card--failed');
        expect(clean(card()!.querySelector('ui-badge')?.textContent)).toBe('Request failed');
        expect(cardValue('Waybill (AWB)')).toBe('-');
        expect(cardValue('DHL refused the request'))
          .toBe('Receiver postal code is invalid Correct the data and use "Request DHL" again.');
        expect(cardButtons()).toEqual([]);
      }));

      it('says so when DHL refused a request without a reason', fakeAsync(() => {
        loadWithShipment(makeShipment({ status: 'failed', awb: null, documentTypes: [] }), inProcess());

        expect(cardValue('DHL refused the request')).toContain('No reason returned.');
      }));

      it('shows a cancelled shipment with the time of the cancellation', fakeAsync(() => {
        loadWithShipment(makeShipment({ status: 'cancelled', cancelledAt: '2099-01-04T09:30:00' }), inProcess());

        expect(card()!.classList).toContain('dhl-card--cancelled');
        expect(clean(card()!.querySelector('ui-badge')?.textContent)).toBe('Cancelled');
        expect(cardValue('Cancelled')).toBe('04-01-2099 09:30');
        expect(cardButtons()).toEqual(['Print label']);
      }));

      it('describes a booked, a cancelled and a failed courier pickup', fakeAsync(() => {
        loadWithShipment(makeShipment({
          pickupConfirmationNumber: 'PRG-1', pickupReadyAt: '2099-01-05T13:00:00', pickupCloseTime: '16:00'
        }));
        expect(cardValue('Courier pickup')).toBe('Booked, confirmation PRG-1 (ready 05-01-2099 13:00, closes 16:00)');

        fixture.componentInstance.dhlShipment.set(makeShipment({ pickupConfirmationNumber: 'PRG-1' }));
        fixture.detectChanges();
        expect(cardValue('Courier pickup')).toBe('Booked, confirmation PRG-1');

        fixture.componentInstance.dhlShipment.set(makeShipment({ pickupConfirmationNumber: 'PRG-1', pickupCancelledAt: '2099-01-04T11:00:00' }));
        fixture.detectChanges();
        expect(cardValue('Courier pickup')).toBe('Cancelled 04-01-2099 11:00');

        fixture.componentInstance.dhlShipment.set(makeShipment({ pickupError: 'The pickup window is too short' }));
        fixture.detectChanges();
        expect(cardValue('Courier pickup')).toBe('Not booked: The pickup window is too short');
      }));

      it('lists the notes DHL returned with the booking', fakeAsync(() => {
        loadWithShipment(makeShipment({ warnings: ['Remote area surcharge applies', 'Saturday delivery not available'] }));

        expect(cardValue('DHL notes')).toBe('Remote area surcharge applies; Saturday delivery not available');
      }));

      it('reports a shipment that cannot be loaded', fakeAsync(() => {
        dhlService.getLatestForOrder.and.returnValue(throwError(() => ({ status: 500 })));

        load(inProcess());

        expect(card()).toBeNull();
        expect(toast.error).toHaveBeenCalledOnceWith('The DHL shipment of this order could not be loaded');
      }));
    });

    describe('documents', () => {
      it('offers a button for every document of the shipment', fakeAsync(() => {
        loadWithShipment(makeShipment({ documentTypes: ['label', 'invoice', 'receipt'] }));

        expect(cardButtons().slice(0, 3)).toEqual(['Print label', 'Commercial invoice', 'receipt']);
      }));

      it('opens a document in a new tab and releases the blob URL afterwards', fakeAsync(() => {
        const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
        dhlService.downloadDocument.and.returnValue(of(blob));
        const createUrl = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:label');
        const revokeUrl = spyOn(window.URL, 'revokeObjectURL');
        const open = spyOn(window, 'open').and.returnValue(null);
        loadWithShipment(makeShipment());

        cardButton('Print label').click();

        expect(dhlService.downloadDocument).toHaveBeenCalledOnceWith(5, 'label');
        expect(createUrl).toHaveBeenCalledOnceWith(blob);
        expect(open).toHaveBeenCalledOnceWith('blob:label', '_blank');
        tick(60000);
        expect(revokeUrl).toHaveBeenCalledOnceWith('blob:label');
      }));

      it('tells the user when a document cannot be downloaded', fakeAsync(() => {
        dhlService.downloadDocument.and.returnValue(throwError(() => ({ status: 404 })));
        const open = spyOn(window, 'open');
        loadWithShipment(makeShipment());

        cardButton('Print label').click();

        expect(open).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalledOnceWith('Could not download the document.');
      }));
    });

    describe('courier pickup', () => {
      it('offers to book a pickup for a booked shipment without one', fakeAsync(() => {
        loadWithShipment(makeShipment());

        expect(cardButtons()).toEqual(['Print label', 'Book pickup', 'Cancel shipment']);
      }));

      it('offers to cancel the pickup once one is booked', fakeAsync(() => {
        loadWithShipment(makeShipment({ pickupConfirmationNumber: 'PRG-1' }));

        expect(cardButtons()).toEqual(['Print label', 'Cancel pickup', 'Cancel shipment']);
      }));

      it('proposes the shipping date and the usual window for the pickup', fakeAsync(() => {
        loadWithShipment(makeShipment({ pickupCloseTime: '17:30' }));

        cardButton('Book pickup').click();
        fixture.detectChanges();

        expect(fieldInput('Pickup date').value).toBe('2099-01-05');
        expect(fieldInput('Ready from').value).toBe('13:00');
        expect(fieldInput('Closes at').value).toBe('17:30');
        expect(fieldInput('Location').value).toBe('Reception');
      }));

      it('proposes today when the shipping date has passed', fakeAsync(() => {
        loadWithShipment(makeShipment({ plannedShippingAt: '2020-01-05T13:00:00' }));
        const before = new Date().toISOString().slice(0, 10);

        cardButton('Book pickup').click();
        fixture.detectChanges();

        const after = new Date().toISOString().slice(0, 10);
        expect([before, after]).toContain(fieldInput('Pickup date').value);
        expect(fieldInput('Closes at').value).toBe('16:00');
      }));

      it('books the pickup with the entered window and shows the confirmation', fakeAsync(() => {
        const withPickup = makeShipment({ pickupConfirmationNumber: 'PRG-1', pickupReadyAt: '2099-01-06T12:00:00', pickupCloseTime: '17:00' });
        dhlService.bookPickup.and.returnValue(of(bookingResponse(withPickup)));
        loadWithShipment(makeShipment());
        cardButton('Book pickup').click();
        fixture.detectChanges();

        type(fieldInput('Pickup date'), '2099-01-06');
        type(fieldInput('Ready from'), '12:00');
        type(fieldInput('Closes at'), '17:00');
        type(fieldInput('Location'), 'Gate 2');
        pickupSubmit().click();
        fixture.detectChanges();

        expect(dhlService.bookPickup).toHaveBeenCalledOnceWith(5, { date: '2099-01-06', readyTime: '12:00', closeTime: '17:00', location: 'Gate 2' });
        expect(toast.success).toHaveBeenCalledOnceWith('Pickup booked, confirmation PRG-1.');
        expect(fixture.componentInstance.pickupModalOpen()).toBeFalse();
        expect(cardValue('Courier pickup')).toBe('Booked, confirmation PRG-1 (ready 06-01-2099 12:00, closes 17:00)');
      }));

      it('reports a refused pickup and reloads the shipment to show the stored reason', fakeAsync(() => {
        dhlService.bookPickup.and.returnValue(throwError(() => ({ status: 422, error: { message: 'The pickup window is too short' } })));
        loadWithShipment(makeShipment());
        cardButton('Book pickup').click();
        fixture.detectChanges();
        dhlService.getLatestForOrder.calls.reset();
        dhlService.getLatestForOrder.and.returnValue(of(makeShipment({ pickupError: 'The pickup window is too short' })));

        pickupSubmit().click();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith('The pickup window is too short');
        expect(dhlService.getLatestForOrder).toHaveBeenCalledOnceWith(42);
        expect(cardValue('Courier pickup')).toBe('Not booked: The pickup window is too short');
      }));

      it('cancels the pickup after a confirmation', fakeAsync(() => {
        dhlService.cancelPickup.and.returnValue(of(bookingResponse(makeShipment({ pickupConfirmationNumber: 'PRG-1', pickupCancelledAt: '2099-01-04T11:00:00' }))));
        loadWithShipment(makeShipment({ pickupConfirmationNumber: 'PRG-1' }));

        cardButton('Cancel pickup').click();
        tick();
        fixture.detectChanges();

        expect(alert.confirm).toHaveBeenCalledOnceWith('Cancel the courier pickup with DHL?', 'Cancel pickup');
        expect(dhlService.cancelPickup).toHaveBeenCalledOnceWith(5);
        expect(toast.success).toHaveBeenCalledOnceWith('Pickup cancelled.');
        expect(cardValue('Courier pickup')).toBe('Cancelled 04-01-2099 11:00');
      }));

      it('keeps the pickup when the confirmation is declined', fakeAsync(() => {
        alert.confirm.and.resolveTo(false);
        loadWithShipment(makeShipment({ pickupConfirmationNumber: 'PRG-1' }));

        cardButton('Cancel pickup').click();
        tick();

        expect(dhlService.cancelPickup).not.toHaveBeenCalled();
      }));

      it('reports a pickup that cannot be cancelled', fakeAsync(() => {
        dhlService.cancelPickup.and.returnValue(throwError(() => ({ status: 502 })));
        loadWithShipment(makeShipment({ pickupConfirmationNumber: 'PRG-1' }));

        cardButton('Cancel pickup').click();
        tick();

        expect(toast.error).toHaveBeenCalledOnceWith('Could not cancel the pickup. (502)');
      }));
    });

    describe('cancelling a shipment', () => {
      it('cancels the shipment after a confirmation and reloads the order', fakeAsync(() => {
        dhlService.cancel.and.returnValue(of(bookingResponse(
          makeShipment({ status: 'cancelled', cancelledAt: '2099-01-04T09:30:00' }),
          { status: 'ready_for_shipment', trackingNumber: null, trackingCarrier: null, trackingUrl: null, dispatchedAt: null }
        )));
        loadWithShipment(makeShipment());

        cardButton('Cancel shipment').click();
        tick();
        fixture.detectChanges();

        expect(alert.confirm).toHaveBeenCalledOnceWith(
          'Cancel DHL shipment 8501813320? Any courier pickup is cancelled, the label must not be used, and the order goes back to "Ready for shipment".',
          'Cancel DHL shipment'
        );
        expect(dhlService.cancel).toHaveBeenCalledOnceWith(5);
        expect(toast.success).toHaveBeenCalledOnceWith('DHL shipment cancelled.');
        expect(clean(card()!.querySelector('ui-badge')?.textContent)).toBe('Cancelled');
        expect(fixture.componentInstance.selectedStatus()).toBe('ready_for_shipment');
        expect(fixture.componentInstance.order().trackingNumber).toBe('');
        completeReload(makeOrder({ status: 'ready_for_shipment' }));
      }));

      it('keeps the shipment when the confirmation is declined', fakeAsync(() => {
        alert.confirm.and.resolveTo(false);
        loadWithShipment(makeShipment());

        cardButton('Cancel shipment').click();
        tick();

        expect(dhlService.cancel).not.toHaveBeenCalled();
      }));

      it('reports a shipment that cannot be cancelled', fakeAsync(() => {
        dhlService.cancel.and.returnValue(throwError(() => ({ status: 409, error: { message: 'The shipment was already picked up.' } })));
        loadWithShipment(makeShipment());

        cardButton('Cancel shipment').click();
        tick();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith('The shipment was already picked up.');
        expect(clean(card()!.querySelector('ui-badge')?.textContent)).toBe('Booked');
      }));

      it('locks the card actions while a request is running', fakeAsync(() => {
        const pending = new Subject<DhlBookingResponse>();
        dhlService.cancel.and.returnValue(pending);
        loadWithShipment(makeShipment());

        cardButton('Cancel shipment').click();
        tick();
        fixture.detectChanges();

        expect(cardButton('Cancel shipment').disabled).toBeTrue();
        expect(cardButton('Book pickup').disabled).toBeTrue();
        fixture.componentInstance.onCancelDhlShipment();
        tick();
        expect(dhlService.cancel).toHaveBeenCalledTimes(1);

        pending.error({ status: 502 });
        fixture.detectChanges();
        expect(cardButton('Cancel shipment').disabled).toBeFalse();
      }));
    });
  });

  describe('abas handoff', () => {
    function clean(value: string | null | undefined): string {
      return (value ?? '').replace(/\s+/g, ' ').trim();
    }

    function card(): HTMLElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector('.erp-card');
    }

    // Value shown for a term of the abas card.
    function cardValue(term: string): string {
      const group = Array.from(card()!.querySelectorAll('dl > div')).find(g => clean(g.querySelector('dt')?.textContent) === term);
      if (!group) {
        throw new Error(`"${term}" is not on the abas card`);
      }
      return clean(group.querySelector('dd')?.textContent);
    }

    function hasCardTerm(term: string): boolean {
      return Array.from(card()!.querySelectorAll('dl > div dt')).some(dt => clean(dt.textContent) === term);
    }

    function badge(): DebugElement {
      return fixture.debugElement.query(By.css('.erp-card ui-badge'));
    }

    function toggleSection(label: string): void {
      const toggle = Array.from(card()!.querySelectorAll<HTMLButtonElement>('.erp-card__section > .erp-card__toggle'))
        .find(b => clean(b.textContent).startsWith(label));
      if (!toggle) {
        throw new Error(`Section "${label}" not found`);
      }
      toggle.click();
      fixture.detectChanges();
    }

    function logRows(): string[][] {
      return Array.from(card()!.querySelectorAll('.erp-log__table tbody tr:not(.erp-log__detail)'))
        .map(tr => Array.from(tr.querySelectorAll('td')).slice(0, 5).map(td => clean(td.textContent)));
    }

    function makeLog(overrides: Partial<ErpLogEntry> = {}): ErpLogEntry {
      return {
        id: 1, direction: 'out', kind: 'send_order', payload: '{"headData":{"shopOrderNbr":"ORD-42"}}', response: 'queued',
        httpStatus: 200, error: null, createdAt: '2026-12-07T10:00:00',
        ...overrides
      };
    }

    function loadWithErp(state: Partial<OrderErpState>, order: Order = makeOrder()): void {
      erpService.get.and.returnValue(of(makeErpState(state)));
      load(order);
    }

    function sendResponse(result: OrderErpSendResponse['result'], state: Partial<OrderErpState> = {}): OrderErpSendResponse {
      return { ...makeErpState(state), result };
    }

    describe('card', () => {
      it('asks for the abas state of the order', fakeAsync(() => {
        load();

        expect(erpService.get).toHaveBeenCalledOnceWith(42);
      }));

      it('shows an order that was never handed to abas', fakeAsync(() => {
        load();

        expect(clean(card()!.querySelector('.erp-card__title')?.textContent)).toBe('abas (ERP)');
        expect(clean(badge().nativeElement.textContent)).toBe('Not handed to abas');
        expect(badge().componentInstance.variant).toBe('secondary');
        expect(cardValue('Sending mode')).toBe('Log only, nothing is sent');
        expect(cardValue('ERP reference')).toBe('-');
        expect(cardValue('abas reference')).toBe('-');
        expect(cardValue('Attempts')).toBe('0');
        expect(cardValue('Sent')).toBe('-');
        expect(cardValue('abas result')).toBe('-');
        expect(cardValue('Order confirmation')).toBe('-');
        expect(cardValue('Delivery cost (net)')).toBe('-');
        expect(cardValue('Documents from abas')).toBe('No order confirmation received yet');
        expect(card()!.classList).not.toContain('erp-card--failed');
        expect(hasButton('Send to abas')).toBeFalse();
      }));

      it('shows references and times of an order abas confirmed', fakeAsync(() => {
        loadWithErp({
          mode: 'on', status: 'confirmed', attempts: 1, erpReference: 'MW-77', abasReference: 'AB-2001',
          sentAt: '2026-12-07T10:00:00', resultAt: '2026-12-07T10:05:00', confirmedAt: '2026-12-07T11:00:00'
        });

        expect(clean(badge().nativeElement.textContent)).toBe('Order confirmation received');
        expect(badge().componentInstance.variant).toBe('success');
        expect(cardValue('Sending mode')).toBe('Live, sends real orders');
        expect(cardValue('ERP reference')).toBe('MW-77');
        expect(cardValue('abas reference')).toBe('AB-2001');
        expect(cardValue('Attempts')).toBe('1');
        expect(cardValue('Sent')).toBe('07-12-2026 10:00');
        expect(cardValue('abas result')).toBe('07-12-2026 10:05');
        expect(cardValue('Order confirmation')).toBe('07-12-2026 11:00');
      }));

      it('names every handoff state', fakeAsync(() => {
        load();
        const expected: Array<[OrderErpState['status'], string, string]> = [
          ['pending', 'Waiting to be sent', 'info'],
          ['sending', 'Sending', 'warning'],
          ['logged', 'Logged only (not sent)', 'secondary'],
          ['failed', 'Not sent', 'danger'],
          ['sent', 'Queued at middleware', 'blue'],
          ['accepted', 'Accepted by abas', 'success'],
          ['rejected', 'Rejected by abas', 'danger'],
          ['confirmed', 'Order confirmation received', 'success']
        ];

        expected.forEach(([status, label, variant]) => {
          fixture.componentInstance.erp.set(makeErpState({ status }));
          fixture.detectChanges();

          expect(clean(badge().nativeElement.textContent)).withContext(String(status)).toBe(label);
          expect(badge().componentInstance.variant).withContext(String(status)).toBe(variant);
        });
      }));

      it('shows a state it does not know as it was sent', fakeAsync(() => {
        loadWithErp({ status: 'archived' as OrderErpState['status'], mode: 'off' });

        expect(clean(badge().nativeElement.textContent)).toBe('archived');
        expect(badge().componentInstance.variant).toBe('secondary');
        expect(cardValue('Sending mode')).toBe('Sending switched off');
      }));

      it('highlights a failed send and shows the last error', fakeAsync(() => {
        loadWithErp({ status: 'failed', attempts: 3, error: 'The middleware did not answer' });

        expect(card()!.classList).toContain('erp-card--failed');
        expect(cardValue('Last error')).toBe('The middleware did not answer');
      }));

      it('highlights a rejected order and shows the reason abas gave', fakeAsync(() => {
        loadWithErp({ status: 'rejected', error: 'Unknown customer number' });

        expect(card()!.classList).toContain('erp-card--failed');
        expect(cardValue('abas rejected the order')).toBe('Unknown customer number');
        expect(hasCardTerm('Last error')).toBeFalse();
      }));

      it('lists what keeps the order from being sent', fakeAsync(() => {
        loadWithErp({ problems: ['The customer has no abas number', 'P-200 has no article code'] });

        const problems = Array.from(card()!.querySelectorAll('.erp-card__problems li')).map(li => clean(li.textContent));
        expect(problems).toEqual(['The customer has no abas number', 'P-200 has no article code']);
        expect(hasCardTerm('Problems (the order is not sent until these are fixed)')).toBeTrue();
      }));

      it('marks the delivery cost as a preview until the order is handed over', fakeAsync(() => {
        loadWithErp({ deliveryCost: 25 });
        expect(cardValue('Delivery cost (net)')).toBe('€ 25,00 (preview)');
      }));

      it('shows the delivery cost as fixed once the order carries it', fakeAsync(() => {
        loadWithErp({ deliveryCost: 25, status: 'sent' }, makeOrder({ deliveryCost: 25 }));

        expect(cardValue('Delivery cost (net)')).toBe('€ 25,00');
      }));
    });

    describe('documents', () => {
      const documents = [
        { id: 3, type: 'order_confirmation', createdAt: '2026-12-07T11:00:00', url: '/api/v1/orders/42/documents/3' },
        { id: 4, type: 'delivery_note', createdAt: null, url: '/api/v1/orders/42/documents/4' }
      ];

      function documentRows(): string[] {
        return Array.from(card()!.querySelectorAll('.erp-card__doc > span')).map(span => clean(span.textContent));
      }

      it('lists the documents abas sent for the order', fakeAsync(() => {
        loadWithErp({ status: 'confirmed' }, makeOrder({ documents }));

        expect(documentRows()).toEqual(['Order confirmation, 07-12-2026 11:00', 'delivery note']);
      }));

      it('opens a document in a new tab and releases the blob URL afterwards', fakeAsync(() => {
        const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
        erpService.downloadDocument.and.returnValue(of(blob));
        const createUrl = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:confirmation');
        const revokeUrl = spyOn(window.URL, 'revokeObjectURL');
        const open = spyOn(window, 'open').and.returnValue(null);
        loadWithErp({ status: 'confirmed' }, makeOrder({ documents }));

        card()!.querySelector<HTMLButtonElement>('.erp-card__doc button')!.click();

        expect(erpService.downloadDocument).toHaveBeenCalledOnceWith('/api/v1/orders/42/documents/3');
        expect(createUrl).toHaveBeenCalledOnceWith(blob);
        expect(open).toHaveBeenCalledOnceWith('blob:confirmation', '_blank');
        tick(60000);
        expect(revokeUrl).toHaveBeenCalledOnceWith('blob:confirmation');
      }));

      it('tells the user when a document cannot be opened', fakeAsync(() => {
        erpService.downloadDocument.and.returnValue(throwError(() => ({ status: 404 })));
        const open = spyOn(window, 'open');
        loadWithErp({ status: 'confirmed' }, makeOrder({ documents }));

        card()!.querySelector<HTMLButtonElement>('.erp-card__doc button')!.click();

        expect(open).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalledOnceWith('Could not open the document.');
      }));
    });

    describe('sending', () => {
      it('offers "Send to abas" only when the server allows it', fakeAsync(() => {
        loadWithErp({ canSend: true });
        expect(hasButton('Send to abas')).toBeTrue();

        fixture.componentInstance.erp.set(makeErpState({ canSend: false }));
        fixture.detectChanges();
        expect(hasButton('Send to abas')).toBeFalse();
      }));

      it('says before sending in log mode that nothing reaches abas', fakeAsync(() => {
        erpService.send.and.returnValue(of(sendResponse('logged', { status: 'logged', canSend: true })));
        loadWithErp({ canSend: true });

        button('Send to abas').click();
        tick();
        fixture.detectChanges();

        expect(alert.confirm).toHaveBeenCalledOnceWith(
          'Build the abas message for order #ORD-42? Sending is in log-only mode: the message is only written to the log, nothing is sent to abas.',
          'Send to abas'
        );
        expect(erpService.send).toHaveBeenCalledOnceWith(42);
        expect(toast.info).toHaveBeenCalledOnceWith('Message logged only. Nothing was sent to abas (log mode).');
        expect(clean(badge().nativeElement.textContent)).toBe('Logged only (not sent)');
      }));

      it('warns before sending in live mode that a real order is created', fakeAsync(() => {
        erpService.send.and.returnValue(of(sendResponse('sent', { mode: 'on', status: 'sent', erpReference: 'MW-77' })));
        loadWithErp({ mode: 'on', canSend: true, deliveryCost: 25 });

        button('Send to abas').click();
        tick();
        fixture.detectChanges();

        expect(alert.confirm).toHaveBeenCalledOnceWith('Send order #ORD-42 to abas now? This creates a real order in abas.', 'Send to abas');
        expect(toast.success).toHaveBeenCalledOnceWith('Order sent and queued at the middleware for abas.');
        expect(clean(badge().nativeElement.textContent)).toBe('Queued at middleware');
        expect(cardValue('ERP reference')).toBe('MW-77');
        expect(hasButton('Send to abas')).toBeFalse();
      }));

      it('treats the delivery cost as fixed after the order was handed over', fakeAsync(() => {
        erpService.send.and.returnValue(of(sendResponse('sent', { mode: 'on', status: 'sent', deliveryCost: 25 })));
        loadWithErp({ mode: 'on', canSend: true, deliveryCost: 25 });
        expect(cardValue('Delivery cost (net)')).toBe('€ 25,00 (preview)');

        button('Send to abas').click();
        tick();
        fixture.detectChanges();

        expect(cardValue('Delivery cost (net)')).toBe('€ 25,00');
      }));

      it('sends nothing when the confirmation is declined', fakeAsync(() => {
        alert.confirm.and.resolveTo(false);
        loadWithErp({ canSend: true });

        button('Send to abas').click();
        tick();

        expect(erpService.send).not.toHaveBeenCalled();
      }));

      it('reports an order that was not sent, with the reason', fakeAsync(() => {
        erpService.send.and.returnValue(of(sendResponse('failed', { status: 'failed', error: 'The middleware did not answer', canSend: true })));
        loadWithErp({ mode: 'on', canSend: true });

        button('Send to abas').click();
        tick();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith('Not sent to abas: The middleware did not answer');
        expect(cardValue('Last error')).toBe('The middleware did not answer');
      }));

      it('reports an order that could not be sent when no reason came back', fakeAsync(() => {
        erpService.send.and.returnValue(of(sendResponse('invalid', { canSend: true, problems: ['P-200 has no article code'] })));
        loadWithErp({ canSend: true });

        button('Send to abas').click();
        tick();

        expect(toast.error).toHaveBeenCalledOnceWith('Not sent to abas.');
      }));

      it('warns when the last attempt ended without an answer and says so in the confirmation', fakeAsync(() => {
        erpService.send.and.returnValue(of(sendResponse('sent', { status: 'sent', canSend: false })));
        loadWithErp({ status: 'sending', canSend: true, outcomeUnknown: true, mode: 'on' });

        expect(clean(card()?.querySelector('[data-testid="erp-outcome-unknown"]')?.textContent)).toContain('Check abas before sending it again');
        button('Send to abas').click();
        tick();

        const [message] = alert.confirm.calls.mostRecent().args;
        expect(message).toContain('abas may already have it');
      }));

      it('shows no such warning for an ordinary send', fakeAsync(() => {
        loadWithErp({ status: 'failed', canSend: true });

        expect(card()?.querySelector('[data-testid="erp-outcome-unknown"]')).toBeNull();
      }));

      it('locks the card while the order is being sent and ignores a second click', fakeAsync(() => {
        const pending = new Subject<OrderErpSendResponse>();
        erpService.send.and.returnValue(pending);
        loadWithErp({ canSend: true });

        button('Send to abas').click();
        tick();
        fixture.detectChanges();

        expect(button('Sending...').disabled).toBeTrue();
        expect(button('Refresh').disabled).toBeTrue();
        fixture.componentInstance.onSendToErp();
        tick();
        expect(erpService.send).toHaveBeenCalledTimes(1);

        pending.next(sendResponse('logged', { status: 'logged', canSend: true }));
        pending.complete();
        fixture.detectChanges();
        expect(button('Send to abas').disabled).toBeFalse();
      }));

      it('reports the reason of a refused send and shows where the order stands now', fakeAsync(() => {
        erpService.send.and.returnValue(throwError(() => ({ status: 409, error: { error: 'The order is already with abas.' } })));
        loadWithErp({ mode: 'on', canSend: true });
        erpService.get.calls.reset();
        erpService.get.and.returnValue(of(makeErpState({ mode: 'on', status: 'accepted' })));

        button('Send to abas').click();
        tick();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith('The order is already with abas.');
        expect(erpService.get).toHaveBeenCalledOnceWith(42);
        expect(clean(badge().nativeElement.textContent)).toBe('Accepted by abas');
      }));

      it('reports a general message with the HTTP status when a failed send carries no reason', fakeAsync(() => {
        erpService.send.and.returnValue(throwError(() => ({ status: 500, message: 'Http failure response for /api: 500' })));
        loadWithErp({ canSend: true });

        button('Send to abas').click();
        tick();

        expect(toast.error).toHaveBeenCalledOnceWith('Could not send the order to abas (500).');
      }));

      it('leaves the status out when the send never reached the server', fakeAsync(() => {
        erpService.send.and.returnValue(throwError(() => ({ status: 0, message: 'Http failure response for /api: 0 Unknown Error' })));
        loadWithErp({ canSend: true });

        button('Send to abas').click();
        tick();

        expect(toast.error).toHaveBeenCalledOnceWith('Could not send the order to abas.');
      }));
    });

    describe('refresh', () => {
      it('reloads the state and the documents without touching the form', fakeAsync(() => {
        load();
        choose('Status', 'in_process');
        erpService.get.calls.reset();
        erpService.get.and.returnValue(of(makeErpState({ status: 'confirmed' })));

        button('Refresh').click();
        expectOrderRequest('GET').flush(makeOrder({
          documents: [{ id: 3, type: 'order_confirmation', createdAt: '2026-12-07T11:00:00', url: '/api/v1/orders/42/documents/3' }]
        }));
        fixture.detectChanges();

        expect(erpService.get).toHaveBeenCalledOnceWith(42);
        expect(clean(badge().nativeElement.textContent)).toBe('Order confirmation received');
        expect(cardValue('Documents from abas')).toContain('Order confirmation, 07-12-2026 11:00');
        expect(fixture.componentInstance.selectedStatus()).toBe('in_process');
      }));

      it('keeps the card and reports the failure when the state cannot be refreshed', fakeAsync(() => {
        loadWithErp({ status: 'sent' });
        erpService.get.and.returnValue(throwError(() => ({ status: 500 })));

        button('Refresh').click();
        expectOrderRequest('GET').flush(makeOrder());
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith('Could not refresh the abas status.');
        expect(clean(badge().nativeElement.textContent)).toBe('Queued at middleware');
      }));

      it('keeps the documents when the order cannot be reloaded', fakeAsync(() => {
        loadWithErp({ status: 'confirmed' }, makeOrder({
          documents: [{ id: 3, type: 'order_confirmation', createdAt: null, url: '/api/v1/orders/42/documents/3' }]
        }));

        button('Refresh').click();
        expectOrderRequest('GET').flush('Server error', { status: 500, statusText: 'Server Error' });
        fixture.detectChanges();

        expect(cardValue('Documents from abas')).toContain('Order confirmation');
      }));

      it('shows a failure card with Retry when the state cannot be loaded at all', fakeAsync(() => {
        erpService.get.and.returnValue(throwError(() => ({ status: 500 })));
        load();

        expect(card()!.classList).toContain('erp-card--failed');
        expect(clean(card()!.querySelector('.erp-card__error')?.textContent)).toBe('Could not load the abas status.');
        expect(toast.error).not.toHaveBeenCalled();

        erpService.get.and.returnValue(of(makeErpState({ status: 'sent' })));
        button('Retry').click();
        expectOrderRequest('GET').flush(makeOrder());
        fixture.detectChanges();

        expect(clean(badge().nativeElement.textContent)).toBe('Queued at middleware');
      }));
    });

    describe('message and log', () => {
      it('shows the message that is or would be sent, on demand', fakeAsync(() => {
        loadWithErp({ payload: { headData: { shopOrderNbr: 'ORD-42' } } });
        expect(card()!.querySelector('.erp-card__pre')).toBeNull();

        toggleSection('Message');

        expect(card()!.querySelector('.erp-card__pre')!.textContent).toBe('{\n  "headData": {\n    "shopOrderNbr": "ORD-42"\n  }\n}');

        toggleSection('Message');
        expect(card()!.querySelector('.erp-card__pre')).toBeNull();
      }));

      it('explains that a draft has no message', fakeAsync(() => {
        loadWithErp({ payload: null });

        toggleSection('Message');

        expect(clean(card()!.querySelector('.erp-card__empty')?.textContent)).toBe('No message. Drafts are not sent to abas.');
      }));

      it('counts the log entries and lists them on demand', fakeAsync(() => {
        loadWithErp({
          logs: [
            makeLog({ id: 2, direction: 'in', kind: 'result', httpStatus: null, error: 'Unknown customer number', createdAt: '2026-12-07T10:05:00' }),
            makeLog({ id: 1 })
          ]
        });
        expect(Array.from(card()!.querySelectorAll('.erp-card__section > .erp-card__toggle')).map(b => clean(b.textContent)))
          .toEqual(['Message', 'Log (2)']);

        toggleSection('Log');

        expect(logRows()).toEqual([
          ['07-12-2026 10:05', 'In', 'abas result', '-', 'Unknown customer number'],
          ['07-12-2026 10:00', 'Out', 'Order sent', '200', '']
        ]);
        expect(card()!.querySelectorAll('.erp-log__row--error').length).toBe(1);
      }));

      it('names every kind of log entry and shows an unknown kind as it was sent', fakeAsync(() => {
        load();
        const component = fixture.componentInstance;

        expect(['send_order', 'log_only', 'result', 'confirmation', 'document', 'ping', 'other'].map(kind => component.erpKindLabel(kind)))
          .toEqual(['Order sent', 'Logged only', 'abas result', 'Order confirmation', 'Document', 'Ping', 'other']);
      }));

      it('shows payload and response of a log entry on demand, indenting JSON', fakeAsync(() => {
        loadWithErp({ logs: [makeLog()] });
        toggleSection('Log');

        card()!.querySelector<HTMLButtonElement>('.erp-log__expand button')!.click();
        fixture.detectChanges();

        const detail = card()!.querySelector('.erp-log__detail')!;
        expect(Array.from(detail.querySelectorAll('.erp-log__label')).map(l => clean(l.textContent))).toEqual(['Payload', 'Response']);
        const bodies = Array.from(detail.querySelectorAll('.erp-card__pre')).map(pre => pre.textContent);
        expect(bodies).toEqual(['{\n  "headData": {\n    "shopOrderNbr": "ORD-42"\n  }\n}', 'queued']);
        expect(clean(card()!.querySelector('.erp-log__expand button')?.textContent)).toBe('Hide');

        card()!.querySelector<HTMLButtonElement>('.erp-log__expand button')!.click();
        fixture.detectChanges();
        expect(card()!.querySelector('.erp-log__detail')).toBeNull();
      }));

      it('says so when a log entry has no body', fakeAsync(() => {
        loadWithErp({ logs: [makeLog({ kind: 'ping', payload: null, response: null })] });
        toggleSection('Log');

        card()!.querySelector<HTMLButtonElement>('.erp-log__expand button')!.click();
        fixture.detectChanges();

        expect(clean(card()!.querySelector('.erp-log__detail .erp-card__empty')?.textContent)).toBe('No message body recorded.');
      }));

      it('says so when nothing was exchanged yet', fakeAsync(() => {
        load();

        toggleSection('Log');

        expect(clean(card()!.querySelector('.erp-card__empty')?.textContent)).toBe('Nothing exchanged with the middleware yet.');
      }));
    });
  });

  it('navigates back to the order list from the header', fakeAsync(() => {
    load();

    (fixture.nativeElement.querySelector('.section-header__left button') as HTMLButtonElement).click();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/shop-orders/list']);
  }));
});
