import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { environment } from '@env/environment';
import { Order } from '@core/models/order.model';
import { OrderErpState } from '@core/models/order-erp.model';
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
import { ShopOrdersEditComponent } from './shop-orders-edit.component';

describe('ShopOrdersEditComponent', () => {
  const ordersUrl = `${environment.apiBaseUrl}${environment.apiPath}/orders`;
  const orderUrl = `${ordersUrl}/42`;
  const exportUrl = `${environment.apiBaseUrl}/api/orders/export/excel`;

  // The client typeahead debounces its first lookup.
  const CLIENT_SEARCH_DEBOUNCE_MS = 300;
  // The order is reloaded this long after a successful save.
  const RELOAD_AFTER_SAVE_MS = 1200;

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
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);
    alert = jasmine.createSpyObj<AlertService>('AlertService', ['error']);
    alert.error.and.resolveTo(true);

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

    it('loads contacts by the client code and addresses by the client id', fakeAsync(() => {
      load();

      expect(userService.getUsers).toHaveBeenCalledWith({ 'client.code': 'ACME', itemsPerPage: 100 });
      expect(addressService.getAddressesByClient).toHaveBeenCalledWith('3');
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
      expect(userService.getUsers).toHaveBeenCalledWith({ 'client.code': 'AGENCY', itemsPerPage: 100 });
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

  it('navigates back to the order list from the header', fakeAsync(() => {
    load();

    (fixture.nativeElement.querySelector('.section-header__left button') as HTMLButtonElement).click();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/shop-orders/list']);
  }));
});
