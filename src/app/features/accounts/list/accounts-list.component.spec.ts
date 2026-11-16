import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Route, Router, provideRouter } from '@angular/router';

import { LoggerService } from '@core/services/logger.service';
import { AlertService } from '@services/alert.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { routes } from '../../../app.routes';
import {
  CLIENTS_URL,
  RouteStub,
  apiClient,
  buttonByText,
  clickRowAction,
  collection,
  loggerStub,
  queryOf,
  textOf,
  textsOf,
  typeInto
} from '../accounts.testing';
import { AccountsListComponent } from './accounts-list.component';

describe('AccountsListComponent', () => {
  let fixture: ComponentFixture<AccountsListComponent>;
  let host: HTMLElement;
  let httpMock: HttpTestingController;
  let router: Router;
  let route: RouteStub;
  let confirm: jasmine.Spy;
  let toastError: jasmine.Spy;

  const acme = apiClient({ id: 7, name: 'Acme Recycling', code: 'ACME', purchaseLimit: '1500.00', amountSpent: '250.50' });
  const borealis = apiClient({ id: 8, name: 'Borealis', code: 'BOR', email: null, vatNumber: null, isActive: false });

  /** Pending page requests of the table (30 per page); cancelled ones are consumed and dropped. */
  function listRequests(): TestRequest[] {
    return httpMock
      .match(req => req.url === CLIENTS_URL && req.method === 'GET' && req.params.get('itemsPerPage') === '30')
      .filter(req => !req.cancelled);
  }

  function listRequest(): TestRequest {
    const pending = listRequests();
    expect(pending.length).withContext('pending list requests').toBe(1);
    return pending[0];
  }

  /** Pending requests of the "missing delivery address" counter (1 per page). */
  function countRequests(): TestRequest[] {
    return httpMock.match(req => req.url === CLIENTS_URL && req.method === 'GET' && req.params.get('itemsPerPage') === '1');
  }

  function respond(req: TestRequest, clients: Record<string, unknown>[], totalItems = clients.length): void {
    req.flush(collection(clients, totalItems));
    fixture.detectChanges();
  }

  function create(kind: 'customer' | 'agent' = 'customer'): void {
    route.setData({ kind });
    fixture = TestBed.createComponent(AccountsListComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
  }

  /** Creates the list and answers the initial requests. */
  function createLoaded(
    kind: 'customer' | 'agent',
    clients: Record<string, unknown>[],
    options: { totalItems?: number; missingAddress?: number } = {}
  ): void {
    create(kind);
    countRequests().forEach(req => req.flush(collection([], options.missingAddress ?? 0)));
    respond(listRequest(), clients, options.totalItems ?? clients.length);
  }

  function headers(): string[] {
    return textsOf(host, 'th .data-table__header-text').filter(label => label !== '');
  }

  function rows(): string[] {
    return textsOf(host, 'tr.data-table__row');
  }

  function clickHeader(label: string): void {
    const cell = Array.from(host.querySelectorAll<HTMLElement>('th')).find(th => textOf(th) === label) as HTMLElement;
    cell.click();
    fixture.detectChanges();
  }

  function addressFilter(): HTMLSelectElement | null {
    return host.querySelector('select.filter-select');
  }

  beforeEach(() => {
    localStorage.clear();
    route = new RouteStub({ kind: 'customer' });
    TestBed.configureTestingModule({
      imports: [AccountsListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: LoggerService, useValue: loggerStub() }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    confirm = spyOn(TestBed.inject(AlertService), 'confirm');
    toastError = spyOn(TestBed.inject(ToastService), 'error').and.returnValue('toast-id');
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('route configuration', () => {
    const adminRoutes = routes.find(r => r.path === 'admin')?.children ?? [];
    const adminRoute = (path: string): Route => adminRoutes.find(r => r.path === path) as Route;

    it('serves customers and agents from the same component with a different kind', async () => {
      const customers = adminRoute('customers/list');
      const agents = adminRoute('agents/list');

      expect(customers.data).toEqual({ kind: 'customer' });
      expect(agents.data).toEqual({ kind: 'agent' });
      expect(await customers.loadComponent?.()).toBe(AccountsListComponent);
      expect(await agents.loadComponent?.()).toBe(AccountsListComponent);
    });

    it('redirects the legacy clients list to the customers list', () => {
      expect(adminRoute('clients/list').redirectTo).toBe('customers/list');
      expect(adminRoute('clients').redirectTo).toBe('customers/list');
    });
  });

  describe('customers section', () => {
    it('labels the page for customers', () => {
      createLoaded('customer', [acme]);

      expect(textOf(host.querySelector('.list-header__title'))).toBe('All customers');
      expect(textOf(host.querySelector('.ui-breadcrumbs__current'))).toBe('Customers');
      expect(buttonByText(host.querySelector('ui-list-header') as HTMLElement, 'Add customer')).toBeTruthy();
      expect(textOf(host.querySelector('.mobile-footer__btn--primary'))).toBe('Add customer');
    });

    it('requests the first page of non-agent companies, newest first', () => {
      create('customer');
      countRequests().forEach(req => req.flush(collection([])));

      const req = listRequest();
      expect(queryOf(req)).toEqual({
        page: '1',
        itemsPerPage: '30',
        isClientAgent: 'false',
        'order[id]': 'desc'
      });
      respond(req, []);
    });

    it('asks the API how many customers have no active delivery address', () => {
      create('customer');

      const counters = countRequests();
      expect(counters.length).toBe(1);
      expect(queryOf(counters[0])).toEqual({
        page: '1',
        itemsPerPage: '1',
        isClientAgent: 'false',
        hasActiveDeliveryAddress: 'false'
      });
      counters[0].flush(collection([], 0));
      respond(listRequest(), []);
    });

    it('opens the customer form from the add button', () => {
      createLoaded('customer', [acme]);

      (buttonByText(host.querySelector('ui-list-header') as HTMLElement, 'Add customer') as HTMLButtonElement).click();

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/customers', 'new']);
    });

    it('opens the customer detail page from the row menu', () => {
      createLoaded('customer', [acme, borealis]);

      clickRowAction(fixture, 'Borealis', 'Edit');

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/customers', 8, 'edit']);
    });
  });

  describe('agents section', () => {
    it('labels the page for agents', () => {
      createLoaded('agent', [apiClient({ isClientAgent: true })]);

      expect(textOf(host.querySelector('.list-header__title'))).toBe('All agents');
      expect(textOf(host.querySelector('.ui-breadcrumbs__current'))).toBe('Agents');
      expect(buttonByText(host.querySelector('ui-list-header') as HTMLElement, 'Add agent')).toBeTruthy();
      expect(textOf(host.querySelector('.mobile-footer__btn--primary'))).toBe('Add agent');
    });

    it('requests agent companies only and skips the delivery address counter', () => {
      create('agent');

      expect(countRequests().length).toBe(0);
      const req = listRequest();
      expect(queryOf(req)).toEqual({
        page: '1',
        itemsPerPage: '30',
        isClientAgent: 'true',
        'order[id]': 'desc'
      });
      respond(req, []);
    });

    it('shows how many customers each agent manages', () => {
      createLoaded('agent', [apiClient({ id: 20, name: 'Nordic Agents', isClientAgent: true, managedClientCount: 4 })]);

      expect(headers()).toContain('Customers');
      const cells = textsOf(host, 'tr.data-table__row td');
      expect(cells[headers().indexOf('Customers')]).toBe('4');
    });

    it('offers no delivery address filter, notice or badge', () => {
      createLoaded('agent', [apiClient({ id: 20, isClientAgent: true, hasActiveDeliveryAddress: false })]);

      expect(addressFilter()).toBeNull();
      expect(host.querySelector('.notice')).toBeNull();
      expect(rows()[0]).not.toContain('No delivery address');
    });

    it('uses the agents routes for add and edit', () => {
      createLoaded('agent', [apiClient({ id: 20, name: 'Nordic Agents', isClientAgent: true })]);

      (buttonByText(host.querySelector('ui-list-header') as HTMLElement, 'Add agent') as HTMLButtonElement).click();
      clickRowAction(fixture, 'Nordic Agents', 'Edit');

      expect((router.navigate as jasmine.Spy).calls.allArgs()).toEqual([
        [['/admin/agents', 'new']],
        [['/admin/agents', 20, 'edit']]
      ]);
    });
  });

  describe('switching between the sections', () => {
    it('reloads as an agents list when the route data changes', fakeAsync(() => {
      createLoaded('customer', [acme], { totalItems: 65, missingAddress: 2 });
      (buttonByText(host, 'Show them') as HTMLButtonElement).click();
      respond(listRequest(), [acme], 65);
      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '2') as HTMLButtonElement).click();
      respond(listRequest(), [acme], 65);

      route.setData({ kind: 'agent' });
      fixture.detectChanges();

      expect(countRequests().length).toBe(0);
      const req = listRequest();
      expect(queryOf(req)).toEqual({
        page: '1',
        itemsPerPage: '30',
        isClientAgent: 'true',
        'order[id]': 'desc'
      });
      respond(req, [apiClient({ id: 20, name: 'Nordic Agents', isClientAgent: true })]);
      tick();

      expect(textOf(host.querySelector('.list-header__title'))).toBe('All agents');
      expect(headers()).toContain('Customers');
      expect(host.querySelector('.notice')).toBeNull();
    }));

    it('adds the delivery address tools again when returning to customers', () => {
      createLoaded('agent', [apiClient({ id: 20, isClientAgent: true })]);

      route.setData({ kind: 'customer' });
      fixture.detectChanges();
      countRequests().forEach(req => req.flush(collection([], 1)));
      respond(listRequest(), [acme]);

      expect(textOf(host.querySelector('.list-header__title'))).toBe('All customers');
      expect(headers()).not.toContain('Customers');
      expect(addressFilter()).not.toBeNull();
      expect(textOf(host.querySelector('.notice__body'))).toContain('1 customer has no active delivery address.');
    });
  });

  describe('loading and rendering', () => {
    it('shows a loading text until the first page arrives', () => {
      create('customer');

      expect(textOf(host.querySelector('.table-container'))).toBe('Loading customers...');

      countRequests().forEach(req => req.flush(collection([])));
      respond(listRequest(), [acme]);

      expect(textOf(host.querySelector('.table-container'))).not.toContain('Loading');
    });

    it('renders one row per company with status and money columns', () => {
      createLoaded('customer', [acme, borealis]);

      expect(headers()).toEqual(['Id', 'Code', 'VAT Number', 'Name', 'Email', 'Status', 'Purchase limit', 'Open payments']);
      const first = Array.from(host.querySelectorAll('tr.data-table__row')[0].querySelectorAll('td')).map(td => textOf(td));
      expect(first.slice(0, 8)).toEqual([
        '7', 'ACME', 'ATU12345678', 'Acme Recycling', 'office@acme.test', 'Active', '1.500,00', '250,50'
      ]);
      const second = Array.from(host.querySelectorAll('tr.data-table__row')[1].querySelectorAll('td')).map(td => textOf(td));
      expect(second.slice(0, 8)).toEqual(['8', 'BOR', '', 'Borealis', '', 'Inactive', '', '']);
      expect(textOf(host.querySelector('.table-footer__info'))).toBe('Showing 1 to 2 from 2 results');
    });

    it('shows an empty state when the API returns no companies', () => {
      createLoaded('customer', []);

      expect(textOf(host.querySelector('.empty-state'))).toBe('No customers found');
      expect(host.querySelector('ui-data-table')).toBeNull();
      expect(textOf(host.querySelector('.table-footer__info'))).toBe('');
    });

    it('names agents in the empty state of the agents list', () => {
      createLoaded('agent', []);

      expect(textOf(host.querySelector('.empty-state'))).toBe('No agents found');
    });

    it('stops loading and shows a load error with Retry when the request fails', () => {
      createLoaded('customer', [acme], { totalItems: 65 });

      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '2') as HTMLButtonElement).click();
      listRequest().flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(fixture.componentInstance.isLoading()).toBeFalse();
      expect(host.querySelectorAll('tbody tr:not(.data-table__row--empty)').length).toBe(0);
      expect(textOf(host.querySelector('ui-load-error .load-error__message'))).toBe('The companies could not be loaded.');
      expect(host.querySelector('.empty-state')).toBeNull();
      expect(textOf(host.querySelector('.table-container'))).not.toContain('Loading');

      (host.querySelector('ui-load-error .load-error__retry') as HTMLButtonElement).click();
      const retry = listRequest();
      expect(retry.request.params.get('page')).toBe('2');
      respond(retry, [acme]);

      expect(host.querySelector('ui-load-error')).toBeNull();
    });

    it('reloads the page and the counter on refresh', () => {
      createLoaded('customer', [acme], { missingAddress: 1 });

      const refresh = host.querySelectorAll<HTMLButtonElement>('ui-list-header .btn--icon')[0];
      refresh.click();
      fixture.detectChanges();

      const counters = countRequests();
      expect(counters.length).toBe(1);
      counters[0].flush(collection([], 4));
      respond(listRequest(), [acme, borealis]);

      expect(rows().length).toBe(2);
      expect(textOf(host.querySelector('.notice__body'))).toContain('4 customers have no active delivery address.');
    });
  });

  describe('missing delivery address', () => {
    it('announces how many customers cannot order', () => {
      createLoaded('customer', [acme], { missingAddress: 3 });

      expect(textOf(host.querySelector('.notice__body')))
        .toBe('3 customers have no active delivery address. Their users cannot place orders until one is added.');
    });

    it('uses the singular for a single customer', () => {
      createLoaded('customer', [acme], { missingAddress: 1 });

      expect(textOf(host.querySelector('.notice__body'))).toContain('1 customer has no active delivery address.');
    });

    it('shows no notice when every customer has a delivery address', () => {
      createLoaded('customer', [acme], { missingAddress: 0 });

      expect(host.querySelector('.notice')).toBeNull();
    });

    it('filters the list from the notice and then hides the notice', fakeAsync(() => {
      createLoaded('customer', [acme, borealis], { missingAddress: 1 });

      (buttonByText(host, 'Show them') as HTMLButtonElement).click();
      fixture.detectChanges();

      const req = listRequest();
      expect(queryOf(req)).toEqual({
        page: '1',
        itemsPerPage: '30',
        isClientAgent: 'false',
        hasActiveDeliveryAddress: 'false',
        'order[id]': 'desc'
      });
      respond(req, [borealis]);
      tick();
      fixture.detectChanges();

      expect(host.querySelector('.notice')).toBeNull();
      expect((addressFilter() as HTMLSelectElement).value).toBe('missing-address');
      expect(rows().length).toBe(1);
    }));

    it('filters from the select and removes the filter when set back to all customers', fakeAsync(() => {
      createLoaded('customer', [acme, borealis], { missingAddress: 1 });
      tick();
      fixture.detectChanges();
      const select = addressFilter() as HTMLSelectElement;
      expect(Array.from(select.options).map(o => textOf(o))).toEqual(['All customers', 'Missing delivery address']);
      expect(select.value).toBe('all');

      select.value = 'missing-address';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      const filtered = listRequest();
      expect(filtered.request.params.get('hasActiveDeliveryAddress')).toBe('false');
      respond(filtered, [borealis]);

      select.value = 'all';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      const unfiltered = listRequest();
      expect(unfiltered.request.params.has('hasActiveDeliveryAddress')).toBeFalse();
      respond(unfiltered, [acme, borealis]);
      tick();
    }));

    it('returns to the first page when the filter changes', fakeAsync(() => {
      createLoaded('customer', [acme], { totalItems: 65, missingAddress: 1 });
      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '2') as HTMLButtonElement).click();
      respond(listRequest(), [acme], 65);

      (buttonByText(host, 'Show them') as HTMLButtonElement).click();

      const req = listRequest();
      expect(req.request.params.get('page')).toBe('1');
      respond(req, [acme], 1);
      tick();
    }));

    it('flags only the customers the API reports without an active delivery address', () => {
      createLoaded('customer', [
        apiClient({ id: 1, name: 'Without address', hasActiveDeliveryAddress: false }),
        apiClient({ id: 2, name: 'With address', hasActiveDeliveryAddress: true }),
        apiClient({ id: 3, name: 'Unknown' })
      ]);

      const [without, withAddress, unknown] = rows();
      expect(without).toContain('No delivery address');
      expect(withAddress).not.toContain('No delivery address');
      expect(unknown).not.toContain('No delivery address');
    });
  });

  describe('pagination', () => {
    it('requests the chosen page and reports the visible range', () => {
      createLoaded('customer', [acme], { totalItems: 65 });
      expect(textOf(host.querySelector('.table-footer__info'))).toBe('Showing 1 to 30 from 65 results');

      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '3') as HTMLButtonElement).click();
      fixture.detectChanges();

      const req = listRequest();
      expect(req.request.params.get('page')).toBe('3');
      expect(req.request.params.get('itemsPerPage')).toBe('30');
      respond(req, [borealis], 65);

      expect(textOf(host.querySelector('.table-footer__info'))).toBe('Showing 61 to 65 from 65 results');
    });

    it('offers no pager when everything fits on one page', () => {
      createLoaded('customer', [acme, borealis], { totalItems: 30 });

      expect(host.querySelector('ui-pagination')).toBeNull();
    });
  });

  describe('sorting', () => {
    it('sorts by a column ascending, then descending, then back to newest first', () => {
      createLoaded('customer', [acme, borealis]);

      clickHeader('Name');
      const ascending = listRequest();
      expect(ascending.request.params.get('order[name]')).toBe('asc');
      expect(ascending.request.params.has('order[id]')).toBeFalse();
      respond(ascending, [acme, borealis]);

      clickHeader('Name');
      const descending = listRequest();
      expect(descending.request.params.get('order[name]')).toBe('desc');
      respond(descending, [borealis, acme]);

      clickHeader('Name');
      const cleared = listRequest();
      expect(cleared.request.params.has('order[name]')).toBeFalse();
      expect(cleared.request.params.get('order[id]')).toBe('desc');
      respond(cleared, [acme, borealis]);
    });

    it('sorts the Status column by the isActive flag', () => {
      createLoaded('customer', [acme, borealis]);

      clickHeader('Status');
      const request = listRequest();

      expect(request.request.params.get('order[isActive]')).toBe('asc');
      expect(request.request.params.has('order[status]')).toBeFalse();
      respond(request, [acme, borealis]);
    });

    it('returns to the first page when the sort changes', () => {
      createLoaded('customer', [acme], { totalItems: 65 });
      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '2') as HTMLButtonElement).click();
      respond(listRequest(), [acme], 65);

      clickHeader('Code');

      const req = listRequest();
      expect(req.request.params.get('page')).toBe('1');
      expect(req.request.params.get('order[code]')).toBe('asc');
      respond(req, [acme], 65);
    });

    it('abandons the request in flight when a newer one starts', () => {
      createLoaded('customer', [acme, borealis], { totalItems: 65 });

      clickHeader('Name');
      const stale = httpMock.match(req => req.url === CLIENTS_URL && req.params.get('page') === '1')[0];
      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '2') as HTMLButtonElement).click();

      expect(stale.cancelled).toBeTrue();
      const current = listRequest();
      expect(current.request.params.get('page')).toBe('2');
      respond(current, [borealis], 65);
      expect(rows().length).toBe(1);
      expect(rows()[0]).toContain('Borealis');
    });
  });

  describe('search', () => {
    function search(value: string): void {
      typeInto(fixture, host.querySelector('.search-input__field') as HTMLInputElement, value);
    }

    it('waits for a pause in typing, then searches from the first page', fakeAsync(() => {
      createLoaded('customer', [acme], { totalItems: 65 });
      (buttonByText(host.querySelector('ui-pagination') as HTMLElement, '2') as HTMLButtonElement).click();
      respond(listRequest(), [acme], 65);

      search('ac');
      tick(200);
      search('  acme ');
      tick(299);
      expect(listRequests().length).toBe(0);

      tick(1);
      const req = listRequest();
      expect(queryOf(req)).toEqual({
        page: '1',
        itemsPerPage: '30',
        isClientAgent: 'false',
        search: 'acme',
        'order[id]': 'desc'
      });
      respond(req, [acme], 1);
    }));

    it('keeps the search term when sorting and drops it when the box is cleared', fakeAsync(() => {
      createLoaded('customer', [acme, borealis]);
      search('bor');
      tick(300);
      respond(listRequest(), [borealis]);

      clickHeader('Name');
      const sorted = listRequest();
      expect(sorted.request.params.get('search')).toBe('bor');
      respond(sorted, [borealis]);

      search('');
      tick(300);
      const cleared = listRequest();
      expect(cleared.request.params.has('search')).toBeFalse();
      respond(cleared, [acme, borealis]);
    }));

    it('searches within the current section only', fakeAsync(() => {
      createLoaded('agent', []);

      search('nordic');
      tick(300);

      const req = listRequest();
      expect(req.request.params.get('isClientAgent')).toBe('true');
      expect(req.request.params.get('search')).toBe('nordic');
      respond(req, []);
    }));
  });

  describe('column visibility', () => {
    function toggleColumn(label: string): void {
      if (!host.querySelector('.column-selector__dropdown')) {
        (host.querySelector('.column-selector__trigger') as HTMLButtonElement).click();
        fixture.detectChanges();
      }
      const item = Array.from(host.querySelectorAll<HTMLElement>('.column-selector__item'))
        .find(el => textOf(el) === label) as HTMLElement;
      (item.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
      fixture.detectChanges();
    }

    it('hides a column chosen in the selector and remembers the choice', () => {
      createLoaded('customer', [acme]);

      toggleColumn('VAT Number');

      expect(headers()).toEqual(['Id', 'Code', 'Name', 'Email', 'Status', 'Purchase limit', 'Open payments']);
      const stored = JSON.parse(localStorage.getItem('table-columns-clients') as string);
      expect(stored['vatNumber']).toBeFalse();
      expect(stored['name']).toBeTrue();
    });

    it('shows a hidden column again', () => {
      createLoaded('customer', [acme]);

      toggleColumn('Email');
      toggleColumn('Email');

      expect(headers()).toContain('Email');
      expect(JSON.parse(localStorage.getItem('table-columns-clients') as string)['email']).toBeTrue();
    });

    it('applies the stored choice of the customers list on load', () => {
      localStorage.setItem('table-columns-clients', JSON.stringify({ email: false, amountSpent: false }));

      createLoaded('customer', [acme]);

      expect(headers()).toEqual(['Id', 'Code', 'VAT Number', 'Name', 'Status', 'Purchase limit']);
    });

    it('keeps the row menu when optional columns are hidden', () => {
      localStorage.setItem('table-columns-clients', JSON.stringify({
        code: false, vatNumber: false, email: false, status: false, purchaseLimit: false, amountSpent: false
      }));

      createLoaded('customer', [acme]);

      expect(headers()).toEqual(['Id', 'Name']);
      expect(host.querySelector('tr.data-table__row .actions-trigger')).not.toBeNull();
    });

    it('stores the agents list separately from the customers list', () => {
      localStorage.setItem('table-columns-clients', JSON.stringify({ email: false }));
      createLoaded('agent', [apiClient({ id: 20, isClientAgent: true })]);
      expect(headers()).toContain('Email');

      toggleColumn('Customers');

      expect(headers()).not.toContain('Customers');
      expect(JSON.parse(localStorage.getItem('table-columns-agents') as string)['managedClientCount']).toBeFalse();
      expect(JSON.parse(localStorage.getItem('table-columns-clients') as string)).toEqual({ email: false });
    });

    it('does not let the Id and Name columns be hidden', () => {
      createLoaded('customer', [acme]);
      (host.querySelector('.column-selector__trigger') as HTMLButtonElement).click();
      fixture.detectChanges();

      const locked = Array.from(host.querySelectorAll<HTMLElement>('.column-selector__item'))
        .filter(el => (el.querySelector('input') as HTMLInputElement).disabled)
        .map(el => textOf(el));

      expect(locked).toEqual(['Id', 'Name']);
    });
  });

  describe('delete', () => {
    it('asks for confirmation naming the company', fakeAsync(() => {
      confirm.and.resolveTo(false);
      createLoaded('customer', [acme, borealis]);

      clickRowAction(fixture, 'Borealis', 'Delete');
      tick();

      expect(confirm).toHaveBeenCalledOnceWith('Are you sure you want to delete "Borealis"?', 'Delete');
    }));

    it('sends nothing when the confirmation is declined', fakeAsync(() => {
      confirm.and.resolveTo(false);
      createLoaded('customer', [acme, borealis]);

      clickRowAction(fixture, 'Borealis', 'Delete');
      tick();
      fixture.detectChanges();

      httpMock.expectNone(`${CLIENTS_URL}/8`);
      expect(listRequests().length).toBe(0);
      expect(rows().length).toBe(2);
    }));

    it('deletes the company and reloads the current page once confirmed', fakeAsync(() => {
      confirm.and.resolveTo(true);
      createLoaded('customer', [acme, borealis]);

      clickRowAction(fixture, 'Borealis', 'Delete');
      tick();

      const req = httpMock.expectOne(`${CLIENTS_URL}/8`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });

      const reload = listRequest();
      expect(reload.request.params.get('page')).toBe('1');
      respond(reload, [acme]);
      expect(rows().length).toBe(1);
      expect(rows()[0]).toContain('Acme Recycling');
    }));

    it('keeps the row and does not reload when the API rejects the deletion', fakeAsync(() => {
      confirm.and.resolveTo(true);
      createLoaded('customer', [acme, borealis]);

      clickRowAction(fixture, 'Borealis', 'Delete');
      tick();
      httpMock.expectOne(`${CLIENTS_URL}/8`).flush({ detail: 'In use' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();

      expect(listRequests().length).toBe(0);
      expect(rows().length).toBe(2);
      expect(toastError).toHaveBeenCalledTimes(1);
      expect(toastError.calls.mostRecent().args[0]).toMatch(/^Failed to delete ".+": In use$/);
    }));

    it('closes the row menu after an action was chosen', () => {
      createLoaded('customer', [acme]);

      clickRowAction(fixture, 'Acme Recycling', 'Edit');

      expect(host.querySelector('.dropdown-menu')).toBeNull();
    });
  });

  describe('export', () => {
    const EXPORT_URL = CLIENTS_URL.replace('/api/v1/clients', '/api/clients/export/excel');

    function exportButton(): HTMLButtonElement {
      return host.querySelector('ui-list-header button[aria-label="Export all"]') as HTMLButtonElement;
    }

    it('is labelled "Export all" and sends no list filter, because the export ignores them', () => {
      spyOn(HTMLAnchorElement.prototype, 'click');
      createLoaded('customer', [acme, borealis]);
      clickHeader('Name');
      respond(listRequest(), [acme, borealis]);

      expect(exportButton().title).toBe('Export all');
      exportButton().click();
      const request = httpMock.expectOne(r => r.url === EXPORT_URL);

      expect(request.request.params.keys()).toEqual([]);
      request.flush(new Blob(['xlsx']));
    });

    it('tells the user when the export fails', () => {
      createLoaded('customer', [acme]);

      exportButton().click();
      httpMock.expectOne(r => r.url === EXPORT_URL).flush(new Blob([]), { status: 500, statusText: 'Server Error' });

      expect(toastError).toHaveBeenCalledOnceWith('Failed to export the companies');
    });
  });
});
