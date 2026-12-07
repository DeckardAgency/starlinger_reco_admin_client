import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { environment } from '@env/environment';
import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { FileUploadComponent } from '@app/ui-kit/molecules/file-upload/file-upload.component';
import { TableFooterComponent } from '@app/ui-kit/molecules/table-footer/table-footer.component';
import { TextEditorComponent } from '@shared/components/text-editor/text-editor.component';
import { ProductsEditComponent } from './products-edit.component';

const API = `${environment.apiBaseUrl}${environment.apiPath}`;
const PRODUCTS = `${API}/products`;
const CATEGORIES = `${API}/product_groups`;
const LINKS = `${API}/product_product_links`;
// MediaService uses the base URL with a fixed /api/v1 prefix.
const MEDIA = `${environment.apiBaseUrl}/api/v1/media_items`;
const MEDIA_IRI = `${environment.apiPath}/media_items/`;

const MB = 1024 * 1024;

type Json = Record<string, unknown>;

function collection(member: Json[], totalItems = member.length): Json {
  return { member, totalItems };
}

function media(id: number, filename: string, mimeType: string, filePath = ''): Json {
  return { id, filename, mimeType, filePath };
}

function apiProduct(overrides: Json = {}): Json {
  return {
    id: 42,
    name: 'Blade',
    slug: 'blade',
    partNo: 'BL-1',
    shortDescription: '<p>Sharp</p>',
    price: 12.5,
    weight: '1.2',
    isActive: true,
    inStock: true,
    qty: 10,
    qtyStep: 2,
    quoteItemLimit: 5,
    fixedQty: 0,
    productGroupId: 3,
    productType: 'VT',
    catalogCode: 'CAT-9',
    currency: 'USD',
    featuredImage: media(11, 'front.png', 'image/png'),
    imageGallery: [media(11, 'front.png', 'image/png'), media(12, 'side.jpg', 'image/jpeg')],
    documents: [media(21, 'manual.pdf', 'application/pdf', '/uploads/manual.pdf')],
    ...overrides
  };
}

/** Body sent when the product from apiProduct() is saved unchanged. */
function unchangedBody(): Json {
  return {
    name: 'Blade',
    partNo: 'BL-1',
    slug: 'blade',
    isActive: true,
    inStock: true,
    qty: 10,
    qtyStep: 2,
    quoteItemLimit: 5,
    fixedQty: 0,
    weight: '1.2',
    hsCode: null,
    countryOfOrigin: null,
    productGroupId: 3,
    productType: 'VT',
    catalogCode: 'CAT-9',
    price: 12.5,
    currency: 'USD',
    shortDescription: '<p>Sharp</p>',
    imageGallery: [MEDIA_IRI + 11, MEDIA_IRI + 12],
    documents: [MEDIA_IRI + 21],
    featuredImage: MEDIA_IRI + 11
  };
}

function listProduct(id: number, name: string, partNo: string, isActive = true): Json {
  return { id, name, partNo, isActive };
}

function link(id: number, childProductId: number, relationType: string, ord: number): Json {
  return { id, parentProductId: 42, childProductId, relationType, ord };
}

const CATEGORY_LIST = [
  { id: 3, name: 'Knives', isActive: true },
  { id: 4, name: 'Belts' },
  { id: 5, name: 'Retired', isActive: false }
];

const AVAILABLE = [
  listProduct(42, 'Blade', 'BL-1'),
  listProduct(7, 'Bolt', 'BO-7'),
  listProduct(30, 'Nut', 'NU-30'),
  listProduct(31, 'Washer', 'WA-31', false)
];

const PRODUCT_LINKS = [
  link(101, 7, 'alternative', 2),
  link(102, 8, 'alternative', 1),
  link(103, 9, 'replacement', 1),
  link(104, 99, 'replacement', 2)
];

const LINKED_PRODUCTS = [
  listProduct(7, 'Bolt', 'BO-7'),
  listProduct(8, 'Screw', 'SC-8'),
  listProduct(9, 'Rivet', 'RI-9')
];

function file(name: string, type = 'image/png', size = 1000): File {
  const result = new File(['x'], name, { type });
  Object.defineProperty(result, 'size', { value: size });
  return result;
}

function transfer(files: File[]): DataTransfer {
  const data = new DataTransfer();
  files.forEach(f => data.items.add(f));
  return data;
}

describe('ProductsEditComponent', () => {
  let fixture: ComponentFixture<ProductsEditComponent>;
  let component: ProductsEditComponent;
  let httpMock: HttpTestingController;
  let router: Router;
  let toast: ToastService;
  let logger: jasmine.SpyObj<LoggerService>;
  let root: HTMLElement;

  function create(id: string | null): void {
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']);
    TestBed.configureTestingModule({
      imports: [ProductsEditComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap(id ? { id } : {})) } },
        { provide: LoggerService, useValue: logger }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    toast = TestBed.inject(ToastService);
    spyOn(toast, 'success');
    spyOn(toast, 'error');
    spyOn(toast, 'warning');

    fixture = TestBed.createComponent(ProductsEditComponent);
    component = fixture.componentInstance;
    root = fixture.nativeElement;
    fixture.detectChanges();
  }

  function expectCategories(): TestRequest {
    return httpMock.expectOne(r => r.method === 'GET' && r.url === CATEGORIES);
  }

  function expectAvailable(): TestRequest {
    return httpMock.expectOne(r => r.method === 'GET' && r.url === PRODUCTS && !r.params.has('id[]'));
  }

  function expectLinkedProducts(): TestRequest {
    return httpMock.expectOne(r => r.method === 'GET' && r.url === PRODUCTS && r.params.has('id[]'));
  }

  /** Answers the product request and the link requests that follow it. */
  function flushProduct(product: Json, links: Json[] = [], linkedProducts: Json[] = LINKED_PRODUCTS): void {
    httpMock.expectOne({ method: 'GET', url: `${PRODUCTS}/42` }).flush(product);
    httpMock.expectOne(r => r.method === 'GET' && r.url === LINKS).flush(collection(links));
    if (links.length > 0) {
      expectLinkedProducts().flush(collection(linkedProducts));
    }
    fixture.detectChanges();
  }

  function openExisting(product: Json = apiProduct(), links: Json[] = [], available: Json[] = AVAILABLE): void {
    create('42');
    expectCategories().flush(collection(CATEGORY_LIST));
    expectAvailable().flush(collection(available));
    flushProduct(product, links);
  }

  function openNew(available: Json[] = AVAILABLE): void {
    create(null);
    expectCategories().flush(collection(CATEGORY_LIST));
    expectAvailable().flush(collection(available));
    fixture.detectChanges();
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

  function byText<T extends Element = HTMLElement>(selector: string, label: string, within: Element = root): T {
    const found = all<T>(selector, within).find(el => text(el) === label);
    if (!found) {
      throw new Error(`No ${selector} with text "${label}"`);
    }
    return found;
  }

  function click(element: HTMLElement): void {
    element.click();
    fixture.detectChanges();
  }

  function formField(label: string): HTMLElement {
    const found = all('ui-form-field').find(f => text(one('.ui-form-field__label', f)) === label);
    if (!found) {
      throw new Error(`No form field labelled "${label}"`);
    }
    return found;
  }

  function input(label: string): HTMLInputElement {
    return one<HTMLInputElement>('input', formField(label));
  }

  function type(element: HTMLInputElement, value: string): void {
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function choose(fieldLabel: string, optionLabel: string): void {
    const field = formField(fieldLabel);
    click(one('.ui-select__trigger', field));
    click(byText('.ui-select__option', optionLabel, field));
  }

  function clearSelection(fieldLabel: string): void {
    click(one('.ui-select__pill-remove', formField(fieldLabel)));
  }

  function toggle(label: string): HTMLButtonElement {
    const host = all('ui-toggle').find(t => text(t) === label);
    if (!host) {
      throw new Error(`No toggle labelled "${label}"`);
    }
    return one<HTMLButtonElement>('button[role="switch"]', host);
  }

  function headerButton(label: 'Save' | 'Save and continue'): HTMLButtonElement {
    return byText<HTMLButtonElement>('.section-header__actions button', label);
  }

  function save(label: 'Save' | 'Save and continue' = 'Save'): void {
    click(headerButton(label));
  }

  function expectUpdate(): TestRequest {
    return httpMock.expectOne({ method: 'PATCH', url: `${PRODUCTS}/42` });
  }

  function openTab(label: string): void {
    click(byText('.ui-tabs__tab', label));
  }

  function tableRows(containerSelector: string): HTMLElement[] {
    return all(`${containerSelector} .data-table__row`).filter(r => !r.classList.contains('data-table__row--empty'));
  }

  function rowWith(containerSelector: string, label: string): HTMLElement {
    const row = tableRows(containerSelector).find(r => text(r).includes(label));
    if (!row) {
      throw new Error(`No row containing "${label}" in ${containerSelector}`);
    }
    return row;
  }

  function rowNames(containerSelector: string): string[] {
    return tableRows(containerSelector).map(r => text(all('.data-table__cell', r)[3]));
  }

  const LINKED = '.tabbed-section';
  const AVAILABLE_TABLE = '.available-products-section';
  const DOCUMENTS = '.documents-table';

  afterEach(() => {
    httpMock.verify();
  });

  describe('loading an existing product', () => {
    it('requests the product, the category options and the first page of available products', () => {
      create('42');

      const categories = expectCategories();
      expect(categories.request.params.get('page')).toBe('1');
      expect(categories.request.params.get('itemsPerPage')).toBe('100');

      const available = expectAvailable();
      expect(available.request.params.get('page')).toBe('1');
      expect(available.request.params.get('itemsPerPage')).toBe('13');

      const product = httpMock.expectOne({ method: 'GET', url: `${PRODUCTS}/42` });
      expect(product.request.headers.get('Accept')).toBe('application/ld+json');

      categories.flush(collection(CATEGORY_LIST));
      available.flush(collection(AVAILABLE));
      product.flush(apiProduct());

      const links = httpMock.expectOne(r => r.method === 'GET' && r.url === LINKS);
      expect(links.request.params.get('parentProductId')).toBe('42');
      expect(links.request.params.get('page')).toBe('1');
      expect(links.request.params.get('itemsPerPage')).toBe('100');
      links.flush(collection([]));
    });

    it('shows the loaded values in the header and the form', () => {
      openExisting();

      expect(text(one('.section-header__title'))).toBe('Blade');
      expect(text(one('.section-header__left ui-badge'))).toBe('BL-1');
      expect(input('Name').value).toBe('Blade');
      expect(input('URL').value).toBe('blade');
      expect(input('Code').value).toBe('BL-1');
      expect(input('Catalog code').value).toBe('CAT-9');
      expect(input('Base price').value).toBe('12.5');
      expect(input('Quantity').value).toBe('10');
      expect(input('Quantity step').value).toBe('2');
      expect(input('Quote item limit').value).toBe('5');
      expect(input('Fixed quantity').value).toBe('0');
      expect(input('Weight').value).toBe('1.2');
      expect(text(one('.ui-select__pill', formField('Product category')))).toBe('Knives');
      expect(text(one('.ui-select__pill', formField('Product type')))).toBe('VT');
      expect(text(one('.ui-select__pill', formField('Currency')))).toBe('US Dollar');
      expect(toggle('Active').getAttribute('aria-checked')).toBe('true');
      expect(toggle('In stock').getAttribute('aria-checked')).toBe('true');
    });

    it('shows the stock and active switches as off when the product has them off', () => {
      openExisting(apiProduct({ isActive: false, inStock: false }));

      expect(toggle('Active').getAttribute('aria-checked')).toBe('false');
      expect(toggle('In stock').getAttribute('aria-checked')).toBe('false');
    });

    it('offers only active categories', () => {
      openExisting();

      click(one('.ui-select__trigger', formField('Product category')));

      const options = all('.ui-select__option', formField('Product category')).map(text);
      expect(options).toEqual(['Knives', 'Belts']);
    });

    it('builds gallery image addresses from the API base URL and marks the featured image', () => {
      openExisting(apiProduct({
        featuredImage: media(12, 'side.jpg', 'image/jpeg', '/uploads/side.jpg'),
        imageGallery: [
          media(11, 'front.png', 'image/png', '/uploads/front.png'),
          media(12, 'side.jpg', 'image/jpeg', '/uploads/side.jpg')
        ]
      }));

      expect(component.galleryImages()).toEqual([
        { id: 11, name: 'front.png', url: `${environment.apiBaseUrl}/uploads/front.png`, isPrimary: false },
        { id: 12, name: 'side.jpg', url: `${environment.apiBaseUrl}/uploads/side.jpg`, isPrimary: true }
      ]);
    });

    it('tells the user when the product cannot be loaded', () => {
      create('42');
      expectCategories().flush(collection(CATEGORY_LIST));
      expectAvailable().flush(collection(AVAILABLE));

      httpMock.expectOne(`${PRODUCTS}/42`).flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to load product');
    });

    it('shows an error state with the save buttons disabled when the product cannot be loaded', () => {
      create('42');
      expectCategories().flush(collection(CATEGORY_LIST));
      expectAvailable().flush(collection(AVAILABLE));
      httpMock.expectOne(`${PRODUCTS}/42`).flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(text(one('ui-load-error .load-error__message'))).toBe('The product could not be loaded.');
      expect(all('.form-cards').length).toBe(0);
      expect(headerButton('Save').disabled).toBeTrue();
      expect(headerButton('Save and continue').disabled).toBeTrue();

      component.onSave();
      httpMock.expectNone(request => request.method !== 'GET');
    });

    it('loads the product again from the Retry button', () => {
      create('42');
      expectCategories().flush(collection(CATEGORY_LIST));
      expectAvailable().flush(collection(AVAILABLE));
      httpMock.expectOne(`${PRODUCTS}/42`).flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      click(one('ui-load-error .load-error__retry'));
      flushProduct(apiProduct());
      fixture.detectChanges();

      expect(all('ui-load-error').length).toBe(0);
      expect(input('Name').value).toBe(apiProduct()['name'] as string);
      expect(headerButton('Save').disabled).toBeFalse();
    });
  });

  describe('saving an existing product', () => {
    it('sends every field as a merge patch to the product', () => {
      openExisting();

      save();

      const request = expectUpdate();
      expect(request.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      expect(request.request.headers.get('Accept')).toBe('application/ld+json');
      expect(request.request.body).toEqual(unchangedBody());
      request.flush(apiProduct());
      flushProduct(apiProduct());
    });

    it('confirms the save, reloads the product and stays on the page', () => {
      openExisting();

      save();
      expectUpdate().flush(apiProduct({ name: 'Blade XL' }));
      flushProduct(apiProduct({ name: 'Blade XL' }));

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(text(one('.section-header__title'))).toBe('Blade XL');
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('returns to the product list after save and continue', () => {
      openExisting();

      save('Save and continue');
      expectUpdate().flush(apiProduct());

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/products/list']);
    });

    it('disables both save buttons while the request is running', () => {
      openExisting();

      save();

      expect(headerButton('Save').disabled).toBeTrue();
      expect(headerButton('Save and continue').disabled).toBeTrue();

      expectUpdate().flush(apiProduct());
      flushProduct(apiProduct());

      expect(headerButton('Save').disabled).toBeFalse();
      expect(headerButton('Save and continue').disabled).toBeFalse();
    });

    it('sends the active switch as isActive and leaves inStock unchanged', () => {
      openExisting();

      click(toggle('Active'));
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['isActive']).toBeFalse();
      expect(body['inStock']).toBeTrue();
    });

    it('sends the in-stock switch as inStock and leaves isActive unchanged', () => {
      openExisting();

      click(toggle('In stock'));
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['inStock']).toBeFalse();
      expect(body['isActive']).toBeTrue();
    });

    it('turns a product back on that was loaded inactive and out of stock', () => {
      openExisting(apiProduct({ isActive: false, inStock: false }));

      click(toggle('Active'));
      click(toggle('In stock'));
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['isActive']).toBeTrue();
      expect(body['inStock']).toBeTrue();
    });

    it('sends edited text and number fields', () => {
      openExisting();

      type(input('Name'), 'Blade XL');
      type(input('URL'), 'blade-xl');
      type(input('Code'), 'BL-2');
      type(input('Catalog code'), 'CAT-10');
      type(input('Weight'), '3.4');
      type(input('Base price'), '19.99');
      type(input('Quantity'), '25');
      type(input('Quantity step'), '5');
      type(input('Quote item limit'), '100');
      type(input('Fixed quantity'), '50');
      save('Save and continue');

      expect(expectUpdate().request.body).toEqual({
        ...unchangedBody(),
        name: 'Blade XL',
        slug: 'blade-xl',
        partNo: 'BL-2',
        catalogCode: 'CAT-10',
        weight: '3.4',
        price: 19.99,
        qty: 25,
        qtyStep: 5,
        quoteItemLimit: 100,
        fixedQty: 50
      });
    });

    it('sends null for optional text fields that were emptied', () => {
      openExisting();

      type(input('Catalog code'), '');
      type(input('Weight'), '');
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['catalogCode']).toBeNull();
      expect(body['weight']).toBeNull();
    });

    it('shows the customs data stored on the product', () => {
      openExisting(apiProduct({ hsCode: '84779080', countryOfOrigin: 'AT' }));

      expect(input('HS code').value).toBe('84779080');
      expect(input('Country of origin').value).toBe('AT');
    });

    it('sends the customs data unchanged when it was not edited', () => {
      openExisting(apiProduct({ hsCode: '84779080', countryOfOrigin: 'AT' }));

      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['hsCode']).toBe('84779080');
      expect(body['countryOfOrigin']).toBe('AT');
    });

    it('sends the HS code as digits only and the country of origin in upper case', () => {
      openExisting();

      type(input('HS code'), '8477.90 80');
      type(input('Country of origin'), ' de ');
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['hsCode']).toBe('84779080');
      expect(body['countryOfOrigin']).toBe('DE');
    });

    it('sends null for customs data that was emptied', () => {
      openExisting(apiProduct({ hsCode: '84779080', countryOfOrigin: 'AT' }));

      type(input('HS code'), '');
      type(input('Country of origin'), '');
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['hsCode']).toBeNull();
      expect(body['countryOfOrigin']).toBeNull();
    });

    it('clamps negative numbers to zero in the field and in the request', () => {
      openExisting();

      type(input('Base price'), '-11');
      type(input('Quantity'), '-3');

      expect(input('Base price').value).toBe('0');
      expect(input('Quantity').value).toBe('0');

      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['price']).toBe(0);
      expect(body['qty']).toBe(0);
    });

    it('sends zero for a number field that was emptied', () => {
      openExisting();

      type(input('Quote item limit'), '');
      save('Save and continue');

      expect((expectUpdate().request.body as Json)['quoteItemLimit']).toBe(0);
    });

    it('sends the chosen category as a number, with the chosen type and currency', () => {
      openExisting();

      choose('Product category', 'Belts');
      choose('Product type', 'ET');
      choose('Currency', 'British Pound');
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['productGroupId']).toBe(4);
      expect(body['productType']).toBe('ET');
      expect(body['currency']).toBe('GBP');
    });

    it('sends null for a cleared category, type and currency', () => {
      openExisting();

      clearSelection('Product category');
      clearSelection('Product type');
      clearSelection('Currency');
      save('Save and continue');

      const body = expectUpdate().request.body as Json;
      expect(body['productGroupId']).toBeNull();
      expect(body['productType']).toBeNull();
      expect(body['currency']).toBeNull();
    });

    it('sends the short description entered in the editor', () => {
      openExisting();

      fixture.debugElement.query(By.directive(TextEditorComponent)).triggerEventHandler('contentChange', '<p>Very sharp</p>');
      save('Save and continue');

      expect((expectUpdate().request.body as Json)['shortDescription']).toBe('<p>Very sharp</p>');
    });

    it('shows the backend detail and stays on the page when the save is rejected', () => {
      openExisting();

      save('Save and continue');
      expectUpdate().flush(
        { detail: 'partNo: This value is already used.' },
        { status: 422, statusText: 'Unprocessable Entity' }
      );
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save: partNo: This value is already used.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(headerButton('Save').disabled).toBeFalse();
      expect(input('Name').value).toBe('Blade');
    });

    it('falls back to the backend message when the error has no detail', () => {
      openExisting();

      save();
      expectUpdate().flush({ message: 'Access denied' }, { status: 403, statusText: 'Forbidden' });

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save: Access denied');
    });

    it('ignores a second save within the cooldown and accepts one after it', fakeAsync(() => {
      openExisting();

      save();
      expectUpdate().flush(apiProduct());
      flushProduct(apiProduct());

      save();
      httpMock.expectNone({ method: 'PATCH', url: `${PRODUCTS}/42` });

      tick(1200);
      save('Save and continue');
      expectUpdate().flush(apiProduct());

      expect(toast.success).toHaveBeenCalledTimes(2);
    }));
  });

  describe('validation', () => {
    it('shows no name error before the field is touched', () => {
      openNew();

      expect(root.querySelector('.ui-form-field__error')).toBeNull();
    });

    it('shows the name error after the empty field loses focus', () => {
      openNew();

      input('Name').dispatchEvent(new Event('blur'));
      fixture.detectChanges();

      expect(text(one('.ui-form-field__error', formField('Name')))).toBe('Name is required');
    });

    it('does not send a request when the name is missing', () => {
      openNew();

      save();

      expect(toast.error).toHaveBeenCalledOnceWith('Please fix validation errors before saving');
      expect(text(one('.ui-form-field__error', formField('Name')))).toBe('Name is required');
      expect(router.navigate).not.toHaveBeenCalled();
      httpMock.expectNone({ method: 'POST', url: PRODUCTS });
    });

    it('treats a name of only spaces as missing', () => {
      openExisting();

      type(input('Name'), '   ');
      save('Save and continue');

      expect(toast.error).toHaveBeenCalledOnceWith('Please fix validation errors before saving');
      httpMock.expectNone({ method: 'PATCH', url: `${PRODUCTS}/42` });
    });

    it('clears the name error once a name is entered', () => {
      openNew();
      save();

      type(input('Name'), 'Blade');

      expect(root.querySelector('.ui-form-field__error')).toBeNull();
    });
  });

  describe('creating a product', () => {
    it('opens an empty form without requesting a product', () => {
      openNew();

      expect(text(one('.section-header__title'))).toBe('New product');
      expect(root.querySelector('.section-header__left ui-badge')).toBeNull();
      expect(input('Name').value).toBe('');
      expect(toggle('Active').getAttribute('aria-checked')).toBe('false');
      expect(toggle('In stock').getAttribute('aria-checked')).toBe('true');
      httpMock.expectNone(r => r.url.startsWith(`${PRODUCTS}/`));
      httpMock.expectNone(r => r.url === LINKS);
    });

    it('posts the new product with defaults for everything left untouched', () => {
      openNew();

      type(input('Name'), 'Gear');
      save();

      const request = httpMock.expectOne({ method: 'POST', url: PRODUCTS });
      expect(request.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(request.request.headers.get('Accept')).toBe('application/ld+json');
      expect(request.request.body).toEqual(jasmine.objectContaining({
        name: 'Gear',
        partNo: '',
        isActive: false,
        inStock: true,
        qty: 0,
        qtyStep: 1,
        quoteItemLimit: 0,
        fixedQty: 0,
        weight: null,
        productGroupId: null,
        productType: null,
        catalogCode: null,
        price: 0,
        currency: null,
        shortDescription: null,
        imageGallery: [],
        documents: [],
        featuredImage: null
      }));
      request.flush(apiProduct({ id: 77, name: 'Gear' }));
    });

    it('posts the values entered in the form', () => {
      openNew();

      type(input('Name'), 'Gear');
      type(input('URL'), 'gear');
      type(input('Code'), 'GE-1');
      type(input('Base price'), '4.5');
      click(toggle('Active'));
      click(toggle('In stock'));
      choose('Product category', 'Knives');
      choose('Currency', 'Euro');
      save();

      const request = httpMock.expectOne({ method: 'POST', url: PRODUCTS });
      expect(request.request.body).toEqual(jasmine.objectContaining({
        name: 'Gear',
        slug: 'gear',
        partNo: 'GE-1',
        price: 4.5,
        isActive: true,
        inStock: false,
        productGroupId: 3,
        currency: 'EUR'
      }));
      request.flush(apiProduct({ id: 77 }));
    });

    it('opens the edit page of the created product after save', () => {
      openNew();

      type(input('Name'), 'Gear');
      save();
      httpMock.expectOne({ method: 'POST', url: PRODUCTS }).flush(apiProduct({ id: 77, name: 'Gear' }));

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/products', 77, 'edit']);
    });

    it('returns to the product list after save and continue', () => {
      openNew();

      type(input('Name'), 'Gear');
      save('Save and continue');
      httpMock.expectOne({ method: 'POST', url: PRODUCTS }).flush(apiProduct({ id: 77, name: 'Gear' }));

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/products/list']);
    });

    it('shows the backend detail and keeps the entered values when the create is rejected', () => {
      openNew();

      type(input('Name'), 'Gear');
      save();
      httpMock.expectOne({ method: 'POST', url: PRODUCTS }).flush(
        { detail: 'slug: This value is already used.' },
        { status: 422, statusText: 'Unprocessable Entity' }
      );
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save: slug: This value is already used.');
      expect(router.navigate).not.toHaveBeenCalled();
      expect(input('Name').value).toBe('Gear');
      expect(headerButton('Save').disabled).toBeFalse();
    });
  });

  describe('navigation', () => {
    it('returns to the product list from the back button without saving', () => {
      openExisting();

      type(input('Name'), 'Changed');
      click(one('.section-header__left button'));

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/products/list']);
    });
  });

  describe('gallery', () => {
    function openGallery(product: Json = apiProduct()): void {
      openExisting(product);
      openTab('Gallery');
    }

    function uploader() {
      return fixture.debugElement.query(By.directive(FileUploadComponent));
    }

    function selectFiles(files: File[]): void {
      uploader().triggerEventHandler('filesSelected', files);
      fixture.detectChanges();
    }

    function uploads(): TestRequest[] {
      return httpMock.match({ method: 'POST', url: MEDIA });
    }

    function galleryNames(): string[] {
      return all('.gallery-item__name').map(text);
    }

    function imageAction(imageName: string, action: string): void {
      const item = all('.gallery-item').find(i => text(one('.gallery-item__name', i)) === imageName);
      if (!item) {
        throw new Error(`No gallery image named "${imageName}"`);
      }
      click(one('.gallery-item__menu-btn', item));
      click(byText('.gallery-item__dropdown-item', action, item));
    }

    function mediaPatch(): TestRequest {
      return httpMock.expectOne({ method: 'PATCH', url: `${PRODUCTS}/42` });
    }

    it('lists the images of the product', () => {
      openGallery();

      expect(galleryNames()).toEqual(['front.png', 'side.jpg']);
      expect(root.querySelector('.empty-state')).toBeNull();
    });

    it('shows an empty state and disables the bulk actions when there are no images', () => {
      openGallery(apiProduct({ imageGallery: [], featuredImage: null }));

      expect(text(one('.empty-state__text'))).toBe('No images');
      expect(byText<HTMLButtonElement>('.gallery-toolbar button', 'Download all images').disabled).toBeTrue();
      expect(byText<HTMLButtonElement>('.gallery-toolbar button', 'Delete all images').disabled).toBeTrue();
    });

    it('restricts the file picker to the allowed image types, 5 MB per file and 50 files', () => {
      openGallery();

      const picker = one<HTMLInputElement>('.ui-file-upload__input');
      expect(picker.accept).toBe('image/jpeg,image/png,image/gif,image/webp');
      expect(picker.multiple).toBeTrue();
      expect(picker.disabled).toBeFalse();
      expect(text(one('.ui-file-upload__hint'))).toBe('JPEG, PNG, GIF or WebP, up to 5 MB per image');

      const dropzone = uploader().componentInstance as FileUploadComponent;
      expect(dropzone.maxSize).toBe(5 * MB);
      expect(dropzone.maxFiles).toBe(50);
      expect(root.querySelector('.gallery-upload__notice')).toBeNull();
    });

    it('uploads each selected image as multipart form data', () => {
      openGallery();
      const first = file('a.png');
      const second = file('b.webp', 'image/webp');

      selectFiles([first, second]);

      const requests = uploads();
      expect(requests.length).toBe(2);
      requests.forEach((request, index) => {
        const body = request.request.body as FormData;
        expect(body instanceof FormData).toBeTrue();
        expect(body.get('file')).toBe([first, second][index]);
        expect(request.request.headers.get('Accept')).toBe('application/ld+json');
        expect(request.request.headers.has('Content-Type')).toBeFalse();
        expect(request.request.reportProgress).toBeTrue();
      });

      requests[0].flush(media(13, 'a.png', 'image/png'));
      requests[1].flush(media(14, 'b.webp', 'image/webp'));
      mediaPatch().flush(apiProduct());
    });

    it('adds the uploaded images to the gallery and links them to the product', () => {
      openGallery();

      selectFiles([file('a.png'), file('b.png')]);
      const requests = uploads();
      requests[0].flush(media(13, 'a.png', 'image/png'));
      requests[1].flush(media(14, 'b.png', 'image/png'));
      fixture.detectChanges();

      expect(galleryNames()).toEqual(['front.png', 'side.jpg', 'a.png', 'b.png']);

      const patch = mediaPatch();
      expect(patch.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      expect(patch.request.body).toEqual({
        imageGallery: [MEDIA_IRI + 11, MEDIA_IRI + 12, MEDIA_IRI + 13, MEDIA_IRI + 14],
        documents: [MEDIA_IRI + 21],
        featuredImage: MEDIA_IRI + 11
      });
      patch.flush(apiProduct());
    });

    it('reports progress while the batch is running and hides it when done', () => {
      openGallery();

      selectFiles([file('a.png', 'image/png', 1000), file('b.png', 'image/png', 1000)]);
      const requests = uploads();

      expect(text(one('.upload-progress__text'))).toBe('Uploading images: 0 of 2 done (0%)');

      requests[0].event({ type: HttpEventType.UploadProgress, loaded: 500, total: 1000 });
      fixture.detectChanges();
      expect(text(one('.upload-progress__text'))).toBe('Uploading images: 0 of 2 done (25%)');

      requests[0].flush(media(13, 'a.png', 'image/png'));
      fixture.detectChanges();
      expect(text(one('.upload-progress__text'))).toBe('Uploading images: 1 of 2 done (50%)');

      requests[1].flush(media(14, 'b.png', 'image/png'));
      fixture.detectChanges();
      expect(root.querySelector('.upload-progress')).toBeNull();

      mediaPatch().flush(apiProduct());
    });

    it('runs at most three uploads at a time', () => {
      openGallery();

      selectFiles([file('1.png'), file('2.png'), file('3.png'), file('4.png'), file('5.png')]);

      const firstWave = uploads();
      expect(firstWave.length).toBe(3);

      firstWave[0].flush(media(31, '1.png', 'image/png'));
      const fourth = uploads();
      expect(fourth.length).toBe(1);

      firstWave[1].flush(media(32, '2.png', 'image/png'));
      firstWave[2].flush(media(33, '3.png', 'image/png'));
      const fifth = uploads();
      expect(fifth.length).toBe(1);

      fourth[0].flush(media(34, '4.png', 'image/png'));
      fifth[0].flush(media(35, '5.png', 'image/png'));

      const patch = mediaPatch();
      expect((patch.request.body as Json)['imageGallery']).toEqual(
        [11, 12, 31, 32, 33, 34, 35].map(id => MEDIA_IRI + id)
      );
      patch.flush(apiProduct());
    });

    it('reports a failed upload and still links the images that succeeded', () => {
      openGallery();

      selectFiles([file('a.png'), file('b.png')]);
      const requests = uploads();
      requests[0].flush({ detail: 'File is empty' }, { status: 400, statusText: 'Bad Request' });
      requests[1].flush(media(14, 'b.png', 'image/png'));
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to upload a.png: File is empty');
      expect(galleryNames()).toEqual(['front.png', 'side.jpg', 'b.png']);
      expect(root.querySelector('.upload-progress')).toBeNull();

      const patch = mediaPatch();
      expect((patch.request.body as Json)['imageGallery']).toEqual([MEDIA_IRI + 11, MEDIA_IRI + 12, MEDIA_IRI + 14]);
      patch.flush(apiProduct());
    });

    it('does not update the product when every upload fails', () => {
      openGallery();

      selectFiles([file('a.png')]);
      uploads()[0].flush({ detail: 'File is empty' }, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to upload a.png: File is empty');
      expect(galleryNames()).toEqual(['front.png', 'side.jpg']);
      httpMock.expectNone({ method: 'PATCH', url: `${PRODUCTS}/42` });
    });

    it('rejects files that are not an allowed image type and uploads the rest', () => {
      openGallery();

      selectFiles([file('manual.pdf', 'application/pdf'), file('photo.heic', ''), file('ok.gif', 'image/gif')]);

      expect(toast.error).toHaveBeenCalledWith(
        'manual.pdf: unsupported file type (application/pdf). Allowed: JPEG, PNG, GIF, WebP'
      );
      expect(toast.error).toHaveBeenCalledWith('photo.heic: unsupported file type. Allowed: JPEG, PNG, GIF, WebP');
      expect(toast.error).toHaveBeenCalledTimes(2);

      const requests = uploads();
      expect(requests.length).toBe(1);
      expect((requests[0].request.body as FormData).get('file')).toEqual(jasmine.objectContaining({ name: 'ok.gif' }));
      requests[0].flush(media(15, 'ok.gif', 'image/gif'));
      mediaPatch().flush(apiProduct());
    });

    it('rejects images over 5 MB and accepts one of exactly 5 MB', () => {
      openGallery();

      selectFiles([file('big.png', 'image/png', 6 * MB), file('edge.png', 'image/png', 5 * MB)]);

      expect(toast.error).toHaveBeenCalledOnceWith('big.png: 6.0 MB exceeds the 5 MB limit');

      const requests = uploads();
      expect(requests.length).toBe(1);
      requests[0].flush(media(16, 'edge.png', 'image/png'));
      mediaPatch().flush(apiProduct());
    });

    it('sends nothing when no selected file is valid', () => {
      openGallery();

      selectFiles([file('notes.txt', 'text/plain')]);

      expect(uploads().length).toBe(0);
      expect(root.querySelector('.upload-progress')).toBeNull();
    });

    it('reports an oversized image dropped on the upload box and uploads the others', () => {
      openGallery();

      one('.ui-file-upload__dropzone').dispatchEvent(new DragEvent('drop', {
        dataTransfer: transfer([file('big.jpg', 'image/jpeg', 7.5 * MB), file('ok.jpg', 'image/jpeg')]),
        bubbles: true,
        cancelable: true
      }));
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('big.jpg: 7.5 MB exceeds the 5 MB limit');
      const requests = uploads();
      expect(requests.length).toBe(1);
      requests[0].flush(media(17, 'ok.jpg', 'image/jpeg'));
      mediaPatch().flush(apiProduct());
    });

    it('reports how many files were skipped beyond the 50 image limit', () => {
      openGallery();

      uploader().triggerEventHandler('filesRejected', [
        { file: file('51.png'), reason: 'count' },
        { file: file('52.png'), reason: 'count' },
        { file: file('53.png'), reason: 'count' }
      ]);

      expect(toast.error).toHaveBeenCalledOnceWith('Only 50 images can be uploaded at once (3 files were skipped)');
    });

    it('uses the singular wording when one file was skipped', () => {
      openGallery();

      uploader().triggerEventHandler('filesRejected', [{ file: file('51.png'), reason: 'count' }]);

      expect(toast.error).toHaveBeenCalledOnceWith('Only 50 images can be uploaded at once (1 file was skipped)');
    });

    it('refuses a second batch while an upload is running', () => {
      openGallery();
      selectFiles([file('a.png')]);
      const running = uploads();

      selectFiles([file('b.png')]);

      expect(toast.warning).toHaveBeenCalledOnceWith('Please wait for the running upload to finish');
      expect(uploads().length).toBe(0);

      running[0].flush(media(13, 'a.png', 'image/png'));
      mediaPatch().flush(apiProduct());
    });

    it('uploads image files dropped on the gallery area', () => {
      openGallery();
      const dropzone = one('.gallery-dropzone');
      const dropped = file('dropped.png');

      const over = new DragEvent('dragover', { dataTransfer: transfer([dropped]), bubbles: true, cancelable: true });
      dropzone.dispatchEvent(over);
      fixture.detectChanges();

      expect(over.defaultPrevented).toBeTrue();
      expect(dropzone.classList).toContain('gallery-dropzone--active');

      const drop = new DragEvent('drop', { dataTransfer: transfer([dropped]), bubbles: true, cancelable: true });
      dropzone.dispatchEvent(drop);
      fixture.detectChanges();

      expect(drop.defaultPrevented).toBeTrue();
      expect(dropzone.classList).not.toContain('gallery-dropzone--active');
      const requests = uploads();
      expect(requests.length).toBe(1);
      expect((requests[0].request.body as FormData).get('file')).toBe(dropped);
      requests[0].flush(media(18, 'dropped.png', 'image/png'));
      mediaPatch().flush(apiProduct());
    });

    it('ignores a drag that carries no files', () => {
      openGallery();
      const dropzone = one('.gallery-dropzone');
      const data = new DataTransfer();
      data.setData('text/plain', 'hello');

      const over = new DragEvent('dragover', { dataTransfer: data, bubbles: true, cancelable: true });
      dropzone.dispatchEvent(over);
      const drop = new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true });
      dropzone.dispatchEvent(drop);
      fixture.detectChanges();

      expect(over.defaultPrevented).toBeFalse();
      expect(drop.defaultPrevented).toBeFalse();
      expect(dropzone.classList).not.toContain('gallery-dropzone--active');
      expect(uploads().length).toBe(0);
    });

    it('applies the 50 image limit to files dropped on the gallery area', () => {
      openGallery();
      const files = Array.from({ length: 51 }, (_, index) => file(`${index + 1}.png`));

      one('.gallery-dropzone').dispatchEvent(new DragEvent('drop', {
        dataTransfer: transfer(files),
        bubbles: true,
        cancelable: true
      }));
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Only 50 images can be uploaded at once (1 file was skipped)');
      expect(component.uploadProgress()?.total).toBe(50);
      uploads();
    });

    it('asks to save a new product first and keeps the upload box disabled', () => {
      openNew();
      openTab('Gallery');

      expect(one<HTMLInputElement>('.ui-file-upload__input').disabled).toBeTrue();
      expect(text(one('.gallery-upload__notice'))).toBe('Save the product first to upload images');

      const dropzone = one('.gallery-dropzone');
      dropzone.dispatchEvent(new DragEvent('dragover', {
        dataTransfer: transfer([file('a.png')]), bubbles: true, cancelable: true
      }));
      fixture.detectChanges();
      expect(dropzone.classList).not.toContain('gallery-dropzone--active');

      dropzone.dispatchEvent(new DragEvent('drop', {
        dataTransfer: transfer([file('a.png')]), bubbles: true, cancelable: true
      }));
      fixture.detectChanges();

      expect(toast.warning).toHaveBeenCalledOnceWith('Save the product first to upload images');
      expect(uploads().length).toBe(0);
    });

    it('deletes an image and unlinks it from the product', () => {
      openGallery();

      imageAction('side.jpg', 'Delete');

      const remove = httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/12` });
      expect(galleryNames()).toEqual(['front.png', 'side.jpg']);
      remove.flush(null);
      fixture.detectChanges();

      expect(galleryNames()).toEqual(['front.png']);
      const patch = mediaPatch();
      expect(patch.request.body).toEqual({
        imageGallery: [MEDIA_IRI + 11],
        documents: [MEDIA_IRI + 21],
        featuredImage: MEDIA_IRI + 11
      });
      patch.flush(apiProduct());
    });

    it('clears the featured image when the primary image is deleted', () => {
      openGallery();

      imageAction('front.png', 'Delete');
      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/11` }).flush(null);

      const patch = mediaPatch();
      expect(patch.request.body).toEqual({
        imageGallery: [MEDIA_IRI + 12],
        documents: [MEDIA_IRI + 21],
        featuredImage: null
      });
      patch.flush(apiProduct());
    });

    it('keeps the image in the gallery when its deletion fails', () => {
      openGallery();

      imageAction('side.jpg', 'Delete');
      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/12` })
        .flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(galleryNames()).toEqual(['front.png', 'side.jpg']);
      httpMock.expectNone({ method: 'PATCH', url: `${PRODUCTS}/42` });
    });

    it('keeps the featured image when deleting the primary image fails', () => {
      openGallery();

      imageAction('front.png', 'Delete');
      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/11` })
        .flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      save('Save and continue');

      expect((expectUpdate().request.body as Json)['featuredImage']).toBe(MEDIA_IRI + 11);
    });

    it('makes another image the featured image', () => {
      openGallery();

      imageAction('side.jpg', 'Make primary');

      const patch = mediaPatch();
      expect(patch.request.body).toEqual({
        imageGallery: [MEDIA_IRI + 11, MEDIA_IRI + 12],
        documents: [MEDIA_IRI + 21],
        featuredImage: MEDIA_IRI + 12
      });
      patch.flush(apiProduct());
      expect(root.querySelector('.gallery-item__dropdown')).toBeNull();
    });

    it('deletes every image and clears the gallery on the product', () => {
      openGallery();

      click(byText('.gallery-toolbar button', 'Delete all images'));

      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/11` }).flush(null);
      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/12` }).flush(null);
      const patch = mediaPatch();
      expect(patch.request.body).toEqual({
        imageGallery: [],
        documents: [MEDIA_IRI + 21],
        featuredImage: null
      });
      patch.flush(apiProduct());

      expect(galleryNames()).toEqual([]);
      expect(text(one('.empty-state__text'))).toBe('No images');
    });

    it('renames an image and keeps its extension', () => {
      openGallery();

      imageAction('front.png', 'Rename');

      const nameInput = one<HTMLInputElement>('.rename-modal__input');
      expect(nameInput.value).toBe('front');
      expect(text(one('.rename-modal__ext'))).toBe('.png');

      type(nameInput, 'hero');
      click(one('.rename-modal__footer .btn--primary'));

      const request = httpMock.expectOne({ method: 'PATCH', url: `${MEDIA}/11` });
      expect(request.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      expect(request.request.body).toEqual({ filename: 'hero.png' });
      request.flush(media(11, 'hero.png', 'image/png'));

      expect(galleryNames()).toEqual(['hero.png', 'side.jpg']);
      expect(component.isRenameModalOpen()).toBeFalse();
    });

    it('sends nothing when the rename is cancelled or the name is empty', () => {
      openGallery();

      imageAction('front.png', 'Rename');
      type(one<HTMLInputElement>('.rename-modal__input'), '');
      click(one('.rename-modal__footer .btn--primary'));
      httpMock.expectNone({ method: 'PATCH', url: `${MEDIA}/11` });

      click(byText('.rename-modal__footer button', 'Cancel'));

      expect(component.isRenameModalOpen()).toBeFalse();
      expect(galleryNames()).toEqual(['front.png', 'side.jpg']);
      httpMock.expectNone({ method: 'PATCH', url: `${MEDIA}/11` });
    });
  });

  describe('documents', () => {
    function openDocuments(product: Json = apiProduct()): void {
      openExisting(product);
      openTab('Product documents');
    }

    function documentAction(name: string, action: string): void {
      const row = rowWith(DOCUMENTS, name);
      click(one('.actions-trigger', row));
      click(byText('.dropdown-menu__item', action, rowWith(DOCUMENTS, name)));
    }

    function pickDocuments(files: File[]): void {
      const picker = one<HTMLInputElement>('.tab-content input[type="file"]');
      picker.files = transfer(files).files;
      picker.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    function uploads(): TestRequest[] {
      return httpMock.match({ method: 'POST', url: MEDIA });
    }

    it('lists the documents of the product with their file type', () => {
      openDocuments();

      const cells = all('.data-table__cell', rowWith(DOCUMENTS, 'manual.pdf')).map(text);
      expect(cells[1]).toBe('PDF');
      expect(cells[2]).toBe('manual.pdf');
    });

    it('shows an empty message when the product has no documents', () => {
      openDocuments(apiProduct({ documents: [] }));

      expect(text(one(`${DOCUMENTS} .data-table__cell--empty`))).toBe('No documents');
    });

    it('uploads the chosen documents and links them to the product', () => {
      openDocuments();
      const sheet = file('prices.csv', 'text/csv');
      const guide = file('guide.pdf', 'application/pdf');

      pickDocuments([sheet, guide]);

      const requests = uploads();
      expect(requests.length).toBe(2);
      expect((requests[0].request.body as FormData).get('file')).toBe(sheet);
      expect((requests[1].request.body as FormData).get('file')).toBe(guide);

      requests[0].flush(media(22, 'prices.csv', 'text/csv'));
      requests[1].flush(media(23, 'guide.pdf', 'application/pdf'));
      fixture.detectChanges();

      expect(tableRows(DOCUMENTS).map(r => text(all('.data-table__cell', r)[2])))
        .toEqual(['manual.pdf', 'prices.csv', 'guide.pdf']);
      expect(text(all('.data-table__cell', rowWith(DOCUMENTS, 'prices.csv'))[1])).toBe('CSV');

      const patch = httpMock.expectOne({ method: 'PATCH', url: `${PRODUCTS}/42` });
      expect(patch.request.body).toEqual({
        imageGallery: [MEDIA_IRI + 11, MEDIA_IRI + 12],
        documents: [MEDIA_IRI + 21, MEDIA_IRI + 22, MEDIA_IRI + 23],
        featuredImage: MEDIA_IRI + 11
      });
      patch.flush(apiProduct());
    });

    it('links the documents that uploaded when another one in the batch fails', () => {
      openDocuments();

      pickDocuments([file('prices.csv', 'text/csv'), file('broken.pdf', 'application/pdf')]);
      const requests = uploads();
      requests[0].flush(media(22, 'prices.csv', 'text/csv'));
      requests[1].flush({ detail: 'File is empty' }, { status: 400, statusText: 'Bad Request' });

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to upload broken.pdf: File is empty');
      const patch = httpMock.expectOne({ method: 'PATCH', url: `${PRODUCTS}/42` });
      expect((patch.request.body as Json)['documents']).toEqual([MEDIA_IRI + 21, MEDIA_IRI + 22]);
    });

    it('deletes a document from its row menu and unlinks it from the product', () => {
      openDocuments();

      documentAction('manual.pdf', 'Delete');
      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/21` }).flush(null);
      fixture.detectChanges();

      expect(tableRows(DOCUMENTS).length).toBe(0);
      const patch = httpMock.expectOne({ method: 'PATCH', url: `${PRODUCTS}/42` });
      expect(patch.request.body).toEqual({
        imageGallery: [MEDIA_IRI + 11, MEDIA_IRI + 12],
        documents: [],
        featuredImage: MEDIA_IRI + 11
      });
      patch.flush(apiProduct());
    });

    it('keeps the document when its deletion fails', () => {
      openDocuments();

      documentAction('manual.pdf', 'Delete');
      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/21` })
        .flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(tableRows(DOCUMENTS).length).toBe(1);
      httpMock.expectNone({ method: 'PATCH', url: `${PRODUCTS}/42` });
    });

    it('deletes the selected documents in one go', () => {
      openDocuments(apiProduct({
        documents: [
          media(21, 'manual.pdf', 'application/pdf'),
          media(22, 'prices.csv', 'text/csv'),
          media(23, 'guide.pdf', 'application/pdf')
        ]
      }));
      expect(all('.tabbed-section__cta button').map(text)).toEqual(['Add document']);

      click(one('input.checkbox', rowWith(DOCUMENTS, 'manual.pdf')));
      click(one('input.checkbox', rowWith(DOCUMENTS, 'guide.pdf')));
      click(byText('.tabbed-section__cta button', 'Delete selected'));

      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/21` }).flush(null);
      httpMock.expectOne({ method: 'DELETE', url: `${MEDIA}/23` }).flush(null);
      const patch = httpMock.expectOne({ method: 'PATCH', url: `${PRODUCTS}/42` });
      expect((patch.request.body as Json)['documents']).toEqual([MEDIA_IRI + 22]);
      patch.flush(apiProduct());

      expect(tableRows(DOCUMENTS).map(r => text(all('.data-table__cell', r)[2]))).toEqual(['prices.csv']);
      expect(all('.tabbed-section__cta button').map(text)).toEqual(['Add document']);
    });

    it('renames a document and keeps its extension', () => {
      openDocuments();

      documentAction('manual.pdf', 'Rename');
      expect(text(one('.rename-modal__ext'))).toBe('.pdf');
      type(one<HTMLInputElement>('.rename-modal__input'), 'handbook');
      click(one('.rename-modal__footer .btn--primary'));

      const request = httpMock.expectOne({ method: 'PATCH', url: `${MEDIA}/21` });
      expect(request.request.body).toEqual({ filename: 'handbook.pdf' });
      request.flush(media(21, 'handbook.pdf', 'application/pdf'));

      expect(text(all('.data-table__cell', tableRows(DOCUMENTS)[0])[2])).toBe('handbook.pdf');
    });

    it('downloads a document through the API under its file name', () => {
      openDocuments();
      const downloads: string[] = [];
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });

      documentAction('manual.pdf', 'Download');
      httpMock.expectOne({ method: 'GET', url: `${MEDIA}/21` })
        .flush(media(21, 'manual.pdf', 'application/pdf', '/uploads/manual.pdf'));

      const fileRequest = httpMock.expectOne({ method: 'GET', url: `${environment.apiBaseUrl}/uploads/manual.pdf` });
      expect(fileRequest.request.responseType).toBe('blob');
      fileRequest.flush(new Blob(['pdf']));

      expect(downloads).toEqual(['manual.pdf']);
    });
  });

  describe('linked parts', () => {
    function openLinks(tab: 'Alternative parts' | 'Replacement parts' = 'Alternative parts'): void {
      openExisting(apiProduct(), PRODUCT_LINKS);
      openTab(tab);
    }

    function searchBox(): HTMLInputElement {
      return one<HTMLInputElement>(`${AVAILABLE_TABLE} .search-input`);
    }

    it('requests the linked products in one batch', () => {
      create('42');
      expectCategories().flush(collection(CATEGORY_LIST));
      expectAvailable().flush(collection(AVAILABLE));
      httpMock.expectOne(`${PRODUCTS}/42`).flush(apiProduct());
      httpMock.expectOne(r => r.url === LINKS).flush(collection(PRODUCT_LINKS));

      const request = expectLinkedProducts();
      expect(request.request.params.getAll('id[]')).toEqual(['7', '8', '9', '99']);
      expect(request.request.params.get('itemsPerPage')).toBe('4');
      request.flush(collection(LINKED_PRODUCTS));
    });

    it('hides the linked parts and the available products outside the two link tabs', () => {
      openExisting(apiProduct(), PRODUCT_LINKS);

      expect(root.querySelector(AVAILABLE_TABLE)).toBeNull();
      expect(tableRows(LINKED).length).toBe(0);
    });

    it('lists the alternative parts in their sort order', () => {
      openLinks('Alternative parts');

      expect(rowNames(LINKED)).toEqual(['Screw', 'Bolt']);
      expect(text(all('.data-table__cell', rowWith(LINKED, 'Screw'))[2])).toBe('SC-8');
    });

    it('lists the replacement parts, with a placeholder for a product that no longer exists', () => {
      openLinks('Replacement parts');

      expect(rowNames(LINKED)).toEqual(['Rivet', 'Unknown product']);
    });

    it('shows an empty message when the tab has no links', () => {
      openExisting(apiProduct(), [link(103, 9, 'replacement', 1)]);
      openTab('Alternative parts');

      expect(text(one(`${LINKED} .empty-state__text`))).toBe('No alternative parts selected');
    });

    it('offers the available products except the product itself and those already linked', () => {
      openLinks();

      expect(rowNames(AVAILABLE_TABLE)).toEqual(['Nut', 'Washer']);
      expect(text(one('.section-title-header__count'))).toBe('4');
    });

    it('searches the available products by name as the user types', () => {
      openLinks();

      type(searchBox(), 'gasket');

      const request = expectAvailable();
      expect(request.request.params.keys().sort()).toEqual(['itemsPerPage', 'name', 'page']);
      expect(request.request.params.get('name')).toBe('gasket');
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('itemsPerPage')).toBe('13');
      request.flush(collection([listProduct(50, 'Gasket', 'GA-50')]));
      fixture.detectChanges();

      expect(rowNames(AVAILABLE_TABLE)).toEqual(['Gasket']);
      expect(text(one('.section-title-header__count'))).toBe('1');
    });

    it('returns to the paged list when the search is cleared', () => {
      openLinks();
      type(searchBox(), 'gasket');
      expectAvailable().flush(collection([]));

      type(searchBox(), '');

      const request = expectAvailable();
      expect(request.request.params.has('name')).toBeFalse();
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('itemsPerPage')).toBe('13');
      request.flush(collection(AVAILABLE));
    });

    it('requests the chosen page of available products', () => {
      openExisting(apiProduct(), PRODUCT_LINKS, AVAILABLE);
      openTab('Alternative parts');

      fixture.debugElement.query(By.directive(TableFooterComponent)).triggerEventHandler('pageChange', 2);

      const request = expectAvailable();
      expect(request.request.params.get('page')).toBe('2');
      expect(request.request.params.get('itemsPerPage')).toBe('13');
      request.flush(collection([listProduct(60, 'Spring', 'SP-60')], 14));
      fixture.detectChanges();

      expect(rowNames(AVAILABLE_TABLE)).toEqual(['Spring']);
    });

    it('requests the chosen page while a search is active', () => {
      openLinks();
      type(searchBox(), 'gasket');
      expectAvailable().flush(collection([listProduct(50, 'Gasket', 'GA-50')], 40));

      fixture.debugElement.query(By.directive(TableFooterComponent)).triggerEventHandler('pageChange', 2);

      const request = expectAvailable();
      expect(request.request.params.get('name')).toBe('gasket');
      expect(request.request.params.get('page')).toBe('2');
    });

    it('sorts the available products by name on the server and returns to the first page', () => {
      openLinks();
      fixture.debugElement.query(By.directive(TableFooterComponent)).triggerEventHandler('pageChange', 2);
      expectAvailable().flush(collection(AVAILABLE, 40));
      fixture.detectChanges();

      click(byText('th', 'Name', one(AVAILABLE_TABLE)));

      const request = expectAvailable();
      expect(request.request.params.get('order[name]')).toBe('asc');
      expect(request.request.params.get('page')).toBe('1');
    });

    it('offers no sort on the linked parts, which are listed in their sort order', () => {
      openLinks('Alternative parts');

      expect(all('.data-table__header-cell--sortable').map(text)).toEqual(['Name']);
    });

    it('adds a product as an alternative after the last sort position', () => {
      openLinks('Alternative parts');

      click(byText('button', 'Add as alternative', rowWith(AVAILABLE_TABLE, 'Nut')));

      const request = httpMock.expectOne({ method: 'POST', url: LINKS });
      expect(request.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(request.request.body).toEqual({
        parentProductId: 42,
        childProductId: 30,
        relationType: 'alternative',
        ord: 3
      });
      request.flush(link(105, 30, 'alternative', 3));
      fixture.detectChanges();

      expect(rowNames(LINKED)).toEqual(['Screw', 'Bolt', 'Nut']);
      expect(rowNames(AVAILABLE_TABLE)).toEqual(['Washer']);
    });

    it('adds a product as a replacement from the replacement tab', () => {
      openLinks('Replacement parts');

      click(byText('button', 'Add as replacement', rowWith(AVAILABLE_TABLE, 'Washer')));

      const request = httpMock.expectOne({ method: 'POST', url: LINKS });
      expect(request.request.body).toEqual({
        parentProductId: 42,
        childProductId: 31,
        relationType: 'replacement',
        ord: 3
      });
      request.flush(link(106, 31, 'replacement', 3));
      fixture.detectChanges();

      expect(rowNames(LINKED)).toEqual(['Rivet', 'Unknown product', 'Washer']);
    });

    it('adds all selected products with consecutive sort positions', () => {
      openLinks('Alternative parts');
      expect(root.querySelector(`${AVAILABLE_TABLE} .btn--secondary`)).toBeNull();

      click(one('input.checkbox', rowWith(AVAILABLE_TABLE, 'Nut')));
      click(one('input.checkbox', rowWith(AVAILABLE_TABLE, 'Washer')));
      click(byText('button', 'Add selected as alternative', one(AVAILABLE_TABLE)));

      const requests = httpMock.match({ method: 'POST', url: LINKS });
      expect(requests.map(r => r.request.body)).toEqual([
        { parentProductId: 42, childProductId: 30, relationType: 'alternative', ord: 3 },
        { parentProductId: 42, childProductId: 31, relationType: 'alternative', ord: 4 }
      ]);
      requests[0].flush(link(105, 30, 'alternative', 3));
      requests[1].flush(link(106, 31, 'alternative', 4));
      fixture.detectChanges();

      expect(rowNames(LINKED)).toEqual(['Screw', 'Bolt', 'Nut', 'Washer']);
      expect(rowNames(AVAILABLE_TABLE)).toEqual([]);
      expect(root.querySelector(`${AVAILABLE_TABLE} .btn--secondary`)).toBeNull();
    });

    it('reports the backend detail and keeps the product available when adding fails', () => {
      openLinks('Alternative parts');

      click(byText('button', 'Add as alternative', rowWith(AVAILABLE_TABLE, 'Nut')));
      httpMock.expectOne({ method: 'POST', url: LINKS }).flush(
        { detail: 'This product is already linked.' },
        { status: 422, statusText: 'Unprocessable Entity' }
      );
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Could not add Nut: This product is already linked.');
      expect(rowNames(LINKED)).toEqual(['Screw', 'Bolt']);
      expect(rowNames(AVAILABLE_TABLE)).toEqual(['Nut', 'Washer']);
    });

    it('removes a link and offers the product again', () => {
      openLinks('Alternative parts');

      click(byText('button', 'Remove', rowWith(LINKED, 'Bolt')));

      httpMock.expectOne({ method: 'DELETE', url: `${LINKS}/101` }).flush(null);
      fixture.detectChanges();

      expect(rowNames(LINKED)).toEqual(['Screw']);
      expect(rowNames(AVAILABLE_TABLE)).toEqual(['Bolt', 'Nut', 'Washer']);
    });

    it('reports the backend detail and keeps the link when removing fails', () => {
      openLinks('Alternative parts');

      click(byText('button', 'Remove', rowWith(LINKED, 'Bolt')));
      httpMock.expectOne({ method: 'DELETE', url: `${LINKS}/101` }).flush(
        { detail: 'Not allowed' },
        { status: 403, statusText: 'Forbidden' }
      );
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Could not remove link: Not allowed');
      expect(rowNames(LINKED)).toEqual(['Screw', 'Bolt']);
    });

    it('removes the selected links of the active tab', () => {
      openLinks('Replacement parts');
      expect(root.querySelector('.tabbed-section__cta')).toBeNull();

      click(one('input.checkbox', rowWith(LINKED, 'Rivet')));
      click(one('input.checkbox', rowWith(LINKED, 'Unknown product')));
      click(byText('.tabbed-section__cta button', 'Remove selected'));

      httpMock.expectOne({ method: 'DELETE', url: `${LINKS}/103` }).flush(null);
      httpMock.expectOne({ method: 'DELETE', url: `${LINKS}/104` }).flush(null);
      fixture.detectChanges();

      expect(rowNames(LINKED)).toEqual([]);
      expect(text(one(`${LINKED} .empty-state__text`))).toBe('No replacement parts selected');
      expect(root.querySelector('.tabbed-section__cta')).toBeNull();
    });
  });
});
