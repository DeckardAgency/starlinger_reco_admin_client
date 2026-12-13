import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Route, Router, provideRouter } from '@angular/router';

import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { LoggerService } from '@core/services/logger.service';
import { routes } from '../../../app.routes';
import {
  API,
  CLIENTS_URL,
  JSON_LD,
  MERGE_PATCH,
  RouteStub,
  apiClient,
  buttonByText,
  clickRowAction,
  collection,
  expectRequest,
  loggerStub,
  queryOf,
  requestsTo,
  textOf,
  textsOf,
  typeInto
} from '../accounts.testing';
import { AccountsEditComponent } from './accounts-edit.component';

const USERS_URL = `${API}/users`;
const ORDERS_URL = `${API}/orders`;
const COUNTRIES_URL = `${API}/countries`;
const ADDRESSES_URL = `${API}/addresses`;

type Kind = 'customer' | 'agent';

interface LoadOptions {
  /** Section the page is opened from; the loaded company decides the final kind. */
  routeKind?: Kind;
  query?: Record<string, string>;
  addresses?: Record<string, unknown>[] | 'error';
  users?: Record<string, unknown>[];
  orders?: Record<string, unknown>[] | 'error';
  ordersTotal?: number;
}

describe('AccountsEditComponent', () => {
  let fixture: ComponentFixture<AccountsEditComponent>;
  let host: HTMLElement;
  let httpMock: HttpTestingController;
  let router: Router;
  let route: RouteStub;
  let toast: ToastService;
  let navigate: jasmine.Spy;
  let navigateByUrl: jasmine.Spy;

  const countries = [
    { id: 3, name: 'Austria', code: 'AT' },
    { id: 8, name: 'Germany', code: 'DE' }
  ];

  const deliveryAddress = {
    id: 5,
    street: 'Sonnenuhrgasse 4',
    city: 'Vienna',
    postalCode: '1060',
    country: { id: 3, name: 'Austria', code: 'AT' },
    isBilling: false,
    isDelivery: true,
    isActive: true
  };

  const billingAddress = {
    id: 6,
    street: 'Hafenstrasse 2',
    city: 'Linz',
    postalCode: '4020',
    country: { id: 3, name: 'Austria', code: 'AT' },
    isBilling: true,
    isDelivery: false,
    isActive: true
  };

  const customer = apiClient({ id: 7, purchaseLimit: '1000.00', amountSpent: '250.50' });
  const agent = apiClient({
    id: 7,
    name: 'Nordic Agents',
    code: 'NORD',
    isClientAgent: true,
    purchaseLimit: '1000.00',
    managedClientSummaries: [
      { id: 11, name: 'Alpha Plastics', code: 'ALPHA' },
      { id: 12, name: 'Beta Films', code: 'BETA' }
    ]
  });

  // ---- page set-up ----

  function flushCountries(): void {
    requestsTo(httpMock, COUNTRIES_URL, 'GET').forEach(req => req.flush(collection(countries)));
  }

  /** Opens the form for a new company in the given section. */
  function openNew(kind: Kind = 'customer', query: Record<string, string> = {}): void {
    route.setData({ kind });
    route.setQueryParams(query);
    fixture = TestBed.createComponent(AccountsEditComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
    flushCountries();
    fixture.detectChanges();
  }

  /** Starts the page for an existing company and leaves every request pending. */
  function startExisting(id: number, options: LoadOptions = {}): void {
    route.setData({ kind: options.routeKind ?? 'customer' });
    route.setParams({ id: String(id) });
    route.setQueryParams(options.query ?? {});
    fixture = TestBed.createComponent(AccountsEditComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
  }

  /** Answers the requests the page sends while loading one company. */
  function answerLoad(client: Record<string, unknown>, options: LoadOptions = {}): void {
    const id = client['id'] as number;
    flushCountries();
    expectRequest(httpMock, USERS_URL).flush(collection(options.users ?? []));
    const addresses = expectRequest(httpMock, `${CLIENTS_URL}/${id}/addresses`);
    if (options.addresses === 'error') {
      addresses.flush('boom', { status: 500, statusText: 'Server Error' });
    } else {
      addresses.flush(collection(options.addresses ?? [deliveryAddress]));
    }
    expectRequest(httpMock, `${CLIENTS_URL}/${id}`).flush(client);
    const ordersRequest = expectRequest(httpMock, ORDERS_URL);
    if (options.orders === 'error') {
      ordersRequest.flush('boom', { status: 500, statusText: 'Server Error' });
    } else {
      const orders = options.orders ?? [];
      ordersRequest.flush(collection(orders, options.ordersTotal ?? orders.length));
    }
    fixture.detectChanges();
  }

  function openExisting(client: Record<string, unknown>, options: LoadOptions = {}): void {
    startExisting(client['id'] as number, options);
    answerLoad(client, options);
  }

  // ---- page access ----

  function formField(label: string): HTMLElement {
    return Array.from(host.querySelectorAll<HTMLElement>('.card ui-form-field'))
      .find(f => textOf(f.querySelector('.ui-form-field__label')).replace(/ \*$/, '') === label) as HTMLElement;
  }

  function input(label: string): HTMLInputElement {
    return formField(label)?.querySelector('input') as HTMLInputElement;
  }

  function setField(label: string, value: string): void {
    typeInto(fixture, input(label), value);
  }

  function fieldErrors(): string[] {
    return textsOf(host.querySelector('.form-cards') as HTMLElement, '.ui-form-field__error');
  }

  function toggle(label: string): HTMLButtonElement {
    const match = Array.from(host.querySelectorAll<HTMLElement>('.card__toggles ui-toggle'))
      .find(t => textOf(t) === label) as HTMLElement;
    return match.querySelector('button[role="switch"]') as HTMLButtonElement;
  }

  function saveButton(): HTMLButtonElement {
    return host.querySelector('.detail-header__actions .btn--primary') as HTMLButtonElement;
  }

  function saveAndContinueButton(): HTMLButtonElement {
    return host.querySelector('.detail-header__actions .btn--outline') as HTMLButtonElement;
  }

  function backButton(): HTMLButtonElement {
    return host.querySelector('.detail-header__left button') as HTMLButtonElement;
  }

  function clickSave(): void {
    saveButton().click();
    fixture.detectChanges();
  }

  function clickSaveAndContinue(): void {
    saveAndContinueButton().click();
    fixture.detectChanges();
  }

  function pageTitle(): string {
    return textOf(host.querySelector('.detail-header__title'));
  }

  function tabLabels(): string[] {
    return textsOf(host, '.ui-tabs__tab-label');
  }

  function selectTab(label: string): void {
    const tab = Array.from(host.querySelectorAll<HTMLButtonElement>('.ui-tabs__tab'))
      .find(t => textOf(t.querySelector('.ui-tabs__tab-label')) === label) as HTMLButtonElement;
    tab.click();
    fixture.detectChanges();
  }

  function activeTab(): string {
    return textOf(host.querySelector('.ui-tabs__tab--active .ui-tabs__tab-label'));
  }

  /** Button next to the tabs (desktop placement). */
  function tabButton(label: string): HTMLButtonElement | undefined {
    return buttonByText(host.querySelector('.tabs-header') as HTMLElement, label);
  }

  function tableRows(): string[] {
    return textsOf(host, '.tabs-section tr.data-table__row');
  }

  function warning(): HTMLElement | null {
    return host.querySelector('.notice--warning');
  }

  function addressModal(): HTMLElement | null {
    return host.querySelector('app-address-modal .modal');
  }

  function addressInput(name: string): HTMLInputElement {
    return host.querySelector(`app-address-modal input[formControlName="${name}"]`) as HTMLInputElement;
  }

  function fillAddress(values: { street?: string; city?: string; postalCode?: string; country?: string }): void {
    for (const name of ['street', 'city', 'postalCode'] as const) {
      const value = values[name];
      if (value !== undefined) {
        typeInto(fixture, addressInput(name), value);
      }
    }
    if (values.country) {
      (host.querySelector('app-address-modal ui-select [role="combobox"]') as HTMLElement).click();
      fixture.detectChanges();
      const option = Array.from(host.querySelectorAll<HTMLElement>('app-address-modal .ui-select__option'))
        .find(o => textOf(o) === values.country) as HTMLElement;
      option.click();
      fixture.detectChanges();
    }
  }

  function addressToggle(label: string): HTMLButtonElement {
    const match = Array.from(host.querySelectorAll<HTMLElement>('app-address-modal ui-toggle'))
      .find(t => textOf(t).startsWith(label)) as HTMLElement;
    return match.querySelector('button[role="switch"]') as HTMLButtonElement;
  }

  function submitAddress(): void {
    (host.querySelector('app-address-modal .modal__footer .btn--primary') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  /** The open picker dialog ("Add users" or "Add customers"). */
  function picker(): HTMLElement | null {
    return host.querySelector('ui-modal .ui-modal__overlay');
  }

  function pickerItems(): string[] {
    return textsOf(picker() as HTMLElement, '.user-modal__item-name');
  }

  function pickerButton(itemName: string): HTMLButtonElement {
    const item = Array.from((picker() as HTMLElement).querySelectorAll<HTMLElement>('.user-modal__item'))
      .find(i => textOf(i.querySelector('.user-modal__item-name')) === itemName) as HTMLElement;
    return item.querySelector('button') as HTMLButtonElement;
  }

  /** Pending lookups of the "Add customers" picker; cancelled ones are consumed and dropped. */
  function customerLookups(): TestRequest[] {
    return httpMock
      .match(req => req.url === CLIENTS_URL && req.method === 'GET')
      .filter(req => !req.cancelled);
  }

  function openCustomerPicker(candidates: Record<string, unknown>[]): TestRequest {
    selectTab('Customers');
    (tabButton('Add customer') as HTMLButtonElement).click();
    fixture.detectChanges();
    tick(300);
    const lookup = customerLookups()[0];
    lookup.flush(collection(candidates));
    fixture.detectChanges();
    return lookup;
  }

  beforeEach(() => {
    route = new RouteStub({ kind: 'customer' });
    TestBed.configureTestingModule({
      imports: [AccountsEditComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: route },
        { provide: LoggerService, useValue: loggerStub() }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    navigate = spyOn(router, 'navigate').and.resolveTo(true);
    navigateByUrl = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    toast = TestBed.inject(ToastService);
    spyOn(toast, 'success');
    spyOn(toast, 'error');
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('route configuration', () => {
    const adminRoutes = routes.find(r => r.path === 'admin')?.children ?? [];
    const adminRoute = (path: string): Route => adminRoutes.find(r => r.path === path) as Route;

    it('serves the customer and agent forms from the same component with a different kind', async () => {
      for (const path of ['customers/new', 'customers/:id/edit']) {
        expect(adminRoute(path).data).withContext(path).toEqual({ kind: 'customer' });
        expect(await adminRoute(path).loadComponent?.()).withContext(path).toBe(AccountsEditComponent);
      }
      for (const path of ['agents/new', 'agents/:id/edit']) {
        expect(adminRoute(path).data).withContext(path).toEqual({ kind: 'agent' });
        expect(await adminRoute(path).loadComponent?.()).withContext(path).toBe(AccountsEditComponent);
      }
    });

    it('redirects the legacy client form links to the customer form', () => {
      expect(adminRoute('clients/new').redirectTo).toBe('customers/new');
      expect(adminRoute('clients/:id/edit').redirectTo).toBe('customers/:id/edit');
    });
  });

  describe('new customer', () => {
    it('presents an empty customer form and loads only the countries', () => {
      openNew('customer');

      expect(pageTitle()).toBe('Add customer');
      expect(textOf(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)'))).toBe('Customers');
      expect(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)')?.getAttribute('href'))
        .toBe('/admin/customers/list');
      expect(textOf(host.querySelector('.ui-breadcrumbs__current'))).toBe('Add');
      expect(input('Title').value).toBe('');
      expect(input('Code').value).toBe('');
      expect(toggle('Is active').getAttribute('aria-checked')).toBe('true');
      expect(tabLabels()).toEqual(['Users', 'Addresses', 'Shop orders']);
      expect(warning()).toBeNull();
    });

    it('locks the agent toggle off', () => {
      openNew('customer');

      const agentToggle = toggle('Agent');
      expect(agentToggle.disabled).toBeTrue();
      expect(agentToggle.getAttribute('aria-checked')).toBe('false');

      agentToggle.click();
      fixture.detectChanges();

      expect(toggle('Agent').getAttribute('aria-checked')).toBe('false');
      expect(tabLabels()).not.toContain('Customers');
    });

    it('shows no validation errors before the first save attempt', () => {
      openNew('customer');

      expect(fieldErrors()).toEqual([]);
    });

    it('rejects an empty form without calling the API', () => {
      openNew('customer');

      clickSave();

      expect(fieldErrors()).toEqual(['Title is required', 'Code is required']);
      expect(requestsTo(httpMock, CLIENTS_URL).length).toBe(0);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('rejects a title made of spaces and a code shorter than two characters', () => {
      openNew('customer');
      setField('Title', '   ');
      setField('Code', 'A');

      clickSaveAndContinue();

      expect(fieldErrors()).toEqual(['Title is required', 'Code must be at least 2 characters']);
      expect(requestsTo(httpMock, CLIENTS_URL).length).toBe(0);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('shows the error of a field as soon as it was edited', () => {
      openNew('customer');

      setField('Code', 'A');

      expect(fieldErrors()).toEqual(['Code must be at least 2 characters']);
    });

    it('creates the customer with trimmed values and empty optional fields as null', () => {
      openNew('customer');
      setField('Title', '  New Customer ');
      setField('Code', ' NEW ');
      setField('Purchase limit', '2500.5');

      clickSave();

      const req = expectRequest(httpMock, CLIENTS_URL, 'POST');
      expect(req.request.headers.get('Content-Type')).toBe(JSON_LD);
      expect(req.request.headers.get('Accept')).toBe(JSON_LD);
      expect(req.request.body).toEqual({
        code: 'NEW',
        name: 'New Customer',
        email: null,
        vatNumber: null,
        phoneNumber: null,
        otherPhone: null,
        otherEmail: null,
        fax: null,
        web: null,
        purchaseLimit: '2500.5',
        isActive: true,
        isClientAgent: false,
        vatExempt: false,
        orderConfirmationCc: [],
        orderConfirmationBcc: []
      });
      req.flush(apiClient({ id: 42, name: 'New Customer', code: 'NEW' }));
    });

    it('sends every contact field and the active flag as entered', () => {
      openNew('customer');
      setField('Title', 'New Customer');
      setField('Code', 'NEW');
      setField('VAT Number', 'ATU99');
      setField('Phone', '+43 1');
      setField('Other phone', '+43 2');
      setField('Email', 'a@new.test');
      setField('Other email', 'b@new.test');
      setField('Fax', '+43 3');
      setField('Web', 'https://new.test');
      toggle('Is active').click();
      fixture.detectChanges();

      clickSave();

      const req = expectRequest(httpMock, CLIENTS_URL, 'POST');
      expect(req.request.body).toEqual(jasmine.objectContaining({
        vatNumber: 'ATU99',
        phoneNumber: '+43 1',
        otherPhone: '+43 2',
        email: 'a@new.test',
        otherEmail: 'b@new.test',
        fax: '+43 3',
        web: 'https://new.test',
        isActive: false
      }));
      req.flush(apiClient({ id: 42 }));
    });

    it('opens the new customer on its addresses tab after saving', () => {
      openNew('customer');
      setField('Title', 'New Customer');
      setField('Code', 'NEW');

      clickSave();
      expectRequest(httpMock, CLIENTS_URL, 'POST').flush(apiClient({ id: 42 }));

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(navigate).toHaveBeenCalledOnceWith(['/admin/customers/42/edit'], { queryParams: { tab: 'addresses' } });
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('keeps the referring page when moving on to the new customer', () => {
      openNew('customer', { returnTo: '/admin/agents/3/edit' });
      setField('Title', 'New Customer');
      setField('Code', 'NEW');

      clickSave();
      expectRequest(httpMock, CLIENTS_URL, 'POST').flush(apiClient({ id: 42 }));

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/customers/42/edit'], {
        queryParams: { tab: 'addresses', returnTo: '/admin/agents/3/edit' }
      });
    });

    it('returns to the customers list with save and continue', () => {
      openNew('customer');
      setField('Title', 'New Customer');
      setField('Code', 'NEW');

      clickSaveAndContinue();
      expectRequest(httpMock, CLIENTS_URL, 'POST').flush(apiClient({ id: 42 }));

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/customers/list');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('blocks a second save while the first one is in flight', () => {
      openNew('customer');
      setField('Title', 'New Customer');
      setField('Code', 'NEW');

      clickSave();

      expect(saveButton().disabled).toBeTrue();
      expect(saveAndContinueButton().disabled).toBeTrue();
      fixture.componentInstance.onSave();
      const req = expectRequest(httpMock, CLIENTS_URL, 'POST');

      req.flush(apiClient({ id: 42 }));
      fixture.detectChanges();
      expect(saveButton().disabled).toBeFalse();
    });

    it('reports a rejected save and keeps the entered values', () => {
      openNew('customer');
      setField('Title', 'New Customer');
      setField('Code', 'NEW');

      clickSave();
      expectRequest(httpMock, CLIENTS_URL, 'POST').flush(
        { violations: [{ propertyPath: 'code', message: 'This value is already used.' }] },
        { status: 422, statusText: 'Unprocessable Content' }
      );
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save account');
      expect(toast.success).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(input('Title').value).toBe('New Customer');
      expect(input('Code').value).toBe('NEW');
      expect(saveButton().disabled).toBeFalse();
    });

    it('offers no way to add users, addresses or customers before the company exists', () => {
      openNew('agent');

      expect(tabButton('Add user')).toBeUndefined();
      expect(textOf(host.querySelector('.tabs-hint'))).toBe('Save the company first to add users.');
      selectTab('Addresses');
      expect(tabButton('Add address')).toBeUndefined();
      expect(textOf(host.querySelector('.tabs-hint'))).toBe('Save the company first to add addresses.');
      selectTab('Customers');
      expect(tabButton('Add customer')).toBeUndefined();
      expect(textOf(host.querySelector('.tabs-hint'))).toBe('Save the company first to add customers.');
      expect(host.querySelector('.tabs-action-row')).toBeNull();
    });

    it('offers the add actions without a hint once the company exists', () => {
      openExisting(customer);

      expect(tabButton('Add user')).toBeDefined();
      expect(host.querySelector('.tabs-hint')).toBeNull();
    });
  });

  describe('new agent', () => {
    it('presents the form as an agent with the toggle locked on', () => {
      openNew('agent');

      expect(pageTitle()).toBe('Add agent');
      expect(textOf(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)'))).toBe('Agents');
      expect(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)')?.getAttribute('href'))
        .toBe('/admin/agents/list');
      expect(toggle('Agent').disabled).toBeTrue();
      expect(toggle('Agent').getAttribute('aria-checked')).toBe('true');

      toggle('Agent').click();
      fixture.detectChanges();

      expect(toggle('Agent').getAttribute('aria-checked')).toBe('true');
    });

    it('creates the company as an agent and continues in the agents section', () => {
      openNew('agent');
      setField('Title', 'Nordic Agents');
      setField('Code', 'NORD');

      clickSave();

      const req = expectRequest(httpMock, CLIENTS_URL, 'POST');
      expect(req.request.body).toEqual(jasmine.objectContaining({ name: 'Nordic Agents', code: 'NORD', isClientAgent: true }));
      req.flush(apiClient({ id: 43, isClientAgent: true }));
      expect(navigate).toHaveBeenCalledOnceWith(['/admin/agents/43/edit'], { queryParams: { tab: 'addresses' } });
    });

    it('returns to the agents list with save and continue', () => {
      openNew('agent');
      setField('Title', 'Nordic Agents');
      setField('Code', 'NORD');

      clickSaveAndContinue();
      expectRequest(httpMock, CLIENTS_URL, 'POST').flush(apiClient({ id: 43, isClientAgent: true }));

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/agents/list');
    });

    it('resets to a customer form when the route changes to the customers section', () => {
      openNew('agent');
      setField('Title', 'Nordic Agents');

      route.setData({ kind: 'customer' });
      fixture.detectChanges();

      expect(pageTitle()).toBe('Add customer');
      expect(input('Title').value).toBe('');
      expect(toggle('Agent').getAttribute('aria-checked')).toBe('false');
    });
  });

  describe('loading an existing company', () => {
    it('requests the company, its users, addresses and orders', () => {
      startExisting(7);

      expect(textOf(host.querySelector('.loading-message'))).toBe('Loading account...');
      flushCountries();
      const users = expectRequest(httpMock, USERS_URL);
      expect(queryOf(users)).toEqual({ page: '1', itemsPerPage: '100', 'client.id': '7' });
      users.flush(collection([]));
      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(collection([deliveryAddress]));
      httpMock.expectNone(ORDERS_URL);
      expectRequest(httpMock, `${CLIENTS_URL}/7`).flush(customer);

      const orders = expectRequest(httpMock, ORDERS_URL);
      expect(queryOf(orders)).toEqual({
        page: '1',
        itemsPerPage: '30',
        'order[createdAt]': 'desc',
        'client.id': '7'
      });
      orders.flush(collection([]));
      fixture.detectChanges();

      expect(host.querySelector('.loading-message')).toBeNull();
    });

    it('fills the form with the loaded customer', () => {
      openExisting(customer);

      expect(pageTitle()).toBe('Customer');
      expect(textOf(host.querySelector('.ui-breadcrumbs__current'))).toBe('Edit');
      expect(input('Title').value).toBe('Acme Recycling');
      expect(input('Code').value).toBe('ACME');
      expect(input('VAT Number').value).toBe('ATU12345678');
      expect(input('Phone').value).toBe('+43 1 234');
      expect(input('Other phone').value).toBe('');
      expect(input('Email').value).toBe('office@acme.test');
      expect(input('Web').value).toBe('https://acme.test');
      expect(toggle('Is active').getAttribute('aria-checked')).toBe('true');
      expect(toggle('Agent').getAttribute('aria-checked')).toBe('false');
      expect(fieldErrors()).toEqual([]);
    });

    it('reflects an inactive company in the active toggle', () => {
      openExisting(apiClient({ id: 7, isActive: false }));

      expect(toggle('Is active').getAttribute('aria-checked')).toBe('false');
    });

    it('renders an agent as an agent even when opened through a customer link', () => {
      openExisting(agent, { routeKind: 'customer' });

      expect(pageTitle()).toBe('Agent');
      expect(textOf(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)'))).toBe('Agents');
      expect(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)')?.getAttribute('href'))
        .toBe('/admin/agents/list');
      expect(toggle('Agent').getAttribute('aria-checked')).toBe('true');
      expect(tabLabels()).toEqual(['Users', 'Addresses', 'Shop orders', 'Customers']);
    });

    it('renders a customer as a customer even when opened through an agent link', () => {
      openExisting(customer, { routeKind: 'agent' });

      expect(pageTitle()).toBe('Customer');
      expect(textOf(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)'))).toBe('Customers');
      expect(tabLabels()).toEqual(['Users', 'Addresses', 'Shop orders']);
    });

    it('leaves the agent toggle editable for an existing company', () => {
      openExisting(customer);

      expect(toggle('Agent').disabled).toBeFalse();
    });

    it('shows an error with a way back when the company cannot be loaded', () => {
      startExisting(99);
      flushCountries();
      expectRequest(httpMock, USERS_URL).flush(collection([]));
      expectRequest(httpMock, `${CLIENTS_URL}/99/addresses`).flush(collection([]));
      expectRequest(httpMock, `${CLIENTS_URL}/99`).flush({ detail: 'Not Found' }, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();
      const confirmSpy = spyOn(window, 'confirm');

      expect(host.querySelector('.error-message')?.textContent).toBe('The company was not found.');
      expect(host.querySelector('.form-cards')).toBeNull();
      expect(host.querySelector('.loading-message')).toBeNull();
      expect(buttonByText(host, 'Retry')).toBeDefined();

      (buttonByText(host, 'Back to customers') as HTMLButtonElement).click();

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/customers/list');
    });

    it('loads the other company when the id in the route changes', () => {
      openExisting(customer);

      route.setParams({ id: '9' });
      fixture.detectChanges();
      answerLoad(apiClient({ id: 9, name: 'Other Company', code: 'OTH' }));

      expect(input('Title').value).toBe('Other Company');
      expect(input('Code').value).toBe('OTH');
    });

    it('opens on the addresses tab when the link asks for it', () => {
      openExisting(customer, { query: { tab: 'addresses' } });

      expect(activeTab()).toBe('Addresses');
      expect(tableRows()[0]).toContain('Sonnenuhrgasse 4');
    });

    it('opens on the users tab by default', () => {
      openExisting(customer);

      expect(activeTab()).toBe('Users');
    });
  });

  describe('updating an existing company', () => {
    it('patches the company with the form values and stays on the page', () => {
      openExisting(customer);
      setField('Title', 'Acme Recycling GmbH');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.headers.get('Content-Type')).toBe(MERGE_PATCH);
      expect(req.request.headers.get('Accept')).toBe(JSON_LD);
      expect(req.request.body).toEqual({
        code: 'ACME',
        name: 'Acme Recycling GmbH',
        email: 'office@acme.test',
        vatNumber: 'ATU12345678',
        phoneNumber: '+43 1 234',
        otherPhone: null,
        otherEmail: null,
        fax: null,
        web: 'https://acme.test',
        purchaseLimit: '1000',
        isActive: true,
        isClientAgent: false,
        vatExempt: false,
        orderConfirmationCc: [],
        orderConfirmationBcc: []
      });
      req.flush(customer);
      fixture.detectChanges();

      expect(requestsTo(httpMock, CLIENTS_URL, 'POST').length).toBe(0);
      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(navigate).not.toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(input('Title').value).toBe('Acme Recycling GmbH');
    });

    it('sends null for an optional field that was emptied', () => {
      openExisting(customer);
      setField('Email', '  ');
      setField('Web', '');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ email: null, web: null }));
      req.flush(customer);
    });

    it('sends the active flag after it was switched off', () => {
      openExisting(customer);
      toggle('Is active').click();
      fixture.detectChanges();

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ isActive: false }));
      req.flush(customer);
    });

    it('returns to the customers list with save and continue', () => {
      openExisting(customer);

      clickSaveAndContinue();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush(customer);

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/customers/list');
    });

    it('returns to the agents list after saving an agent', () => {
      openExisting(agent, { routeKind: 'agent' });

      clickSaveAndContinue();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush(agent);

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/agents/list');
    });

    it('returns to the referring admin page when one was given', () => {
      openExisting(customer, { query: { returnTo: '/admin/agents/3/edit' } });

      clickSaveAndContinue();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush(customer);

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/agents/3/edit');
    });

    it('ignores a return target outside the admin area', () => {
      openExisting(customer, { query: { returnTo: 'https://example.test/admin/' } });

      clickSaveAndContinue();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush(customer);

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/customers/list');
    });

    it('rejects an emptied title without calling the API', () => {
      openExisting(customer);
      setField('Title', '');

      clickSave();

      expect(fieldErrors()).toEqual(['Title is required']);
      expect(requestsTo(httpMock, `${CLIENTS_URL}/7`, 'PATCH').length).toBe(0);
    });

    it('reports a failed update and stays on the page with the save buttons enabled', () => {
      openExisting(customer);
      setField('Title', 'Acme Recycling GmbH');

      clickSaveAndContinue();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save account');
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(saveButton().disabled).toBeFalse();
      expect(saveAndContinueButton().disabled).toBeFalse();
      expect(input('Title').value).toBe('Acme Recycling GmbH');
    });
  });

  describe('changing the kind of an existing company', () => {
    it('turns a customer into an agent and moves it to the agents section', () => {
      openExisting(customer);

      toggle('Agent').click();
      fixture.detectChanges();
      expect(tabLabels()).toContain('Customers');

      clickSaveAndContinue();
      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ isClientAgent: true }));
      req.flush({ ...customer, isClientAgent: true });

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/agents/list');
    });

    it('turns an agent into a customer and moves it to the customers section', () => {
      openExisting(agent, { routeKind: 'agent' });

      toggle('Agent').click();
      fixture.detectChanges();
      clickSave();
      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ isClientAgent: false }));
      req.flush({ ...agent, isClientAgent: false });
      fixture.detectChanges();

      expect(pageTitle()).toBe('Customer');
      expect(host.querySelector('.ui-breadcrumbs__link:not(.ui-breadcrumbs__link--home)')?.getAttribute('href'))
        .toBe('/admin/customers/list');
    });

    it('leaves the customers tab when the agent toggle is switched off', () => {
      openExisting(agent, { routeKind: 'agent' });
      selectTab('Customers');
      expect(activeTab()).toBe('Customers');

      toggle('Agent').click();
      fixture.detectChanges();

      expect(tabLabels()).toEqual(['Users', 'Addresses', 'Shop orders']);
      expect(activeTab()).toBe('Users');
    });
  });

  describe('VAT-free company', () => {
    function hint(): string {
      return textOf(host.querySelector('.card__toggles-hint'));
    }

    it('shows a VAT-free company with the switch on and explains it', () => {
      openExisting(apiClient({ id: 7, vatExempt: true }));

      expect(toggle('VAT-free').getAttribute('aria-checked')).toBe('true');
      expect(hint()).toBe("No VAT on this company's orders. Other companies pay 20 %.");
    });

    it('shows a company without the flag as paying VAT', () => {
      openExisting(customer);

      expect(toggle('VAT-free').getAttribute('aria-checked')).toBe('false');
    });

    it('sends the flag after it was switched on', () => {
      openExisting(customer);
      toggle('VAT-free').click();
      fixture.detectChanges();

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ vatExempt: true }));
      req.flush(apiClient({ id: 7, vatExempt: true }));
    });

    it('sends the flag as false after a VAT-free company was switched off', () => {
      openExisting(apiClient({ id: 7, vatExempt: true }));
      toggle('VAT-free').click();
      fixture.detectChanges();

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ vatExempt: false }));
      req.flush(customer);
    });

    it('creates a new company as VAT-free', () => {
      openNew('customer');
      setField('Title', 'Export Customer');
      setField('Code', 'EXP');
      toggle('VAT-free').click();
      fixture.detectChanges();

      clickSave();

      const req = expectRequest(httpMock, CLIENTS_URL, 'POST');
      expect(req.request.body).toEqual(jasmine.objectContaining({ code: 'EXP', vatExempt: true }));
      req.flush(apiClient({ id: 43, name: 'Export Customer', code: 'EXP', vatExempt: true }));
    });

    it('counts a switched flag as an unsaved change', () => {
      openExisting(customer);
      toggle('VAT-free').click();
      fixture.detectChanges();
      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);

      backButton().click();

      expect(confirmSpy).toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
    });
  });

  describe('order confirmation copies', () => {
    const CC = 'CC';
    const BCC = 'BCC (not visible to the customer)';
    const withCopies = apiClient({
      id: 7,
      orderConfirmationCc: ['buyer@acme.test', 'Boss@Acme.test'],
      orderConfirmationBcc: ['desk@starlinger.test']
    });

    function blur(label: string): void {
      input(label).dispatchEvent(new Event('blur'));
      fixture.detectChanges();
    }

    it('shows the loaded copies, comma-separated, under a hint', () => {
      openExisting(withCopies);

      expect(input(CC).value).toBe('buyer@acme.test, Boss@Acme.test');
      expect(input(BCC).value).toBe('desk@starlinger.test');
      const group = host.querySelector('[data-testid="order-confirmation-copies"]') as HTMLElement;
      expect(textOf(group.querySelector('.card__group-title'))).toBe('Order confirmation copies');
      expect(textOf(group.querySelector('.card__group-hint')))
        .toBe('Sent with every order confirmation of this company. Status e-mails go to the person who ordered only.');
    });

    it('shows empty fields for a company without copies', () => {
      openExisting(customer);

      expect(input(CC).value).toBe('');
      expect(input(BCC).value).toBe('');
    });

    it('names an invalid entry once the field is left, not while typing', () => {
      openExisting(customer);
      setField(CC, 'buyer@acme.test, not-an-address');

      expect(fieldErrors()).toEqual([]);

      blur(CC);

      expect(fieldErrors()).toEqual(['Not a valid e-mail address: not-an-address']);
    });

    it('does not save with an invalid entry or too many addresses, and names the problem', () => {
      openExisting(customer);
      setField(BCC, 'desk@starlinger');
      setField(CC, Array.from({ length: 11 }, (_, i) => `copy${i}@acme.test`).join(','));

      clickSave();

      expect(requestsTo(httpMock, `${CLIENTS_URL}/7`, 'PATCH').length).toBe(0);
      expect(fieldErrors()).toEqual(['At most 10 addresses', 'Not a valid e-mail address: desk@starlinger']);
    });

    it('saves the lists trimmed, each address once, case kept', () => {
      openExisting(withCopies);
      setField(CC, ' buyer@acme.test ;Boss@Acme.test,  boss@acme.test new@acme.test, ');
      setField(BCC, '');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({
        orderConfirmationCc: ['buyer@acme.test', 'Boss@Acme.test', 'new@acme.test'],
        orderConfirmationBcc: []
      }));
      req.flush(withCopies);
    });

    it('sends the loaded copies unchanged when other fields are saved', () => {
      openExisting(withCopies);
      setField('Title', 'Changed');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({
        orderConfirmationCc: ['buyer@acme.test', 'Boss@Acme.test'],
        orderConfirmationBcc: ['desk@starlinger.test']
      }));
      req.flush(withCopies);
    });

    it('creates a new company with copies', () => {
      openNew('customer');
      setField('Title', 'New Customer');
      setField('Code', 'NEW');
      setField(CC, 'buyer@new.test');

      clickSave();

      const req = expectRequest(httpMock, CLIENTS_URL, 'POST');
      expect(req.request.body).toEqual(jasmine.objectContaining({ orderConfirmationCc: ['buyer@new.test'], orderConfirmationBcc: [] }));
      req.flush(apiClient({ id: 42, name: 'New Customer', code: 'NEW' }));
    });

    it('counts a changed list as an unsaved change, a different spacing not', () => {
      openExisting(withCopies);
      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);

      setField(CC, 'buyer@acme.test,Boss@Acme.test');
      backButton().click();
      expect(confirmSpy).not.toHaveBeenCalled();
      navigateByUrl.calls.reset();

      setField(BCC, 'desk@starlinger.test, other@starlinger.test');
      backButton().click();
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });
  });

  describe('company without an abas customer number', () => {
    const noCode = apiClient({ id: 7, code: null, isActive: false });
    const missingCodeHint = 'No abas customer number: orders of this company cannot be sent to abas.';

    function codeHint(): string {
      return textOf(formField('Code').querySelector('.ui-form-field__hint'));
    }

    function codeRequired(): boolean {
      return formField('Code').querySelector('.ui-form-field__required') !== null;
    }

    let ordersRequest: TestRequest;

    function openWithoutCode(): void {
      startExisting(7);
      flushCountries();
      expectRequest(httpMock, USERS_URL).flush(collection([]));
      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(collection([deliveryAddress]));
      expectRequest(httpMock, `${CLIENTS_URL}/7`).flush(noCode);
      ordersRequest = expectRequest(httpMock, ORDERS_URL);
      ordersRequest.flush(collection([]));
      fixture.detectChanges();
    }

    it('shows an empty, optional code with a hint and no error', () => {
      openWithoutCode();

      expect(input('Code').value).toBe('');
      expect(codeRequired()).toBeFalse();
      expect(codeHint()).toBe(missingCodeHint);
      expect(fieldErrors()).toEqual([]);
    });

    it('loads the orders of the company by its id', () => {
      openWithoutCode();

      expect(queryOf(ordersRequest)).toEqual({
        page: '1',
        itemsPerPage: '30',
        'order[createdAt]': 'desc',
        'client.id': '7'
      });
    });

    it('saves the company with the code as null', () => {
      openWithoutCode();
      setField('Title', 'Old Imported GmbH');

      clickSave();

      expect(fieldErrors()).toEqual([]);
      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ code: null, name: 'Old Imported GmbH' }));
      req.flush(noCode);
    });

    it('lets an existing company drop its code, sending null', () => {
      openExisting(customer);
      expect(codeRequired()).toBeFalse();
      expect(formField('Code').querySelector('.ui-form-field__hint')).toBeNull();

      setField('Code', '  ');

      expect(fieldErrors()).toEqual([]);
      expect(codeHint()).toBe(missingCodeHint);
      clickSave();
      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual(jasmine.objectContaining({ code: null }));
      req.flush(noCode);
    });

    it('still rejects a code shorter than two characters', () => {
      openWithoutCode();
      setField('Code', 'A');

      clickSave();

      expect(fieldErrors()).toEqual(['Code must be at least 2 characters']);
      expect(requestsTo(httpMock, `${CLIENTS_URL}/7`, 'PATCH').length).toBe(0);
    });

    it('requires the code of a new company and shows no hint there', () => {
      openNew('customer');

      expect(codeRequired()).toBeTrue();
      expect(formField('Code').querySelector('.ui-form-field__hint')).toBeNull();
    });
  });

  describe('purchase limit and open payments', () => {
    it('shows the limit, the open payments and what remains', () => {
      openExisting(customer);

      expect(input('Purchase limit').value).toBe('1000');
      expect(input('Open payments').value).toBe('€ 250,50');
      expect(input('Remaining').value).toBe('€ 749,50');
    });

    it('keeps open payments and remaining read-only', () => {
      openExisting(customer);

      expect(input('Open payments').readOnly).toBeTrue();
      expect(input('Remaining').readOnly).toBeTrue();
      expect(input('Purchase limit').readOnly).toBeFalse();
    });

    it('hides the remaining amount when no limit is set', () => {
      openExisting(apiClient({ id: 7, purchaseLimit: null, amountSpent: '80.00' }));

      expect(input('Open payments').value).toBe('€ 80,00');
      expect(formField('Remaining')).toBeUndefined();
    });

    it('shows no open payments for a company without unpaid orders', () => {
      openExisting(apiClient({ id: 7, purchaseLimit: '500.00', amountSpent: null }));

      expect(input('Open payments').value).toBe('€ 0,00');
      expect(input('Remaining').value).toBe('€ 500,00');
    });

    it('recalculates the remaining amount while the limit is edited', () => {
      openExisting(customer);

      setField('Purchase limit', '3000');
      expect(input('Remaining').value).toBe('€ 2.749,50');

      setField('Purchase limit', '200');
      expect(input('Remaining').value).toBe('€ -50,50');
    });

    it('treats an emptied limit as no limit', () => {
      openExisting(customer);

      setField('Purchase limit', '');

      expect(formField('Remaining')).toBeUndefined();
    });

    it('sends the edited limit as a decimal string and never sends the open payments', () => {
      openExisting(customer);
      setField('Purchase limit', '2500.75');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body.purchaseLimit).toBe('2500.75');
      expect(Object.keys(req.request.body)).not.toContain('amountSpent');
      req.flush(customer);
    });

    it('sends no limit as null, not as "0"', () => {
      openExisting(customer);
      setField('Purchase limit', '');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body.purchaseLimit).toBeNull();
      req.flush(customer);
    });

    it('sends a limit of 0 as no limit', () => {
      openExisting(customer);
      setField('Purchase limit', '0');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body.purchaseLimit).toBeNull();
      req.flush(customer);
    });

    it('shows an empty field for a company without a limit and keeps it unlimited on save', () => {
      openExisting(apiClient({ id: 7, purchaseLimit: null, amountSpent: '80.00' }));

      expect(input('Purchase limit').value).toBe('');
      expect(input('Purchase limit').placeholder).toBe('No limit');

      clickSave();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body.purchaseLimit).toBeNull();
      req.flush(customer);
    });

    it('rejects a negative limit with a field error and sends nothing', () => {
      openExisting(customer);

      setField('Purchase limit', '-50');

      expect(fieldErrors()).toEqual(['Purchase limit cannot be negative']);

      clickSave();

      httpMock.expectNone(request => request.method === 'PATCH');

      setField('Purchase limit', '50');
      expect(fieldErrors()).toEqual([]);
    });

    it('does not validate the limit field as touched text', () => {
      openExisting(customer);

      setField('Purchase limit', '2500');

      expect(fieldErrors()).toEqual([]);
    });
  });

  describe('leaving the page', () => {
    it('goes back to the list without asking when nothing was changed', () => {
      const confirmSpy = spyOn(window, 'confirm');
      openExisting(customer);

      backButton().click();

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/customers/list');
    });

    it('stays when unsaved changes exist and the user declines to leave', () => {
      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
      openExisting(customer);
      setField('Title', 'Changed');

      backButton().click();

      expect(confirmSpy).toHaveBeenCalledOnceWith('You have unsaved changes. Leave this page?');
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('leaves when the user agrees to discard unsaved changes', () => {
      spyOn(window, 'confirm').and.returnValue(true);
      openExisting(customer);
      toggle('Is active').click();
      fixture.detectChanges();

      backButton().click();

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/customers/list');
    });

    it('asks on a new form once something was entered', () => {
      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
      openNew('agent');
      setField('Code', 'NORD');

      backButton().click();

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('no longer asks after the changes were saved', () => {
      const confirmSpy = spyOn(window, 'confirm');
      openExisting(customer);
      setField('Title', 'Changed');
      clickSave();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush(customer);

      backButton().click();

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/customers/list');
    });

    it('still asks after a failed save', () => {
      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
      openExisting(customer);
      setField('Title', 'Changed');
      clickSave();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush('boom', { status: 500, statusText: 'Server Error' });

      backButton().click();

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('goes back to the referring admin page when one was given', () => {
      openExisting(customer, { query: { returnTo: '/admin/agents/3/edit' } });

      backButton().click();

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/agents/3/edit');
    });
  });

  describe('missing delivery address warning', () => {
    it('warns when a customer has no address at all', () => {
      openExisting(customer, { addresses: [] });

      expect(textOf(warning()?.querySelector('.notice__body')))
        .toBe('No active delivery address. Users of this customer cannot place orders until one is added.');
    });

    it('warns when the only delivery address is inactive or the active one is billing only', () => {
      openExisting(customer, { addresses: [{ ...deliveryAddress, isActive: false }, billingAddress] });

      expect(warning()).not.toBeNull();
    });

    it('does not warn when an active delivery address exists', () => {
      openExisting(customer, { addresses: [billingAddress, deliveryAddress] });

      expect(warning()).toBeNull();
    });

    it('does not warn for agents', () => {
      openExisting(agent, { routeKind: 'agent', addresses: [] });

      expect(warning()).toBeNull();
    });

    it('does not warn before the addresses arrived', () => {
      startExisting(7);
      flushCountries();
      expectRequest(httpMock, USERS_URL).flush(collection([]));
      expectRequest(httpMock, `${CLIENTS_URL}/7`).flush(customer);
      expectRequest(httpMock, ORDERS_URL).flush(collection([]));
      fixture.detectChanges();

      expect(input('Title').value).toBe('Acme Recycling');
      expect(warning()).toBeNull();

      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(collection([]));
      fixture.detectChanges();
      expect(warning()).not.toBeNull();
    });

    it('does not warn when the addresses could not be loaded', () => {
      openExisting(customer, { addresses: 'error' });

      expect(warning()).toBeNull();
    });

    it('shows a load error with Retry on the shop orders tab instead of an empty table', () => {
      openExisting(customer, { orders: 'error' });
      selectTab('Shop orders');

      expect(textOf(host.querySelector('ui-load-error .load-error__message'))).toBe('The orders could not be loaded.');

      (host.querySelector('ui-load-error .load-error__retry') as HTMLButtonElement).click();
      expectRequest(httpMock, ORDERS_URL).flush(collection([]));
      fixture.detectChanges();

      expect(host.querySelector('ui-load-error')).toBeNull();
    });

    it('shows a load error with Retry on the addresses tab instead of an empty table', () => {
      openExisting(customer, { addresses: 'error' });
      selectTab('Addresses');

      expect(textOf(host.querySelector('ui-load-error .load-error__message'))).toBe('The addresses could not be loaded.');
      expect(tableRows()).toEqual([]);

      (host.querySelector('ui-load-error .load-error__retry') as HTMLButtonElement).click();
      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(collection([deliveryAddress]));
      fixture.detectChanges();

      expect(host.querySelector('ui-load-error')).toBeNull();
      expect(tableRows().length).toBe(1);
      expect(warning()).toBeNull();
    });

    it('disappears once the company is saved as an agent', () => {
      openExisting(customer, { addresses: [] });

      toggle('Agent').click();
      fixture.detectChanges();
      clickSave();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush({ ...customer, isClientAgent: true });
      fixture.detectChanges();

      expect(warning()).toBeNull();
    });

    it('opens the address form with delivery preselected from the warning', () => {
      openExisting(customer, { addresses: [] });

      (buttonByText(warning() as HTMLElement, 'Add address') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(activeTab()).toBe('Addresses');
      expect(textOf(addressModal()?.querySelector('.modal__title'))).toBe('Add new address');
      expect(addressToggle('Delivery address').getAttribute('aria-checked')).toBe('true');
      expect(addressToggle('Billing address').getAttribute('aria-checked')).toBe('false');
      expect(addressInput('street').value).toBe('');
    });

    it('clears once a delivery address was added', async () => {
      openExisting(customer, { addresses: [] });
      (buttonByText(warning() as HTMLElement, 'Add address') as HTMLButtonElement).click();
      fixture.detectChanges();
      fillAddress({ street: 'Main Street 1', city: 'Linz', postalCode: '4020', country: 'Austria' });

      submitAddress();
      const create = expectRequest(httpMock, ADDRESSES_URL, 'POST');
      expect(create.request.body).toEqual(jasmine.objectContaining({ isDelivery: true, client: '/api/v1/clients/7' }));
      create.flush({ id: 30 });
      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(
        collection([{ ...deliveryAddress, id: 30, street: 'Main Street 1', city: 'Linz' }])
      );
      fixture.detectChanges();
      await fixture.whenStable();

      expect(warning()).toBeNull();
      expect(addressModal()).toBeNull();
      expect(tableRows()[0]).toContain('Main Street 1');
    });
  });

  describe('addresses tab', () => {
    function openAddresses(addresses: Record<string, unknown>[] = [deliveryAddress, billingAddress]): void {
      openExisting(customer, { addresses });
      selectTab('Addresses');
    }

    it('lists the addresses with their billing and delivery flags', () => {
      openAddresses();

      const cells = (index: number): string[] =>
        Array.from(host.querySelectorAll('.tabs-section tr.data-table__row')[index].querySelectorAll('td')).map(td => textOf(td));
      expect(textsOf(host, '.tabs-section th .data-table__header-text').filter(Boolean))
        .toEqual(['Id', 'Street', 'City', 'Country', 'Billing', 'Show as delivery']);
      expect(cells(0).slice(0, 6)).toEqual(['5', 'Sonnenuhrgasse 4', 'Vienna', 'Austria', 'No', 'Yes']);
      expect(cells(1).slice(0, 6)).toEqual(['6', 'Hafenstrasse 2', 'Linz', 'Austria', 'Yes', 'No']);
    });

    it('opens an empty address form from the add button', () => {
      openAddresses();

      (tabButton('Add address') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(textOf(addressModal()?.querySelector('.modal__title'))).toBe('Add new address');
      expect(addressInput('street').value).toBe('');
      expect(addressToggle('Delivery address').getAttribute('aria-checked')).toBe('false');
    });

    it('offers the loaded countries in the address form', () => {
      openAddresses();
      (tabButton('Add address') as HTMLButtonElement).click();
      fixture.detectChanges();

      (host.querySelector('app-address-modal ui-select [role="combobox"]') as HTMLElement).click();
      fixture.detectChanges();

      expect(textsOf(host, 'app-address-modal .ui-select__option')).toEqual(['Austria', 'Germany']);
    });

    it('creates the address for this company and reloads the list', async () => {
      openAddresses([deliveryAddress]);
      (tabButton('Add address') as HTMLButtonElement).click();
      fixture.detectChanges();
      fillAddress({ street: 'Hafenstrasse 2', city: 'Linz', postalCode: '4020', country: 'Germany' });
      addressToggle('Billing address').click();
      fixture.detectChanges();

      submitAddress();

      const create = expectRequest(httpMock, ADDRESSES_URL, 'POST');
      expect(create.request.headers.get('Content-Type')).toBe(JSON_LD);
      expect(create.request.body).toEqual({
        street: 'Hafenstrasse 2',
        city: 'Linz',
        postalCode: '4020',
        country: '/api/v1/countries/8',
        isBilling: true,
        isDelivery: false,
        client: '/api/v1/clients/7'
      });
      create.flush({ id: 6 });
      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(collection([deliveryAddress, billingAddress]));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(addressModal()).toBeNull();
      expect(tableRows().length).toBe(2);
      expect(tableRows()[1]).toContain('Hafenstrasse 2');
    });

    it('sends nothing while the address form is invalid', () => {
      openAddresses();
      (tabButton('Add address') as HTMLButtonElement).click();
      fixture.detectChanges();
      fillAddress({ street: 'Hafenstrasse 2' });

      submitAddress();

      expect(requestsTo(httpMock, ADDRESSES_URL).length).toBe(0);
      expect(textsOf(addressModal() as HTMLElement, '.ui-form-field__error')).toEqual(['City is required', 'Country is required']);
    });

    it('opens the chosen address for editing from the row menu', () => {
      openAddresses();

      clickRowAction(fixture, 'Sonnenuhrgasse 4', 'Edit');

      expect(textOf(addressModal()?.querySelector('.modal__title'))).toBe('Edit address');
      expect(addressInput('street').value).toBe('Sonnenuhrgasse 4');
      expect(addressInput('city').value).toBe('Vienna');
      expect(addressInput('postalCode').value).toBe('1060');
      expect(textOf(host.querySelector('app-address-modal .ui-select__value'))).toBe('Austria');
      expect(addressToggle('Delivery address').getAttribute('aria-checked')).toBe('true');
    });

    it('patches the edited address and reloads the list', async () => {
      openAddresses();
      clickRowAction(fixture, 'Sonnenuhrgasse 4', 'Edit');
      fillAddress({ city: 'Graz', postalCode: '8010', country: 'Germany' });

      submitAddress();

      const update = expectRequest(httpMock, `${ADDRESSES_URL}/5`, 'PATCH');
      expect(update.request.headers.get('Content-Type')).toBe(MERGE_PATCH);
      expect(update.request.body).toEqual({
        street: 'Sonnenuhrgasse 4',
        city: 'Graz',
        postalCode: '8010',
        country: '/api/v1/countries/8',
        isBilling: false,
        isDelivery: true
      });
      expect(requestsTo(httpMock, ADDRESSES_URL, 'POST').length).toBe(0);
      update.flush({ id: 5 });
      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(
        collection([{ ...deliveryAddress, city: 'Graz', postalCode: '8010' }, billingAddress])
      );
      fixture.detectChanges();
      await fixture.whenStable();

      expect(addressModal()).toBeNull();
      expect(tableRows()[0]).toContain('Graz');
    });

    it('removes the postal code when it is emptied on an existing address', () => {
      openAddresses();
      clickRowAction(fixture, 'Sonnenuhrgasse 4', 'Edit');
      fillAddress({ postalCode: '' });

      submitAddress();

      const update = expectRequest(httpMock, `${ADDRESSES_URL}/5`, 'PATCH');
      // Compares what goes over the wire: JSON drops keys whose value is undefined.
      const sent = JSON.parse(JSON.stringify(update.request.body));
      expect(Object.keys(sent)).toContain('postalCode');
      expect(sent.postalCode || null).toBeNull();
      update.flush({ id: 5 });
      expectRequest(httpMock, `${CLIENTS_URL}/7/addresses`).flush(collection([deliveryAddress]));
    });

    it('warns in the form that another address is the billing address', () => {
      openAddresses();
      clickRowAction(fixture, 'Sonnenuhrgasse 4', 'Edit');

      addressToggle('Billing address').click();
      fixture.detectChanges();

      expect(textOf(host.querySelector('app-address-modal .toggle-warning')))
        .toBe('"Hafenstrasse 2, Linz" is currently the billing address and will be overridden.');
    });

    it('keeps the form open and usable when saving the address fails', () => {
      openAddresses();
      clickRowAction(fixture, 'Sonnenuhrgasse 4', 'Edit');
      fillAddress({ city: 'Graz' });

      submitAddress();
      const primary = host.querySelector('app-address-modal .modal__footer .btn--primary') as HTMLButtonElement;
      expect(primary.disabled).toBeTrue();
      expectRequest(httpMock, `${ADDRESSES_URL}/5`, 'PATCH').flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(addressModal()).not.toBeNull();
      expect(addressInput('city').value).toBe('Graz');
      expect((host.querySelector('app-address-modal .modal__footer .btn--primary') as HTMLButtonElement).disabled).toBeFalse();
      expect(requestsTo(httpMock, `${CLIENTS_URL}/7/addresses`).length).toBe(0);
    });

    it('closes the form without a request on cancel', async () => {
      openAddresses();
      clickRowAction(fixture, 'Sonnenuhrgasse 4', 'Edit');
      fillAddress({ city: 'Graz' });

      (buttonByText(addressModal() as HTMLElement, 'Cancel') as HTMLButtonElement).click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(addressModal()).toBeNull();
      expect(requestsTo(httpMock, `${ADDRESSES_URL}/5`).length).toBe(0);
      expect(tableRows()[0]).toContain('Vienna');
    });

    it('deletes an address from the row menu and removes its row', () => {
      openAddresses();

      clickRowAction(fixture, 'Hafenstrasse 2', 'Delete');

      expectRequest(httpMock, `${ADDRESSES_URL}/6`, 'DELETE').flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      expect(tableRows().length).toBe(1);
      expect(tableRows()[0]).toContain('Sonnenuhrgasse 4');
    });

    it('shows the warning after the last delivery address was deleted', () => {
      openAddresses();

      clickRowAction(fixture, 'Sonnenuhrgasse 4', 'Delete');
      expectRequest(httpMock, `${ADDRESSES_URL}/5`, 'DELETE').flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();

      expect(warning()).not.toBeNull();
    });

    it('keeps the row when the API rejects the deletion', () => {
      openAddresses();

      clickRowAction(fixture, 'Hafenstrasse 2', 'Delete');
      expectRequest(httpMock, `${ADDRESSES_URL}/6`, 'DELETE').flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(tableRows().length).toBe(2);
    });
  });

  describe('managed customers of an agent', () => {
    const candidates = [
      apiClient({ id: 7, name: 'Nordic Agents', code: 'NORD' }),
      apiClient({ id: 11, name: 'Alpha Plastics', code: 'ALPHA' }),
      apiClient({ id: 13, name: 'Gamma Foils', code: 'GAMMA' }),
      apiClient({ id: 14, name: 'Delta Wrap', code: 'DELTA' })
    ];

    function openAgent(): void {
      openExisting(agent, { routeKind: 'agent' });
    }

    it('lists the customers the agent manages', () => {
      openAgent();

      selectTab('Customers');

      const cells = (index: number): string[] =>
        Array.from(host.querySelectorAll('.tabs-section tr.data-table__row')[index].querySelectorAll('td')).map(td => textOf(td));
      expect(cells(0).slice(0, 3)).toEqual(['11', 'Alpha Plastics', 'ALPHA']);
      expect(cells(1).slice(0, 3)).toEqual(['12', 'Beta Films', 'BETA']);
      expect(textOf(host.querySelector('.table-footer__info'))).toBe('Showing 1 to 2 from 2 results');
    });

    it('falls back to the linked company ids when the API sends no summaries', () => {
      openExisting(
        apiClient({ id: 7, isClientAgent: true, managedClients: ['/api/v1/clients/11', '/api/v1/clients/12'] }),
        { routeKind: 'agent' }
      );

      selectTab('Customers');

      expect(tableRows().length).toBe(2);
      expect(tableRows()[0]).toContain('Client #11');
      expect(tableRows()[1]).toContain('Client #12');
    });

    it('shows an empty state for an agent without customers', () => {
      openExisting(apiClient({ id: 7, isClientAgent: true, managedClientSummaries: [] }), { routeKind: 'agent' });

      selectTab('Customers');

      expect(textOf(host.querySelector('.tabs-section .data-table__cell--empty'))).toBe('No customers assigned');
    });

    it('has no customers tab for a customer', () => {
      openExisting(customer);

      expect(tabLabels()).not.toContain('Customers');
    });

    it('looks up customers for the picker, never agents', fakeAsync(() => {
      openAgent();
      selectTab('Customers');

      (tabButton('Add customer') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(textOf((picker() as HTMLElement).querySelector('.ui-modal__title'))).toBe('Add customers');
      expect(textOf((picker() as HTMLElement).querySelector('.user-modal__loading'))).toBe('Loading customers...');
      tick(300);

      const lookups = customerLookups();
      expect(lookups.length).toBe(1);
      expect(queryOf(lookups[0])).toEqual({
        page: '1',
        itemsPerPage: '50',
        isClientAgent: 'false',
        'order[name]': 'asc'
      });
      lookups[0].flush(collection(candidates));
      fixture.detectChanges();
    }));

    it('offers only companies that are not managed yet and not the agent itself', fakeAsync(() => {
      openAgent();

      openCustomerPicker(candidates);

      expect(pickerItems()).toEqual(['Gamma Foils', 'Delta Wrap']);
    }));

    it('says so when no customer is left to add', fakeAsync(() => {
      openAgent();

      openCustomerPicker([candidates[0], candidates[1]]);

      expect(pickerItems()).toEqual([]);
      expect(textOf((picker() as HTMLElement).querySelector('.user-modal__empty'))).toBe('No customers available to add');
    }));

    it('searches by name after a pause in typing', fakeAsync(() => {
      openAgent();
      openCustomerPicker(candidates);
      const search = (picker() as HTMLElement).querySelector('input') as HTMLInputElement;

      typeInto(fixture, search, 'ga');
      tick(100);
      typeInto(fixture, search, ' gamma ');
      tick(299);
      expect(customerLookups().length).toBe(0);
      tick(1);

      const lookups = customerLookups();
      expect(lookups.length).toBe(1);
      expect(queryOf(lookups[0])).toEqual({
        page: '1',
        itemsPerPage: '50',
        isClientAgent: 'false',
        'order[name]': 'asc',
        name: 'gamma'
      });
      lookups[0].flush(collection([candidates[2]]));
      fixture.detectChanges();

      expect(pickerItems()).toEqual(['Gamma Foils']);
    }));

    it('adds a customer by patching the full list of managed companies', fakeAsync(() => {
      openAgent();
      openCustomerPicker(candidates);

      pickerButton('Gamma Foils').click();
      fixture.detectChanges();

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.headers.get('Content-Type')).toBe(MERGE_PATCH);
      expect(req.request.body).toEqual({
        managedClients: ['/api/v1/clients/11', '/api/v1/clients/12', '/api/v1/clients/13']
      });
      req.flush(agent);
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Customers updated');
      expect(tableRows().length).toBe(3);
      expect(tableRows()[2]).toContain('Gamma Foils');
      expect(pickerItems()).toEqual(['Delta Wrap']);
    }));

    it('removes a customer from the row menu by patching the remaining companies', () => {
      openAgent();
      selectTab('Customers');

      clickRowAction(fixture, 'Alpha Plastics', 'Remove');

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual({ managedClients: ['/api/v1/clients/12'] });
      req.flush(agent);
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Customers updated');
      expect(tableRows().length).toBe(1);
      expect(tableRows()[0]).toContain('Beta Films');
    });

    it('sends an empty list when the last customer is removed', () => {
      openExisting(
        apiClient({ id: 7, isClientAgent: true, managedClientSummaries: [{ id: 11, name: 'Alpha Plastics', code: 'ALPHA' }] }),
        { routeKind: 'agent' }
      );
      selectTab('Customers');

      clickRowAction(fixture, 'Alpha Plastics', 'Remove');

      const req = expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH');
      expect(req.request.body).toEqual({ managedClients: [] });
      req.flush(agent);
    });

    it('reports a failed assignment', fakeAsync(() => {
      openAgent();
      openCustomerPicker(candidates);

      pickerButton('Gamma Foils').click();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to update customers');
      expect(toast.success).not.toHaveBeenCalled();
    }));

    it('does not keep a customer in the table when the assignment failed', fakeAsync(() => {
      openAgent();
      openCustomerPicker(candidates);

      pickerButton('Gamma Foils').click();
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(tableRows().length).toBe(2);
      expect(tableRows().join(' ')).not.toContain('Gamma Foils');
    }));

    it('puts a customer back in the table when removing it failed', () => {
      openAgent();
      selectTab('Customers');
      const before = tableRows();

      clickRowAction(fixture, 'Alpha Plastics', 'Remove');
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(tableRows()).toEqual(before);
      expect(toast.error).toHaveBeenCalledOnceWith('Failed to update customers');
    });

    it('does not mark the company form as changed when customers are assigned', () => {
      const confirmSpy = spyOn(window, 'confirm');
      openAgent();
      selectTab('Customers');
      clickRowAction(fixture, 'Alpha Plastics', 'Remove');
      expectRequest(httpMock, `${CLIENTS_URL}/7`, 'PATCH').flush(agent);

      backButton().click();

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/agents/list');
    });

    it('opens a managed customer with a way back to the agent', () => {
      openAgent();
      selectTab('Customers');

      clickRowAction(fixture, 'Beta Films', 'Edit');

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/customers/12/edit'], {
        queryParams: { returnTo: '/admin/agents/7/edit' }
      });
    });

    it('asks before opening a managed customer while the agent has unsaved changes', () => {
      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
      openAgent();
      setField('Title', 'Changed');
      selectTab('Customers');

      clickRowAction(fixture, 'Beta Films', 'Edit');

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('users tab', () => {
    const users = [
      { id: 21, firstName: 'Ana', lastName: 'Kovac', email: 'ana@acme.test', roles: ['ROLE_CLIENT_ADMIN'], isActive: true },
      { id: 22, firstName: '', lastName: '', email: 'finance@acme.test', roles: ['ROLE_FINANCE'], isActive: false }
    ];

    it('lists the users of the company with role and status', () => {
      openExisting(customer, { users });

      const cells = (index: number): string[] =>
        Array.from(host.querySelectorAll('.tabs-section tr.data-table__row')[index].querySelectorAll('td')).map(td => textOf(td));
      expect(cells(0).slice(0, 5)).toEqual(['21', 'Ana Kovac', 'ana@acme.test', 'Client Admin', 'Active']);
      expect(cells(1).slice(0, 5)).toEqual(['22', 'finance@acme.test', 'finance@acme.test', 'Finance', 'Inactive']);
    });

    it('shows an empty state for a company without users', () => {
      openExisting(customer);

      expect(textOf(host.querySelector('.tabs-section .data-table__cell--empty'))).toBe('No users assigned');
    });

    it('starts a new user for this company and returns here afterwards', () => {
      openExisting(customer);

      (tabButton('Create user') as HTMLButtonElement).click();

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/users/new'], {
        queryParams: { clientId: '7', returnTo: '/admin/customers/7/edit' }
      });
    });

    it('does not offer to create a user before the company exists', () => {
      openNew('customer');

      expect(tabButton('Create user')).toBeUndefined();
    });

    it('assigns an unassigned user to the company', () => {
      openExisting(customer, { users });

      (tabButton('Add user') as HTMLButtonElement).click();
      fixture.detectChanges();
      const lookup = expectRequest(httpMock, USERS_URL);
      expect(queryOf(lookup)).toEqual({ page: '1', itemsPerPage: '200', hasClient: 'false' });
      lookup.flush(collection([
        { id: 30, firstName: 'Ben', lastName: 'Free', email: 'ben@free.test', roles: ['ROLE_CLIENT'] },
        { id: 21, firstName: 'Ana', lastName: 'Kovac', email: 'ana@acme.test', roles: ['ROLE_CLIENT_ADMIN'] }
      ]));
      fixture.detectChanges();
      expect(pickerItems()).toEqual(['Ben Free']);

      pickerButton('Ben Free').click();

      const req = expectRequest(httpMock, `${USERS_URL}/30`, 'PATCH');
      expect(req.request.headers.get('Content-Type')).toBe(MERGE_PATCH);
      expect(req.request.body).toEqual({ client: '/api/v1/clients/7' });
      req.flush({ id: 30 });
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Ben Free assigned to client');
      expect(tableRows().length).toBe(3);
      expect(tableRows()[2]).toContain('Ben Free');
      expect(pickerItems()).toEqual([]);
    });

    it('reports a failed assignment and leaves the user unassigned', () => {
      openExisting(customer, { users });
      (tabButton('Add user') as HTMLButtonElement).click();
      fixture.detectChanges();
      expectRequest(httpMock, USERS_URL).flush(collection([
        { id: 30, firstName: 'Ben', lastName: 'Free', email: 'ben@free.test', roles: ['ROLE_CLIENT'] }
      ]));
      fixture.detectChanges();

      pickerButton('Ben Free').click();
      expectRequest(httpMock, `${USERS_URL}/30`, 'PATCH').flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to assign user');
      expect(tableRows().length).toBe(2);
      expect(pickerItems()).toEqual(['Ben Free']);
    });

    it('removes a user from the company through the row menu', () => {
      openExisting(customer, { users });

      clickRowAction(fixture, 'Ana Kovac', 'Remove from client');

      const req = expectRequest(httpMock, `${USERS_URL}/21`, 'PATCH');
      expect(req.request.body).toEqual({ client: null });
      req.flush({ id: 21 });
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('User removed from client');
      expect(tableRows().length).toBe(1);
      expect(tableRows()[0]).toContain('finance@acme.test');
    });

    it('opens the user form from the row menu', () => {
      openExisting(customer, { users });

      clickRowAction(fixture, 'Ana Kovac', 'Edit');

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/users', 21, 'edit']);
    });
  });

  describe('shop orders tab', () => {
    const order = {
      id: 501,
      orderNumber: 'ORD-2026-0501',
      createdAt: '2026-03-05T12:00:00+00:00',
      isDraft: false,
      status: 'waiting_for_payment',
      totalQuantity: 4,
      totalAmount: 1234.5,
      user: { firstName: 'Ana', lastName: 'Kovac', email: 'ana@acme.test' }
    };

    it('lists the orders of the company', () => {
      openExisting(customer, { orders: [order] });

      selectTab('Shop orders');

      const cells = Array.from(host.querySelectorAll('.tabs-section tr.data-table__row')[0].querySelectorAll('td')).map(td => textOf(td));
      expect(cells[0]).toBe('501');
      expect(cells[1]).toBe('05 Mar 2026');
      expect(cells[2]).toBe('ORD-2026-0501');
      expect(cells[3]).toContain('Ana Kovac');
      expect(cells[4]).toBe('4');
      expect(cells[5]).toBe('1.234,50 €');
      expect(cells[6]).toBe('Waiting for payment');
    });

    it('requests the chosen page of orders for the same company', () => {
      openExisting(customer, { orders: [order], ordersTotal: 65 });
      selectTab('Shop orders');
      expect(textOf(host.querySelector('.table-footer__info'))).toBe('Showing 1 to 30 from 65 results');

      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '2') as HTMLButtonElement).click();
      fixture.detectChanges();

      const req = expectRequest(httpMock, ORDERS_URL);
      expect(queryOf(req)).toEqual({
        page: '2',
        itemsPerPage: '30',
        'order[createdAt]': 'desc',
        'client.id': '7'
      });
      req.flush(collection([order], 65));
      fixture.detectChanges();

      expect(textOf(host.querySelector('.table-footer__info'))).toBe('Showing 31 to 60 from 65 results');
    });

    it('opens the order from the row menu', () => {
      openExisting(customer, { orders: [order] });
      selectTab('Shop orders');

      clickRowAction(fixture, 'ORD-2026-0501', 'View');

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/shop-orders', 501, 'edit']);
    });
  });
});
