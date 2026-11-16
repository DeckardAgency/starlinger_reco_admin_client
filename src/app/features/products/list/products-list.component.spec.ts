import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { environment } from '@env/environment';
import { LoggerService } from '@core/services/logger.service';
import { AlertService } from '@services/alert.service';
import { ProductsListComponent } from './products-list.component';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';

const API = `${environment.apiBaseUrl}${environment.apiPath}`;
const PRODUCTS = `${API}/products`;
// The Excel export lives outside the versioned API path.
const EXPORT = `${environment.apiBaseUrl}/api/products/export/excel`;
const COLUMN_STORAGE_KEY = 'table-columns-products';

type Json = Record<string, unknown>;

function collection(member: Json[], totalItems = member.length): Json {
  return { member, totalItems };
}

const BOLT: Json = {
  id: 1, name: 'Bolt', partNo: 'BO-1', shortDescription: 'Steel bolt', price: 12.5, currency: 'EUR',
  isActive: true, inStock: true, qty: 40, qtyStep: 10
};
const NUT: Json = {
  id: 2, name: 'Nut', partNo: 'NU-2', shortDescription: 'Hex nut', price: 5, currency: 'USD',
  isActive: false, inStock: false, qty: 7, qtyStep: 1
};
const WASHER: Json = { id: 3, name: 'Washer', partNo: null, price: 0.4, isActive: true };

describe('ProductsListComponent', () => {
  let fixture: ComponentFixture<ProductsListComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let alert: jasmine.SpyObj<AlertService>;
  let logger: jasmine.SpyObj<LoggerService>;
  let toastError: jasmine.Spy;
  let root: HTMLElement;

  function create(): void {
    fixture = TestBed.createComponent(ProductsListComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
  }

  function expectList(): TestRequest {
    return httpMock.expectOne(r => r.method === 'GET' && r.url === PRODUCTS);
  }

  function respond(member: Json[], totalItems = member.length): void {
    expectList().flush(collection(member, totalItems));
    fixture.detectChanges();
  }

  function open(member: Json[] = [BOLT, NUT, WASHER], totalItems = member.length): void {
    create();
    respond(member, totalItems);
  }

  function all<T extends Element = HTMLElement>(selector: string, within: Element = root): T[] {
    return Array.from(within.querySelectorAll<T>(selector));
  }

  function one<T extends Element = HTMLElement>(selector: string, within: Element = root): T {
    const found = within.querySelector<T>(selector);
    if (!found) {
      throw new Error(`No element matches ${selector}`);
    }
    return found;
  }

  function text(element: Element): string {
    return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function click(element: HTMLElement): void {
    element.click();
    fixture.detectChanges();
  }

  function rows(): HTMLElement[] {
    return all('.data-table__row');
  }

  function row(name: string): HTMLElement {
    const found = rows().find(r => all('.data-table__cell', r).some(c => text(c) === name));
    if (!found) {
      throw new Error(`No row for "${name}"`);
    }
    return found;
  }

  function cells(name: string): string[] {
    return all('.data-table__cell', row(name)).map(text);
  }

  function headers(): string[] {
    return all('.data-table__header-text').map(text).filter(label => label !== '');
  }

  function sortBy(label: string): void {
    const header = all('.data-table__header-cell').find(h => text(h) === label);
    if (!header) {
      throw new Error(`No column "${label}"`);
    }
    click(header);
  }

  function search(value: string): void {
    const box = one<HTMLInputElement>('.search-input__field');
    box.value = value;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function rowAction(name: string, action: string): void {
    click(one('.actions-trigger', row(name)));
    const item = all('.dropdown-menu__item', row(name)).find(i => text(i) === action);
    if (!item) {
      throw new Error(`No action "${action}"`);
    }
    click(item);
  }

  function selectRow(name: string): void {
    click(one('.checkbox-btn', row(name)));
  }

  /** Icon buttons of the list header: export first, then bulk delete when rows are selected. */
  function headerIconButtons(): HTMLButtonElement[] {
    return all<HTMLButtonElement>('.list-header__right > button.btn--icon');
  }

  function columnOption(label: string): HTMLInputElement {
    const item = all('.column-selector__item').find(i => text(i) === label);
    if (!item) {
      throw new Error(`No column option "${label}"`);
    }
    return one<HTMLInputElement>('input', item);
  }

  beforeEach(() => {
    localStorage.clear();
    alert = jasmine.createSpyObj<AlertService>('AlertService', ['confirm']);
    alert.confirm.and.resolveTo(true);
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']);

    TestBed.configureTestingModule({
      imports: [ProductsListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AlertService, useValue: alert },
        { provide: LoggerService, useValue: logger }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    toastError = spyOn(TestBed.inject(ToastService), 'error').and.returnValue('toast-id');
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('loading', () => {
    it('requests the first page of 30 products and shows a loading message meanwhile', () => {
      create();

      const request = expectList();
      expect(request.request.params.keys().sort()).toEqual(['itemsPerPage', 'page']);
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('itemsPerPage')).toBe('30');
      expect(request.request.headers.get('Accept')).toBe('application/ld+json');
      expect(text(one('.table-container'))).toBe('Loading products...');

      request.flush(collection([BOLT]));
    });

    it('lists the products with id, code, name and description', () => {
      open();

      expect(rows().length).toBe(3);
      expect(cells('Bolt').slice(1, 5)).toEqual(['1', 'BO-1', 'Bolt', 'Steel bolt']);
      expect(cells('Washer').slice(1, 5)).toEqual(['3', '', 'Washer', '']);
    });

    it('shows the total in the header and the range in the footer', () => {
      open([BOLT, NUT], 65);

      expect(text(one('.list-header__count'))).toBe('65');
      expect(text(one('.table-footer__info'))).toBe('Showing 1 to 30 from 65 results');
    });

    it('formats the price in the currency of the product and falls back to euro', () => {
      open();

      expect(cells('Bolt')[5]).toBe('€12.50');
      expect(cells('Nut')[5]).toBe('$5.00');
      expect(cells('Washer')[5]).toBe('€0.40');
    });

    it('shows the quantity of each product', () => {
      open();

      expect(cells('Bolt')[6]).toBe('40');
      expect(cells('Nut')[6]).toBe('7');
    });

    it('marks active and inactive products', () => {
      open();

      expect(text(all('ui-badge', row('Bolt'))[0])).toBe('Active');
      expect(text(all('ui-badge', row('Nut'))[0])).toBe('Inactive');
    });

    it('shows the out-of-stock badge only for products that are out of stock', () => {
      open();

      expect(all('ui-badge', row('Bolt')).map(text)).toEqual(['Active']);
      expect(all('ui-badge', row('Nut')).map(text)).toEqual(['Inactive', 'Out of stock']);
      expect(all('ui-badge', row('Washer')).map(text)).toEqual(['Active']);
    });

    it('shows an empty message when there are no products', () => {
      open([]);

      expect(text(one('.empty-state'))).toBe('No products found');
      expect(text(one('.list-header__count'))).toBe('0');
      expect(text(one('.table-footer__info'))).toBe('');
    });

    it('shows a load error with Retry, not the empty message, when the request fails', () => {
      create();

      expectList().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(text(one('ui-load-error .load-error__message'))).toBe('The products could not be loaded.');
      expect(all('.empty-state').length).toBe(0);
      expect(text(one('.list-header__count'))).toBe('0');
      expect(logger.error).toHaveBeenCalled();

      click(one('ui-load-error .load-error__retry'));
      expectList().flush({ member: [], totalItems: 0 });
      fixture.detectChanges();

      expect(all('ui-load-error').length).toBe(0);
      expect(text(one('.empty-state'))).toBe('No products found');
    });

    it('still loads on the next request after a failed one', () => {
      create();
      expectList().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      // A failed request must not end the request pipeline.
      fixture.componentInstance.onPageChange(1);
      respond([BOLT]);

      expect(rows().length).toBe(1);
    });
  });

  describe('pagination', () => {
    it('requests the chosen page and updates the shown range', () => {
      open([BOLT, NUT], 65);

      const pageTwo = all('.ui-pagination__page').find(p => text(p) === '2');
      click(pageTwo!);

      const request = expectList();
      expect(request.request.params.get('page')).toBe('2');
      expect(request.request.params.get('itemsPerPage')).toBe('30');
      request.flush(collection([WASHER], 65));
      fixture.detectChanges();

      expect(rows().length).toBe(1);
      expect(text(one('.table-footer__info'))).toBe('Showing 31 to 60 from 65 results');
    });

    it('shows no page buttons when everything fits on one page', () => {
      open([BOLT, NUT], 2);

      expect(root.querySelector('.ui-pagination__page')).toBeNull();
    });

    it('cancels the running request when a newer one starts', () => {
      open([BOLT, NUT], 65);
      click(all('.ui-pagination__page').find(p => text(p) === '2')!);
      const stale = expectList();

      fixture.componentInstance.onPageChange(3);

      expect(stale.cancelled).toBeTrue();
      const latest = expectList();
      expect(latest.request.params.get('page')).toBe('3');
      latest.flush(collection([WASHER], 65));
    });
  });

  describe('sorting', () => {
    it('sorts ascending, then descending, then not at all', () => {
      open();

      sortBy('Name');
      let request = expectList();
      expect(request.request.params.get('order[name]')).toBe('asc');
      request.flush(collection([BOLT, NUT]));
      fixture.detectChanges();

      sortBy('Name');
      request = expectList();
      expect(request.request.params.get('order[name]')).toBe('desc');
      request.flush(collection([NUT, BOLT]));
      fixture.detectChanges();

      sortBy('Name');
      request = expectList();
      expect(request.request.params.keys().sort()).toEqual(['itemsPerPage', 'page']);
      request.flush(collection([BOLT, NUT]));
    });

    it('sorts the code column by the part number field', () => {
      open();

      sortBy('Code');

      const request = expectList();
      expect(request.request.params.get('order[partNo]')).toBe('asc');
      expect(request.request.params.has('order[code]')).toBeFalse();
      request.flush(collection([BOLT]));
    });

    it('sorts the other sortable columns by their own field', () => {
      open();

      sortBy('Product ID');
      let request = expectList();
      expect(request.request.params.get('order[id]')).toBe('asc');
      request.flush(collection([BOLT]));
      fixture.detectChanges();

      sortBy('Price');
      request = expectList();
      expect(request.request.params.get('order[price]')).toBe('asc');
      expect(request.request.params.has('order[id]')).toBeFalse();
      request.flush(collection([BOLT]));
      fixture.detectChanges();

      sortBy('Short description');
      request = expectList();
      expect(request.request.params.get('order[shortDescription]')).toBe('asc');
      request.flush(collection([BOLT]));
    });

    it('returns to the first page when the sort changes', () => {
      open([BOLT, NUT], 65);
      click(all('.ui-pagination__page').find(p => text(p) === '2')!);
      respond([WASHER], 65);

      sortBy('Name');

      const request = expectList();
      expect(request.request.params.get('page')).toBe('1');
      request.flush(collection([BOLT], 65));
    });

    it('does not sort by the status column', () => {
      open();

      sortBy('Status');

      expect(fixture.componentInstance.sortColumn()).toBeNull();
      httpMock.expectNone(r => r.url === PRODUCTS);
    });
  });

  describe('search', () => {
    it('waits 300 ms after typing, then sends the trimmed text as the search filter', fakeAsync(() => {
      open();

      search('  bolt ');
      tick(299);
      httpMock.expectNone(r => r.url === PRODUCTS);

      tick(1);
      const request = expectList();
      expect(request.request.params.get('search')).toBe('bolt');
      expect(request.request.params.get('page')).toBe('1');
      request.flush(collection([BOLT]));
      fixture.detectChanges();

      expect(rows().length).toBe(1);
    }));

    it('sends one request for a burst of keystrokes', fakeAsync(() => {
      open();

      search('b');
      tick(100);
      search('bo');
      tick(100);
      search('bol');
      tick(300);

      const request = expectList();
      expect(request.request.params.get('search')).toBe('bol');
      request.flush(collection([BOLT]));
    }));

    it('returns to the first page when the search changes', fakeAsync(() => {
      open([BOLT, NUT], 65);
      click(all('.ui-pagination__page').find(p => text(p) === '2')!);
      respond([WASHER], 65);

      search('nut');
      tick(300);

      const request = expectList();
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('search')).toBe('nut');
      request.flush(collection([NUT]));
    }));

    it('drops the search filter when the box is emptied', fakeAsync(() => {
      open();
      search('nut');
      tick(300);
      respond([NUT]);

      search('');
      tick(300);

      const request = expectList();
      expect(request.request.params.has('search')).toBeFalse();
      request.flush(collection([BOLT, NUT, WASHER]));
    }));

    it('keeps the search when the sort or the page changes', fakeAsync(() => {
      open();
      search('bolt');
      tick(300);
      respond([BOLT, NUT], 65);

      sortBy('Name');
      let request = expectList();
      expect(request.request.params.get('search')).toBe('bolt');
      expect(request.request.params.get('order[name]')).toBe('asc');
      request.flush(collection([BOLT, NUT], 65));
      fixture.detectChanges();

      click(all('.ui-pagination__page').find(p => text(p) === '2')!);
      request = expectList();
      expect(request.request.params.get('search')).toBe('bolt');
      expect(request.request.params.get('order[name]')).toBe('asc');
      expect(request.request.params.get('page')).toBe('2');
      request.flush(collection([WASHER], 65));
    }));
  });

  describe('column visibility', () => {
    it('shows every column by default', () => {
      open();

      expect(headers()).toEqual(['Product ID', 'Code', 'Name', 'Short description', 'Price', 'Qty', 'Status']);
    });

    it('hides a column that is switched off and remembers the choice', () => {
      open();

      click(one('.column-selector__trigger'));
      click(columnOption('Code'));

      expect(headers()).toEqual(['Product ID', 'Name', 'Short description', 'Price', 'Qty', 'Status']);
      expect(cells('Bolt').slice(1, 3)).toEqual(['1', 'Bolt']);
      expect(JSON.parse(localStorage.getItem(COLUMN_STORAGE_KEY)!)).toEqual({
        id: true, code: false, name: true, shortDescription: true, price: true, qty: true, status: true
      });
    });

    it('shows a hidden column again when it is switched back on', () => {
      open();
      click(one('.column-selector__trigger'));
      click(columnOption('Price'));

      click(columnOption('Price'));

      expect(headers()).toContain('Price');
      expect(JSON.parse(localStorage.getItem(COLUMN_STORAGE_KEY)!)['price']).toBeTrue();
    });

    it('applies the remembered choice when the list opens', () => {
      localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify({ shortDescription: false, qty: false }));

      open();

      expect(headers()).toEqual(['Product ID', 'Code', 'Name', 'Price', 'Status']);
    });

    it('does not let the id and name columns be hidden', () => {
      open();

      click(one('.column-selector__trigger'));

      expect(columnOption('Product ID').disabled).toBeTrue();
      expect(columnOption('Name').disabled).toBeTrue();
      expect(columnOption('Code').disabled).toBeFalse();

      const deselectAll = all('.column-selector__action').find(a => text(a) === 'Deselect all');
      click(deselectAll!);

      expect(headers()).toEqual(['Product ID', 'Name']);
    });

    it('keeps the selection and action columns whatever is hidden', () => {
      localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify({
        code: false, shortDescription: false, price: false, qty: false, status: false
      }));

      open();

      expect(root.querySelector('.data-table__row .checkbox-btn')).not.toBeNull();
      expect(root.querySelector('.data-table__row .actions-trigger')).not.toBeNull();
    });

    it('ignores unreadable stored settings', () => {
      localStorage.setItem(COLUMN_STORAGE_KEY, 'not json');

      open();

      expect(headers()).toEqual(['Product ID', 'Code', 'Name', 'Short description', 'Price', 'Qty', 'Status']);
    });
  });

  describe('row actions', () => {
    it('opens the edit page of the product', () => {
      open();

      rowAction('Nut', 'Edit');

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/products', 2, 'edit']);
    });

    it('opens the new product page from the add button', () => {
      open();

      click(one('.list-header__right .btn--primary'));

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/products/new']);
    });

    it('asks for confirmation, deletes the product and reloads the list', fakeAsync(() => {
      open();

      rowAction('Bolt', 'Delete');
      tick();

      expect(alert.confirm).toHaveBeenCalledOnceWith('Are you sure you want to delete "Bolt"?', 'Delete');
      const request = httpMock.expectOne({ method: 'DELETE', url: `${PRODUCTS}/1` });
      expect(request.request.headers.get('Accept')).toBe('application/ld+json');
      request.flush(null);

      respond([NUT, WASHER]);
      expect(rows().length).toBe(2);
    }));

    it('deletes nothing when the confirmation is declined', fakeAsync(() => {
      alert.confirm.and.resolveTo(false);
      open();

      rowAction('Bolt', 'Delete');
      tick();

      expect(alert.confirm).toHaveBeenCalledTimes(1);
      httpMock.expectNone(r => r.method === 'DELETE');
      expect(rows().length).toBe(3);
    }));

    it('keeps the list as it is when the delete fails', fakeAsync(() => {
      open();

      rowAction('Bolt', 'Delete');
      tick();
      httpMock.expectOne({ method: 'DELETE', url: `${PRODUCTS}/1` })
        .flush({ detail: 'The product is part of an order.' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();

      expect(rows().length).toBe(3);
      httpMock.expectNone(r => r.method === 'GET' && r.url === PRODUCTS);
      expect(toastError).toHaveBeenCalledOnceWith('Failed to delete product: The product is part of an order.');
    }));

    it('clones a product as an inactive copy and opens the copy', () => {
      open();

      rowAction('Bolt', 'Clone');

      httpMock.expectOne({ method: 'GET', url: `${PRODUCTS}/1` }).flush({
        ...BOLT, slug: 'bolt', quoteItemLimit: 3, fixedQty: 0, weight: '0.2', productGroupId: 4,
        productType: 'VT', catalogCode: 'C-1'
      });
      const request = httpMock.expectOne({ method: 'POST', url: PRODUCTS });
      expect(request.request.body).toEqual({
        name: 'Copy of Bolt',
        partNo: 'BO-1-copy',
        slug: 'bolt-copy',
        isActive: false,
        inStock: true,
        qty: 40,
        qtyStep: 10,
        quoteItemLimit: 3,
        fixedQty: 0,
        weight: '0.2',
        productGroupId: 4,
        productType: 'VT',
        catalogCode: 'C-1',
        price: 12.5,
        currency: 'EUR',
        shortDescription: 'Steel bolt'
      });
      request.flush({ ...BOLT, id: 9 });

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/products', 9, 'edit']);
    });
  });

  describe('bulk delete', () => {
    it('offers bulk delete only while rows are selected', () => {
      open();
      expect(headerIconButtons().length).toBe(1);

      selectRow('Bolt');
      expect(headerIconButtons().length).toBe(2);

      selectRow('Bolt');
      expect(headerIconButtons().length).toBe(1);
    });

    it('deletes the selected products after confirmation and reloads once', fakeAsync(() => {
      open();
      selectRow('Bolt');
      selectRow('Washer');

      click(headerIconButtons()[1]);
      tick();

      expect(alert.confirm).toHaveBeenCalledOnceWith('Are you sure you want to delete 2 product(s)?', 'Delete');
      const first = httpMock.expectOne({ method: 'DELETE', url: `${PRODUCTS}/1` });
      const second = httpMock.expectOne({ method: 'DELETE', url: `${PRODUCTS}/3` });
      first.flush(null);
      httpMock.expectNone(r => r.method === 'GET' && r.url === PRODUCTS);
      second.flush(null);

      respond([NUT]);
      expect(rows().length).toBe(1);
      expect(headerIconButtons().length).toBe(1);
    }));

    it('finishes the other deletes, reloads once and reports the failure when one delete fails', fakeAsync(() => {
      open();
      selectRow('Bolt');
      selectRow('Washer');

      click(headerIconButtons()[1]);
      tick();
      const first = httpMock.expectOne({ method: 'DELETE', url: `${PRODUCTS}/1` });
      const second = httpMock.expectOne({ method: 'DELETE', url: `${PRODUCTS}/3` });
      first.flush({ detail: 'The product is part of an order.' }, { status: 409, statusText: 'Conflict' });

      expect(second.cancelled).toBeFalse();
      httpMock.expectNone(r => r.method === 'GET' && r.url === PRODUCTS);
      second.flush(null);

      respond([BOLT, NUT]);
      expect(rows().length).toBe(2);
      expect(toastError).toHaveBeenCalledOnceWith('Failed to delete 1 of 2 products: The product is part of an order.');
    }));

    it('deletes nothing when the confirmation is declined', fakeAsync(() => {
      alert.confirm.and.resolveTo(false);
      open();
      selectRow('Bolt');

      click(headerIconButtons()[1]);
      tick();

      httpMock.expectNone(r => r.method === 'DELETE');
      expect(rows().length).toBe(3);
    }));

    it('selects every row from the header menu', fakeAsync(() => {
      open();

      click(one('.data-table__header-cell .checkbox-btn'));
      const selectAll = all('.header-dropdown__item').find(i => text(i) === 'Select all');
      click(selectAll!);
      click(headerIconButtons()[1]);
      tick();

      expect(alert.confirm).toHaveBeenCalledOnceWith('Are you sure you want to delete 3 product(s)?', 'Delete');
      httpMock.match(r => r.method === 'DELETE').forEach(r => r.flush(null));
      respond([]);
    }));
  });

  describe('export', () => {
    it('downloads the Excel export under a dated file name', () => {
      open();
      const downloads: string[] = [];
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });

      click(headerIconButtons()[0]);

      const request = httpMock.expectOne(r => r.method === 'GET' && r.url === EXPORT);
      expect(request.request.responseType).toBe('blob');
      expect(request.request.headers.get('Accept'))
        .toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      request.flush(new Blob(['xlsx']));

      expect(downloads.length).toBe(1);
      expect(downloads[0]).toMatch(/^products-\d{4}-\d{2}-\d{2}\.xlsx$/);
    });

    it('is labelled "Export all" and sends no list filter, because the export ignores them', () => {
      open();
      spyOn(HTMLAnchorElement.prototype, 'click');
      sortBy('Name');
      respond([BOLT, NUT, WASHER]);

      expect(headerIconButtons()[0].title).toBe('Export all');
      expect(headerIconButtons()[0].getAttribute('aria-label')).toBe('Export all');

      click(headerIconButtons()[0]);
      const request = httpMock.expectOne(r => r.method === 'GET' && r.url === EXPORT);

      expect(request.request.params.keys()).toEqual([]);
      request.flush(new Blob(['xlsx']));
    });

    it('tells the user when the export fails', () => {
      open();

      click(headerIconButtons()[0]);
      httpMock.expectOne(r => r.method === 'GET' && r.url === EXPORT)
        .flush(new Blob([]), { status: 500, statusText: 'Server Error' });

      expect(toastError).toHaveBeenCalledOnceWith('Failed to export the products');
    });
  });
});
