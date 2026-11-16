import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { CountryService } from './country.service';
import { DeliveryPriceService } from './delivery-price.service';
import { DeliveryTypeService } from './delivery-type.service';
import { DiscountService } from './discount.service';
import { FuelSurchargeService } from './fuel-surcharge.service';
import { PackagingPriceService } from './packaging-price.service';
import { PaymentTypeService } from './payment-type.service';
import { ProductCategoryService } from './product-category.service';
import { ProductDiscountService } from './product-discount.service';
import { ProductProductLinkService } from './product-product-link.service';
import { ProductService } from './product.service';
import { TaxTypeService } from './tax-type.service';
import { UserService } from './user.service';
import { WarehouseService } from './warehouse.service';

const API = `${environment.apiBaseUrl}${environment.apiPath}`;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type Params = Record<string, string | number | boolean>;

/** The five operations every plain resource service offers, under its own method names. */
interface CrudConfig {
  name: string;
  resource: string;
  service: unknown;
  list: (s: any, params?: Params) => Observable<unknown>;
  get: (s: any, id: string) => Observable<unknown>;
  create: (s: any, body: any) => Observable<unknown>;
  update: (s: any, id: string, body: any) => Observable<unknown>;
  remove: (s: any, id: string) => Observable<unknown>;
  /** A body the service sends on unchanged. */
  body: Record<string, unknown>;
  /** Cached "all records" lookup, with the query it sends. */
  all?: { load: (s: any) => Observable<unknown>; query: Record<string, string> };
}

const SERVICES: CrudConfig[] = [
  {
    name: 'CountryService', resource: 'countries', service: CountryService,
    list: (s, p) => s.getCountries(p), get: (s, id) => s.getCountryById(id),
    create: (s, b) => s.createCountry(b), update: (s, id, b) => s.updateCountry(id, b),
    remove: (s, id) => s.deleteCountry(id),
    body: { name: 'Austria', code: 'AT', dhlZone: 1, taxType: '/api/v1/tax_types/2' },
    all: { load: s => s.getAllCountries(), query: { page: '1', itemsPerPage: '30', 'order[name]': 'asc' } }
  },
  {
    name: 'WarehouseService', resource: 'warehouses', service: WarehouseService,
    list: (s, p) => s.getWarehouses(p), get: (s, id) => s.getWarehouseById(id),
    create: (s, b) => s.createWarehouse(b), update: (s, id, b) => s.updateWarehouse(id, b),
    remove: (s, id) => s.deleteWarehouse(id),
    body: { name: 'Main warehouse', isActive: true }
  },
  {
    name: 'TaxTypeService', resource: 'tax_types', service: TaxTypeService,
    list: (s, p) => s.getTaxTypes(p), get: (s, id) => s.getTaxTypeById(id),
    create: (s, b) => s.createTaxType(b), update: (s, id, b) => s.updateTaxType(id, b),
    remove: (s, id) => s.deleteTaxType(id),
    body: { name: 'VAT 20', percent: '20' },
    all: { load: s => s.getAllTaxTypes(), query: { page: '1', itemsPerPage: '100' } }
  },
  {
    name: 'DiscountService', resource: 'discounts', service: DiscountService,
    list: (s, p) => s.getDiscounts(p), get: (s, id) => s.getDiscountById(id),
    create: (s, b) => s.createDiscount(b), update: (s, id, b) => s.updateDiscount(id, b),
    remove: (s, id) => s.deleteDiscount(id),
    body: { name: 'Key accounts', adjustmentPercent: '-10', isActive: true }
  },
  {
    name: 'FuelSurchargeService', resource: 'fuel_surcharges', service: FuelSurchargeService,
    list: (s, p) => s.getFuelSurcharges(p), get: (s, id) => s.getFuelSurchargeById(id),
    create: (s, b) => s.createFuelSurcharge(b), update: (s, id, b) => s.updateFuelSurcharge(id, b),
    remove: (s, id) => s.deleteFuelSurcharge(id),
    body: { date: '2026-11-01', value: '12.5', deliveryType: '/api/v1/delivery_types/3' }
  },
  {
    name: 'PackagingPriceService', resource: 'packaging_prices', service: PackagingPriceService,
    list: (s, p) => s.getPackagingPrices(p), get: (s, id) => s.getPackagingPriceById(id),
    create: (s, b) => s.createPackagingPrice(b), update: (s, id, b) => s.updatePackagingPrice(id, b),
    remove: (s, id) => s.deletePackagingPrice(id),
    body: { name: 'Pallet', price: '25.00' }
  },
  {
    name: 'DeliveryTypeService', resource: 'delivery_types', service: DeliveryTypeService,
    list: (s, p) => s.getDeliveryTypes(p), get: (s, id) => s.getDeliveryTypeById(id),
    create: (s, b) => s.createDeliveryType(b), update: (s, id, b) => s.updateDeliveryType(id, b),
    remove: (s, id) => s.deleteDeliveryType(id),
    body: { name: 'DHL Express', isActive: true, grossFactor: '1.2' },
    all: { load: s => s.getAllDeliveryTypes(), query: { page: '1', itemsPerPage: '100' } }
  },
  {
    name: 'PaymentTypeService', resource: 'payment_types', service: PaymentTypeService,
    list: (s, p) => s.getPaymentTypes(p), get: (s, id) => s.getPaymentTypeById(id),
    create: (s, b) => s.createPaymentType(b), update: (s, id, b) => s.updatePaymentType(id, b),
    remove: (s, id) => s.deletePaymentType(id),
    body: { name: 'Invoice', isActive: true, paymentFee: '0' },
    all: { load: s => s.getAllPaymentTypes(), query: { page: '1', itemsPerPage: '100' } }
  },
  {
    name: 'ProductCategoryService', resource: 'product_groups', service: ProductCategoryService,
    list: (s, p) => s.getProductCategories(p), get: (s, id) => s.getProductCategoryById(id),
    create: (s, b) => s.createProductCategory(b), update: (s, id, b) => s.updateProductCategory(id, b),
    remove: (s, id) => s.deleteProductCategory(id),
    body: { name: 'Bearings' },
    all: { load: s => s.getAllProductCategories(), query: { page: '1', itemsPerPage: '100' } }
  },
  {
    name: 'ProductService', resource: 'products', service: ProductService,
    list: (s, p) => s.getProducts(p), get: (s, id) => s.getProductById(id),
    create: (s, b) => s.createProduct(b), update: (s, id, b) => s.updateProduct(id, b),
    remove: (s, id) => s.deleteProduct(id),
    body: { name: 'Bolt M8', isActive: true, inStock: false }
  },
  {
    name: 'UserService', resource: 'users', service: UserService,
    list: (s, p) => s.getUsers(p), get: (s, id) => s.getUserById(id),
    create: (s, b) => s.createUser(b), update: (s, id, b) => s.updateUser(id, b),
    remove: (s, id) => s.deleteUser(id),
    body: { email: 'jane@example.com', firstName: 'Jane', lastName: 'Doe', roles: ['ROLE_CLIENT'] }
  },
  {
    name: 'DeliveryPriceService', resource: 'delivery_prices', service: DeliveryPriceService,
    list: (s, p) => s.getDeliveryPrices(p), get: (s, id) => s.getDeliveryPriceById(id),
    create: (s, b) => s.createDeliveryPrice(b), update: (s, id, b) => s.updateDeliveryPrice(id, b),
    remove: (s, id) => s.deleteDeliveryPrice(id),
    body: { name: 'Zone 1 up to 5 kg', deliveryType: '/api/v1/delivery_types/3', dhlZone: 1, deliveryDays: 2, priceBase: '9.90' }
  }
];

describe('Resource HTTP services', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  for (const config of SERVICES) {
    describe(config.name, () => {
      const url = `${API}/${config.resource}`;
      let service: any;

      beforeEach(() => {
        service = TestBed.inject(config.service as any);
      });

      it('lists page 1 with 30 items by default and returns member and totalItems', () => {
        let result: any;
        config.list(service).subscribe(value => (result = value));

        const req = httpMock.expectOne(r => r.url === url);
        expect(req.request.method).toBe('GET');
        expect(req.request.headers.get('Accept')).toBe('application/ld+json');
        expect(req.request.params.keys().sort()).toEqual(['itemsPerPage', 'page']);
        expect(req.request.params.get('page')).toBe('1');
        expect(req.request.params.get('itemsPerPage')).toBe('30');
        req.flush({ member: [{ id: 1 }, { id: 2 }], totalItems: 62 });

        expect(result.member).toEqual([{ id: 1 }, { id: 2 }]);
        expect(result.totalItems).toBe(62);
      });

      it('sends the page, page size, sort and filters it is given', () => {
        config.list(service, { page: 3, itemsPerPage: 50, 'order[name]': 'desc', name: 'abc', isActive: true }).subscribe();

        const req = httpMock.expectOne(r => r.url === url);
        expect(req.request.params.get('page')).toBe('3');
        expect(req.request.params.get('itemsPerPage')).toBe('50');
        expect(req.request.params.get('order[name]')).toBe('desc');
        expect(req.request.params.get('name')).toBe('abc');
        expect(req.request.params.get('isActive')).toBe('true');
        req.flush({ member: [], totalItems: 0 });
      });

      it('reads one record by id', () => {
        let result: unknown;
        config.get(service, '7').subscribe(value => (result = value));

        const req = httpMock.expectOne(`${url}/7`);
        expect(req.request.method).toBe('GET');
        expect(req.request.headers.get('Accept')).toBe('application/ld+json');
        req.flush({ id: 7, ...config.body });

        expect(result).toEqual({ id: 7, ...config.body });
      });

      it('creates with POST as application/ld+json', () => {
        let result: unknown;
        config.create(service, config.body).subscribe(value => (result = value));

        const req = httpMock.expectOne(url);
        expect(req.request.method).toBe('POST');
        expect(req.request.headers.get('Content-Type')).toBe('application/ld+json');
        expect(req.request.body).toEqual(config.body);
        req.flush({ id: 8, ...config.body }, { status: 201, statusText: 'Created' });

        expect(result).toEqual({ id: 8, ...config.body });
      });

      it('updates with PATCH as application/merge-patch+json', () => {
        config.update(service, '7', config.body).subscribe();

        const req = httpMock.expectOne(`${url}/7`);
        expect(req.request.method).toBe('PATCH');
        expect(req.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
        expect(req.request.headers.get('Accept')).toBe('application/ld+json');
        expect(req.request.body).toEqual(config.body);
        req.flush({ id: 7, ...config.body });
      });

      it('deletes by id', () => {
        let completed = false;
        config.remove(service, '7').subscribe({ complete: () => (completed = true) });

        const req = httpMock.expectOne(`${url}/7`);
        expect(req.request.method).toBe('DELETE');
        req.flush(null, { status: 204, statusText: 'No Content' });

        expect(completed).toBeTrue();
      });

      it('passes list, read, write and delete errors on to the caller', () => {
        const calls: Array<[number, Observable<unknown>]> = [
          [500, config.list(service)],
          [404, config.get(service, '7')],
          [422, config.create(service, config.body)],
          [403, config.update(service, '7', config.body)],
          [409, config.remove(service, '7')]
        ];
        for (const [status, call] of calls) {
          let error: HttpErrorResponse | undefined;
          call.subscribe({ error: (e: HttpErrorResponse) => (error = e) });
          httpMock.expectOne(() => true).flush({ detail: 'Refused' }, { status, statusText: 'Error' });
          expect(error?.status).withContext(String(status)).toBe(status);
          expect(error?.error.detail).toBe('Refused');
        }
      });

      if (config.all) {
        const all = config.all;

        describe('cached lookup of all records', () => {
          function expectLookup() {
            const req = httpMock.expectOne(r => r.url === url && r.method === 'GET');
            const sent: Record<string, string> = {};
            req.request.params.keys().forEach(key => (sent[key] = req.request.params.get(key)!));
            expect(sent).toEqual(all.query);
            return req;
          }

          it('asks the API once and serves later callers from the answer', () => {
            const results: unknown[] = [];
            all.load(service).subscribe(value => results.push(value));
            all.load(service).subscribe(value => results.push(value));
            expectLookup().flush({ member: [{ id: 1 }], totalItems: 1 });
            all.load(service).subscribe(value => results.push(value));

            expect(results).toEqual(Array(3).fill({ member: [{ id: 1 }], totalItems: 1 }));
          });

          it('does not keep a failed answer', () => {
            let error: HttpErrorResponse | undefined;
            all.load(service).subscribe({ error: (e: HttpErrorResponse) => (error = e) });
            expectLookup().flush({}, { status: 503, statusText: 'Unavailable' });
            expect(error?.status).toBe(503);

            let result: any;
            all.load(service).subscribe(value => (result = value));
            expectLookup().flush({ member: [{ id: 2 }], totalItems: 1 });
            expect(result.member).toEqual([{ id: 2 }]);
          });

          const writes: Array<[string, (s: any) => Observable<unknown>]> = [
            ['create', s => config.create(s, config.body)],
            ['update', s => config.update(s, '7', config.body)],
            ['delete', s => config.remove(s, '7')]
          ];
          for (const [label, write] of writes) {
            it(`reads again after a ${label}`, () => {
              all.load(service).subscribe();
              expectLookup().flush({ member: [{ id: 1 }], totalItems: 1 });

              write(service).subscribe();
              httpMock.expectOne(r => r.method !== 'GET').flush({ id: 7 });

              let result: any;
              all.load(service).subscribe(value => (result = value));
              expectLookup().flush({ member: [{ id: 1 }, { id: 7 }], totalItems: 2 });
              expect(result.totalItems).toBe(2);
            });
          }

          it('keeps the cached answer when a write fails', () => {
            all.load(service).subscribe();
            expectLookup().flush({ member: [{ id: 1 }], totalItems: 1 });

            config.update(service, '7', config.body).subscribe({ error: () => {} });
            httpMock.expectOne(r => r.method === 'PATCH').flush({}, { status: 422, statusText: 'Unprocessable Content' });

            let result: any;
            all.load(service).subscribe(value => (result = value));
            expect(result.totalItems).toBe(1);
          });
        });
      }
    });
  }

  describe('DeliveryPriceService payload', () => {
    let service: DeliveryPriceService;
    const url = `${API}/delivery_prices`;

    beforeEach(() => (service = TestBed.inject(DeliveryPriceService)));

    function sentOnCreate(input: Record<string, unknown>): Record<string, unknown> {
      service.createDeliveryPrice(input as any).subscribe();
      const req = httpMock.expectOne(url);
      req.flush({});
      return req.request.body;
    }

    it('sends the delivery type as an IRI whether it is given as object, id or IRI', () => {
      expect(sentOnCreate({ deliveryType: { id: 3, name: 'DHL' }, dhlZone: 1, deliveryDays: 1 })['deliveryType'])
        .toBe('/api/v1/delivery_types/3');
      expect(sentOnCreate({ deliveryType: '3', dhlZone: 1, deliveryDays: 1 })['deliveryType'])
        .toBe('/api/v1/delivery_types/3');
      expect(sentOnCreate({ deliveryType: '/api/v1/delivery_types/3', dhlZone: 1, deliveryDays: 1 })['deliveryType'])
        .toBe('/api/v1/delivery_types/3');
    });

    it('sends null for a cleared delivery type', () => {
      expect(sentOnCreate({ deliveryType: '', dhlZone: 1, deliveryDays: 1 })['deliveryType']).toBeNull();
      expect(sentOnCreate({ deliveryType: null, dhlZone: 1, deliveryDays: 1 })['deliveryType']).toBeNull();
    });

    it('sends decimal amounts as strings', () => {
      const body = sentOnCreate({
        sizeFrom: 0, sizeTo: 5.5, priceBase: 9.9, stepStartsAt: 5, forEveryNextSize: 1, priceBaseStep: 0.75,
        dhlZone: 1, deliveryDays: 1
      });

      expect(body).toEqual(jasmine.objectContaining({
        sizeFrom: '0', sizeTo: '5.5', priceBase: '9.9', stepStartsAt: '5', forEveryNextSize: '1', priceBaseStep: '0.75'
      }));
    });

    it('sends zone and delivery days as integers, or null when emptied', () => {
      expect(sentOnCreate({ dhlZone: '4', deliveryDays: '2' })).toEqual({ dhlZone: 4, deliveryDays: 2 });
      expect(sentOnCreate({ dhlZone: 4, deliveryDays: 2 })).toEqual({ dhlZone: 4, deliveryDays: 2 });
      expect(sentOnCreate({ dhlZone: '', deliveryDays: '' })).toEqual({ dhlZone: null, deliveryDays: null });
      expect(sentOnCreate({ dhlZone: 'x', deliveryDays: 'y' })).toEqual({ dhlZone: null, deliveryDays: null });
    });

    it('leaves out the fields the API does not accept', () => {
      const body = sentOnCreate({
        id: 5, legacyId: 99, createdAt: '2026-01-01', updatedAt: '2026-01-02', selected: true,
        name: 'Zone 1', dhlZone: 1, deliveryDays: 1
      });

      expect(body).toEqual({ name: 'Zone 1', dhlZone: 1, deliveryDays: 1 });
    });

    it('does not erase delivery days on an update that does not mention them', () => {
      service.updateDeliveryPrice('5', { name: 'Zone 1', dhlZone: 2 } as any).subscribe();

      const req = httpMock.expectOne(`${url}/5`);
      expect(req.request.body).toEqual({ name: 'Zone 1', dhlZone: 2 });
      req.flush({});
    });
  });

  describe('decimal fields of delivery and payment types', () => {
    it('sends gross factor and maximum weight as strings', () => {
      TestBed.inject(DeliveryTypeService)
        .createDeliveryType({ name: 'Freight', grossFactor: 1.25, maxWeight: 300 } as any).subscribe();

      const req = httpMock.expectOne(`${API}/delivery_types`);
      expect(req.request.body).toEqual({ name: 'Freight', grossFactor: '1.25', maxWeight: '300' });
      req.flush({});
    });

    it('sends payment fee and cart limits as strings', () => {
      TestBed.inject(PaymentTypeService)
        .updatePaymentType('2', { paymentFee: 1.5, minCartTotal: 0, maxCartTotal: 5000 } as any).subscribe();

      const req = httpMock.expectOne(`${API}/payment_types/2`);
      expect(req.request.body).toEqual({ paymentFee: '1.5', minCartTotal: '0', maxCartTotal: '5000' });
      req.flush({});
    });
  });

  describe('ProductService', () => {
    let service: ProductService;
    const url = `${API}/products`;

    beforeEach(() => (service = TestBed.inject(ProductService)));

    it('loads a set of products by id in one request sized to the set', () => {
      service.getProductsByIds([4, '9', 12]).subscribe();

      const req = httpMock.expectOne(r => r.url === url);
      expect(req.request.params.getAll('id[]')).toEqual(['4', '9', '12']);
      expect(req.request.params.get('itemsPerPage')).toBe('3');
      req.flush({ member: [], totalItems: 0 });
    });

    it('searches by name', () => {
      service.searchProducts('bolt m8').subscribe();

      const req = httpMock.expectOne(r => r.url === url);
      expect(req.request.params.get('name')).toBe('bolt m8');
      req.flush({ member: [], totalItems: 0 });
    });

    it('exports to Excel as a blob', () => {
      let blob: Blob | undefined;
      service.exportToExcel('name', 'desc', 'bolt').subscribe(value => (blob = value));

      const req = httpMock.expectOne(r => r.url === `${environment.apiBaseUrl}/api/products/export/excel`);
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('Accept')).toBe(XLSX);
      expect(req.request.responseType).toBe('blob');
      expect(req.request.params.get('order[name]')).toBe('desc');
      expect(req.request.params.get('name')).toBe('bolt');
      req.flush(new Blob(['x'], { type: XLSX }));

      expect(blob instanceof Blob).toBeTrue();
      expect(blob?.size).toBe(1);
    });

    it('exports without parameters when none are given', () => {
      service.exportToExcel().subscribe();

      const req = httpMock.expectOne(r => r.url === `${environment.apiBaseUrl}/api/products/export/excel`);
      expect(req.request.params.keys()).toEqual([]);
      req.flush(new Blob());
    });
  });

  describe('UserService', () => {
    let service: UserService;

    beforeEach(() => (service = TestBed.inject(UserService)));

    it('sends an invitation to the invitations resource', () => {
      const invitation = {
        email: 'new@example.com', firstName: 'New', lastName: 'User',
        roles: ['ROLE_CLIENT'], client: '/api/v1/clients/4'
      };
      service.inviteUser(invitation).subscribe();

      const req = httpMock.expectOne(`${API}/user_invitations`);
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(req.request.body).toEqual(invitation);
      req.flush({}, { status: 201, statusText: 'Created' });
    });

    it('sends the current password along with a change of the own password', () => {
      service.updateUser('1', { plainPassword: 'NewPassw0rd', currentPassword: 'OldPassw0rd' } as any).subscribe();

      const req = httpMock.expectOne(`${API}/users/1`);
      expect(req.request.body).toEqual({ plainPassword: 'NewPassw0rd', currentPassword: 'OldPassw0rd' });
      req.flush({});
    });

    it('exports to Excel as a blob', () => {
      let blob: Blob | undefined;
      service.exportToExcel('email', 'asc').subscribe(value => (blob = value));

      const req = httpMock.expectOne(r => r.url === `${environment.apiBaseUrl}/api/users/export/excel`);
      expect(req.request.headers.get('Accept')).toBe(XLSX);
      expect(req.request.responseType).toBe('blob');
      expect(req.request.params.get('order[email]')).toBe('asc');
      req.flush(new Blob(['xy']));

      expect(blob?.size).toBe(2);
    });
  });

  describe('link resources', () => {
    it('lists the products of a discount, 100 at a time by default', () => {
      const service = TestBed.inject(ProductDiscountService);
      service.getByDiscountId('12').subscribe();
      service.getByDiscountId('12', 2, 50).subscribe();

      const [first, second] = httpMock.match(r => r.url === `${API}/product_discounts`);
      expect(first.request.params.get('discountId')).toBe('12');
      expect(first.request.params.get('page')).toBe('1');
      expect(first.request.params.get('itemsPerPage')).toBe('100');
      expect(second.request.params.get('page')).toBe('2');
      expect(second.request.params.get('itemsPerPage')).toBe('50');
      first.flush({ member: [], totalItems: 0 });
      second.flush({ member: [], totalItems: 0 });
    });

    it('adds and removes a product of a discount', () => {
      const service = TestBed.inject(ProductDiscountService);
      service.createProductDiscount({ discountId: 12, productId: 5 } as any).subscribe();
      service.deleteProductDiscount('44').subscribe();

      const create = httpMock.expectOne(`${API}/product_discounts`);
      expect(create.request.method).toBe('POST');
      expect(create.request.body).toEqual({ discountId: 12, productId: 5 });
      create.flush({});
      const remove = httpMock.expectOne(`${API}/product_discounts/44`);
      expect(remove.request.method).toBe('DELETE');
      remove.flush(null);
    });

    it('lists, adds and removes the linked parts of a product', () => {
      const service = TestBed.inject(ProductProductLinkService);
      service.getByParentProductId('8').subscribe();
      service.createLink({ parentProductId: 8, childProductId: 9 } as any).subscribe();
      service.deleteLink('3').subscribe();

      const list = httpMock.expectOne(r => r.url === `${API}/product_product_links` && r.method === 'GET');
      expect(list.request.params.get('parentProductId')).toBe('8');
      expect(list.request.params.get('page')).toBe('1');
      expect(list.request.params.get('itemsPerPage')).toBe('100');
      list.flush({ member: [], totalItems: 0 });
      const create = httpMock.expectOne(r => r.url === `${API}/product_product_links` && r.method === 'POST');
      expect(create.request.body).toEqual({ parentProductId: 8, childProductId: 9 });
      create.flush({});
      const remove = httpMock.expectOne(`${API}/product_product_links/3`);
      expect(remove.request.method).toBe('DELETE');
      remove.flush(null);
    });
  });
});
