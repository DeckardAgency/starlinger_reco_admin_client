import { fakeAsync, tick } from '@angular/core/testing';
import { HttpTestingController, TestRequest } from '@angular/common/http/testing';

import { environment } from '@env/environment';
import { CountriesEditComponent } from './countries/edit/countries-edit.component';
import { DeliveryPricesEditComponent } from './delivery-prices/edit/delivery-prices-edit.component';
import { DeliveryTypesEditComponent } from './delivery-types/edit/delivery-types-edit.component';
import { DiscountsEditComponent } from './discounts/edit/discounts-edit.component';
import { FuelSurchargesEditComponent } from './fuel-surcharges/edit/fuel-surcharges-edit.component';
import { PackagingPricesEditComponent } from './packaging-prices/edit/packaging-prices-edit.component';
import { PaymentTypesEditComponent } from './payment-types/edit/payment-types-edit.component';
import { TaxTypesEditComponent } from './tax-types/edit/tax-types-edit.component';
import { WarehousesEditComponent } from './warehouses/edit/warehouses-edit.component';
import {
  API,
  CREATED_ID,
  CrudEditConfig,
  EditPage,
  EditTestContext,
  RECORD_ID,
  configureEditScreen,
  expectRequest,
  expectedNavigation,
  flushAll,
  iri,
  openScreen
} from './crud-edits.testing';

const JSON_LD = 'application/ld+json';
const MERGE_PATCH = 'application/merge-patch+json';
const MEDIA_URL = `${environment.apiBaseUrl}/api/v1/media_items`;

const TAX_TYPES = {
  totalItems: 2,
  member: [
    { id: 1, name: 'Reduced', percent: '10.00' },
    { id: 2, name: 'Standard', percent: '20.00' }
  ]
};

const DELIVERY_TYPES = {
  totalItems: 2,
  member: [
    { id: 1, name: 'DHL Express', isActive: true },
    { id: 2, name: 'Pickup', isActive: false }
  ]
};

const CLIENTS = {
  totalItems: 2,
  member: [
    { id: 3, name: 'Acme' },
    { id: 4, name: 'Borealis' }
  ]
};

const PLAN_DOCUMENT = { id: 11, filename: 'plan.pdf', mimeType: 'application/pdf', fileSize: 2048 };

const flushTaxTypes = (http: HttpTestingController): void =>
  expectRequest(http, 'GET', `${API}/tax_types`).flush(TAX_TYPES);

const flushDeliveryTypes = (http: HttpTestingController): void =>
  expectRequest(http, 'GET', `${API}/delivery_types`).flush(DELIVERY_TYPES);

const flushClients = (http: HttpTestingController): void =>
  expectRequest(http, 'GET', `${API}/clients`).flush(CLIENTS);

const flushNoProducts = (http: HttpTestingController): void => {
  flushAll(http, 'GET', `${API}/product_discounts`, { totalItems: 0, member: [] });
};

const STAYS_ON_SAVE = { create: 'created-edit', update: 'stay' } as const;
const LIST_ON_CONTINUE = { create: 'list', update: 'list' } as const;

const taxTypes: CrudEditConfig = {
  name: 'Tax types',
  component: TaxTypesEditComponent,
  resource: 'tax_types',
  route: '/admin/tax-types',
  titles: { create: 'New tax type', edit: 'Edit tax type' },
  record: { id: 7, name: 'Standard VAT', percent: '20.00', remoteId: null, isActive: true },
  loadedInputs: { Name: 'Standard VAT', Percent: '20.00' },
  fill: page => {
    page.type('Name', 'Reduced VAT');
    page.type('Percent', '9.5');
  },
  createBody: { name: 'Reduced VAT', percent: '9.5' },
  updateBody: { name: 'Standard VAT', percent: '20' },
  requiredErrors: ['Name is required'],
  saveErrorToast: 'Failed to save tax type',
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE
};

const packagingPrices: CrudEditConfig = {
  name: 'Packaging prices',
  component: PackagingPricesEditComponent,
  resource: 'packaging_prices',
  route: '/admin/packaging-prices',
  titles: { create: 'New option', edit: 'Edit option' },
  record: { id: 7, name: 'Pallet', sizeFrom: '10', sizeTo: '50', priceBase: '35.00' },
  loadedInputs: { Name: 'Pallet', 'Size from': '10', 'Size to': '50', 'Price base': '35.00' },
  fill: page => {
    page.type('Name', 'Small box');
    page.type('Size from', '0.5');
    page.type('Size to', '2');
    page.type('Price base', '4.50');
  },
  createBody: { name: 'Small box', sizeFrom: '0.5', sizeTo: '2', priceBase: '4.50' },
  updateBody: { name: 'Pallet', sizeFrom: '10', sizeTo: '50', priceBase: '35.00' },
  requiredErrors: ['Name is required', 'Price base is required'],
  saveErrorToast: 'Failed to save packaging price',
  afterSave: { create: 'list', update: 'list' },
  discard: true
};

const countries: CrudEditConfig = {
  name: 'Countries',
  component: CountriesEditComponent,
  resource: 'countries',
  route: '/admin/countries',
  titles: { create: 'New country', edit: 'Edit country' },
  lookups: flushTaxTypes,
  record: { id: 7, name: 'Austria', code: 'AT', dhlZone: 1, taxType: { id: 2, name: 'Standard', percent: '20.00' } },
  loadedInputs: { Name: 'Austria', Code: 'AT' },
  loadedSelections: { 'DHL zone': ['Zone 1'], 'Tax type': ['Standard (20.00%)'] },
  fill: page => {
    page.select('DHL zone', '3');
    page.select('Tax type', '1');
    page.type('Name', 'Croatia');
    page.type('Code', 'HR');
  },
  createBody: { name: 'Croatia', code: 'HR', dhlZone: 3, taxType: iri('tax_types', 1) },
  updateBody: { name: 'Austria', code: 'AT', dhlZone: 1, taxType: iri('tax_types', 2) },
  requiredErrors: ['Tax type is required', 'Name is required', 'Code is required'],
  saveErrorToast: 'Failed to save country',
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE
};

const fuelSurcharges: CrudEditConfig = {
  name: 'Fuel surcharges',
  component: FuelSurchargesEditComponent,
  resource: 'fuel_surcharges',
  route: '/admin/fuel-surcharges',
  titles: { create: 'Add fuel surcharge', edit: 'Edit fuel surcharge' },
  lookups: flushDeliveryTypes,
  record: {
    id: 7,
    date: '2026-06-01T00:00:00+00:00',
    fuelSurcharge: '12.5000',
    name: 'June',
    deliveryType: iri('delivery_types', 1)
  },
  loadedInputs: { Date: '2026-06-01', Surcharge: '12.5000', Name: 'June' },
  loadedSelections: { 'Delivery type': ['DHL Express'] },
  fill: page => {
    page.type('Date', '2026-07-01');
    page.type('Surcharge', '14.25');
    page.select('Delivery type', '1');
    page.type('Name', 'July');
  },
  createBody: { date: '2026-07-01', fuelSurcharge: '14.25', name: 'July', deliveryType: iri('delivery_types', 1) },
  updateBody: { date: '2026-06-01', fuelSurcharge: '12.5000', name: 'June', deliveryType: iri('delivery_types', 1) },
  requiredErrors: ['Date is required', 'Surcharge value is required'],
  saveErrorToast: 'Failed to save fuel surcharge',
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE
};

const deliveryPrices: CrudEditConfig = {
  name: 'Delivery prices',
  component: DeliveryPricesEditComponent,
  resource: 'delivery_prices',
  route: '/admin/delivery-prices',
  titles: { create: 'New delivery price', edit: 'Edit delivery price' },
  lookups: flushDeliveryTypes,
  record: {
    id: 7,
    name: 'Zone 1 parcel',
    deliveryType: { id: 1, name: 'DHL Express' },
    dhlZone: 1,
    sizeFrom: '0',
    sizeTo: '30',
    priceBase: '9.90',
    stepStartsAt: '30',
    forEveryNextSize: '5',
    priceBaseStep: '1.50'
  },
  loadedInputs: {
    Name: 'Zone 1 parcel',
    'Size from': '0',
    'Size to': '30',
    'Price base': '9.90',
    'Step starts at': '30',
    'For every next size': '5',
    'Price base step': '1.50'
  },
  loadedSelections: { 'DHL zone': ['Zone 1'], 'Delivery type': ['DHL Express'] },
  fill: page => {
    page.type('Name', 'Zone 4 pallet');
    page.select('DHL zone', '4');
    page.select('Delivery type', '1');
    page.type('Size from', '30');
    page.type('Size to', '100');
    page.type('Price base', '49.00');
    page.type('Step starts at', '100');
    page.type('For every next size', '10');
    page.type('Price base step', '4.50');
  },
  createBody: {
    name: 'Zone 4 pallet',
    deliveryType: iri('delivery_types', 1),
    dhlZone: 4,
    sizeFrom: '30',
    sizeTo: '100',
    priceBase: '49.00',
    stepStartsAt: '100',
    forEveryNextSize: '10',
    priceBaseStep: '4.50'
  },
  updateBody: {
    name: 'Zone 1 parcel',
    deliveryType: iri('delivery_types', 1),
    dhlZone: 1,
    sizeFrom: '0',
    sizeTo: '30',
    priceBase: '9.90',
    stepStartsAt: '30',
    forEveryNextSize: '5',
    priceBaseStep: '1.50'
  },
  requiredErrors: ['Name is required', 'Delivery type is required', 'Price base is required'],
  saveErrorToast: 'Failed to save delivery price',
  nullableCreateExtras: ['deliveryDays'],
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE
};

const discounts: CrudEditConfig = {
  name: 'Discounts',
  component: DiscountsEditComponent,
  resource: 'discounts',
  route: '/admin/discounts',
  titles: { create: 'New discount', edit: 'Edit discount' },
  lookups: flushClients,
  record: {
    id: 7,
    name: 'Spring sale',
    isActive: true,
    adjustmentPercent: '-20.0000',
    clients: [iri('clients', 3)],
    productTypes: ['VT']
  },
  afterLoad: flushNoProducts,
  loadedInputs: { Name: 'Spring sale', Adjustment: '20' },
  loadedSelections: { Clients: ['Acme'], 'Product types': ['VT'] },
  fill: page => {
    page.type('Name', 'Dealer terms');
    page.type('Adjustment', '12.5');
    page.selectMany('Clients', ['4']);
  },
  createBody: {
    name: 'Dealer terms',
    isActive: false,
    adjustmentPercent: '-12.5000',
    clients: [iri('clients', 4)],
    productTypes: []
  },
  updateBody: {
    name: 'Spring sale',
    isActive: true,
    adjustmentPercent: '-20.0000',
    clients: [iri('clients', 3)],
    productTypes: ['VT']
  },
  requiredErrors: ['Name is required', 'Enter a percentage greater than 0', 'Select at least one client'],
  saveErrorToast: 'Failed to save discount',
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE
};

const warehouses: CrudEditConfig = {
  name: 'Warehouses',
  component: WarehousesEditComponent,
  resource: 'warehouses',
  route: '/admin/warehouses',
  titles: { create: 'New warehouse', edit: 'Edit warehouse' },
  record: {
    id: 7,
    name: 'Vienna hub',
    contactPerson: 'Eva Gruber',
    address: 'Hauptstrasse 1',
    city: 'Vienna',
    postalCode: '1010',
    phone: '+43 1 555',
    email: 'hub@example.test',
    url: 'https://example.test/hub',
    description: '<p>Main hub</p>',
    readyForShop: true,
    keepUrl: false,
    autoGenerateUrl: true,
    documents: [PLAN_DOCUMENT]
  },
  loadedInputs: {
    'Contact person': 'Eva Gruber',
    Name: 'Vienna hub',
    Address: 'Hauptstrasse 1',
    City: 'Vienna',
    'Postal code': '1010',
    Phone: '+43 1 555',
    Email: 'hub@example.test',
    URL: 'https://example.test/hub'
  },
  fill: page => {
    page.type('Contact person', 'Ivo Novak');
    page.type('Name', 'Zagreb depot');
    page.type('Address', 'Ilica 5');
    page.type('City', 'Zagreb');
    page.type('Postal code', '10000');
    page.type('Phone', '+385 1 444');
    page.type('Email', 'depot@example.test');
    page.type('URL', 'https://example.test/depot');
  },
  createBody: {
    name: 'Zagreb depot',
    contactPerson: 'Ivo Novak',
    address: 'Ilica 5',
    city: 'Zagreb',
    postalCode: '10000',
    phone: '+385 1 444',
    email: 'depot@example.test',
    url: 'https://example.test/depot',
    description: null,
    readyForShop: false,
    keepUrl: false,
    autoGenerateUrl: false,
    documents: []
  },
  updateBody: {
    name: 'Vienna hub',
    contactPerson: 'Eva Gruber',
    address: 'Hauptstrasse 1',
    city: 'Vienna',
    postalCode: '1010',
    phone: '+43 1 555',
    email: 'hub@example.test',
    url: 'https://example.test/hub',
    description: '<p>Main hub</p>',
    readyForShop: true,
    keepUrl: false,
    autoGenerateUrl: true,
    documents: [iri('media_items', 11)]
  },
  requiredErrors: ['Name is required'],
  saveErrorToast: 'Failed to save warehouse',
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE,
  reloadsAfterUpdate: true
};

const deliveryTypes: CrudEditConfig = {
  name: 'Delivery types',
  component: DeliveryTypesEditComponent,
  resource: 'delivery_types',
  route: '/admin/delivery-types',
  titles: { create: 'New delivery type', edit: 'Edit delivery type' },
  record: {
    id: 7,
    name: 'DHL Express',
    isActive: true,
    useAsDefault: true,
    carrierCode: 'DHL',
    dhlProductCode: 'T',
    grossFactor: '1.25',
    sortOrder: 2,
    shortDescription: '<p>Fast</p>',
    documents: [PLAN_DOCUMENT]
  },
  loadedInputs: { Name: 'DHL Express', 'Gross factor': '1.25', Order: '2' },
  loadedSelections: { Carrier: ['DHL'], 'DHL product': ['Express 12:00'] },
  fill: page => page.type('Name', 'Pickup'),
  createBody: {
    name: 'Pickup',
    isActive: false,
    useAsDefault: false,
    carrierCode: null,
    dhlProductCode: null,
    grossFactor: '1',
    sortOrder: 0,
    shortDescription: '',
    documents: []
  },
  updateBody: {
    name: 'DHL Express',
    isActive: true,
    useAsDefault: true,
    carrierCode: 'DHL',
    dhlProductCode: 'T',
    grossFactor: '1.25',
    sortOrder: 2,
    shortDescription: '<p>Fast</p>',
    documents: [iri('media_items', 11)]
  },
  requiredErrors: ['Name is required'],
  saveErrorToast: 'Failed to save delivery type',
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE
};

const paymentTypes: CrudEditConfig = {
  name: 'Payment types',
  component: PaymentTypesEditComponent,
  resource: 'payment_types',
  route: '/admin/payment-types',
  titles: { create: 'New payment type', edit: 'Edit payment type' },
  record: {
    id: 7,
    name: 'Invoice',
    isActive: true,
    enableInstallments: false,
    shortDescription: '<p>30 days</p>',
    useAsDefault: true,
    remoteCode: 'INV',
    paymentFee: '2.50',
    minCartTotal: '10.00',
    maxCartTotal: '5000.00',
    sortOrder: 3,
    documents: [PLAN_DOCUMENT]
  },
  loadedInputs: { Name: 'Invoice' },
  fill: page => page.type('Name', 'Prepayment'),
  createBody: {
    name: 'Prepayment',
    isActive: false,
    enableInstallments: false,
    shortDescription: '',
    useAsDefault: false,
    remoteCode: null,
    paymentFee: '0',
    minCartTotal: '0',
    maxCartTotal: '0',
    sortOrder: 0,
    documents: []
  },
  updateBody: {
    name: 'Invoice',
    isActive: true,
    enableInstallments: false,
    shortDescription: '<p>30 days</p>',
    useAsDefault: true,
    remoteCode: 'INV',
    paymentFee: '2.5',
    minCartTotal: '10',
    maxCartTotal: '5000',
    sortOrder: 3,
    documents: [iri('media_items', 11)]
  },
  requiredErrors: ['Name is required'],
  saveErrorToast: 'Failed to save payment type',
  afterSave: STAYS_ON_SAVE,
  afterSaveAndContinue: LIST_ON_CONTINUE
};

const CONFIGS: CrudEditConfig[] = [
  countries,
  warehouses,
  taxTypes,
  deliveryPrices,
  fuelSurcharges,
  packagingPrices,
  discounts,
  deliveryTypes,
  paymentTypes
];

type Opened = EditTestContext & { page: EditPage; recordRequest: TestRequest | null };
type Opener = (mode: 'create' | 'edit', record?: Record<string, unknown>) => Opened;

/** Declares a suite for one screen. The body receives a function that opens the screen. */
function describeScreen(title: string, config: CrudEditConfig, body: (open: Opener) => void): void {
  describe(title, () => {
    let http: HttpTestingController | undefined;

    beforeEach(() => {
      http = undefined;
    });

    afterEach(() => http?.verify());

    body((mode, record) => {
      const ctx = configureEditScreen(config.component, mode === 'edit' ? { id: RECORD_ID } : {});
      http = ctx.http;
      return { ...ctx, ...openScreen(config, ctx, mode, record) };
    });
  });
}

CONFIGS.forEach(config => {
  const collectionUrl = `${API}/${config.resource}`;
  const recordUrl = `${collectionUrl}/${RECORD_ID}`;
  const listRoute = [`${config.route}/list`];

  describeScreen(`${config.name} edit screen`, config, open => {
    const expectNavigation = (navigate: jasmine.Spy, outcome: 'list' | 'created-edit' | 'stay'): void => {
      const args = expectedNavigation(config, outcome);
      if (args) {
        expect(navigate).toHaveBeenCalledOnceWith(args);
      } else {
        expect(navigate).not.toHaveBeenCalled();
      }
    };

    /** Body of a POST without the null extras the service is allowed to add. */
    const createdBody = (request: TestRequest): Record<string, unknown> => {
      const body = { ...request.request.body };
      (config.nullableCreateExtras ?? []).forEach(key => {
        if (body[key] === null) {
          delete body[key];
        }
      });
      return body;
    };

    /** Answers a successful save, including the reload some screens do when they stay. */
    const answerSave = (s: Opened, request: TestRequest, staysAfterUpdate: boolean): void => {
      request.flush({ ...config.record, id: request.request.method === 'POST' ? CREATED_ID : Number(RECORD_ID) });
      if (request.request.method === 'PATCH' && staysAfterUpdate && config.reloadsAfterUpdate) {
        expectRequest(s.http, 'GET', recordUrl).flush(config.record);
      }
      s.page.detect();
    };

    it('opens an empty form for a new record without requesting one', fakeAsync(() => {
      const s = open('create');

      expect(s.page.title()).toBe(config.titles.create);
      expect(s.page.input('Name').value).toBe('');
      expect(s.page.errors()).toEqual([]);
      s.http.expectNone(req => req.url.startsWith(`${collectionUrl}/`));
    }));

    it('loads the record and shows its values', fakeAsync(() => {
      const s = open('edit');

      expect(s.recordRequest!.request.headers.get('Accept')).toBe(JSON_LD);
      expect(s.page.title()).toBe(config.titles.edit);
      Object.entries(config.loadedInputs).forEach(([label, value]) => {
        expect(s.page.input(label).value).withContext(label).toBe(value);
      });
      Object.entries(config.loadedSelections ?? {}).forEach(([label, selected]) => {
        expect(s.page.selections(label)).withContext(label).toEqual(selected);
      });
      expect(s.page.errors()).toEqual([]);
    }));

    it('creates the record with a JSON-LD POST', fakeAsync(() => {
      const s = open('create');
      config.fill(s.page);

      s.page.save();

      const request = expectRequest(s.http, 'POST', collectionUrl);
      expect(request.request.headers.get('Content-Type')).toBe(JSON_LD);
      expect(createdBody(request)).toEqual(config.createBody);
      answerSave(s, request, true);
      expect(s.toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(s.toast.error).not.toHaveBeenCalled();
    }));

    it('updates the record with a merge-patch PATCH', fakeAsync(() => {
      const s = open('edit');

      s.page.save();

      const request = expectRequest(s.http, 'PATCH', recordUrl);
      expect(request.request.headers.get('Content-Type')).toBe(MERGE_PATCH);
      answerSave(s, request, config.afterSave.update === 'stay');
      expect(s.toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(s.toast.error).not.toHaveBeenCalled();
    }));

    it('sends exactly the writable fields when the loaded record is saved unchanged', fakeAsync(() => {
      const s = open('edit');

      s.page.save();

      const request = expectRequest(s.http, 'PATCH', recordUrl);
      expect(request.request.body).toEqual(config.updateBody);
      answerSave(s, request, config.afterSave.update === 'stay');
    }));

    it(`Save on a new record leads to: ${config.afterSave.create}`, fakeAsync(() => {
      const s = open('create');
      config.fill(s.page);

      s.page.save();
      answerSave(s, expectRequest(s.http, 'POST', collectionUrl), true);

      expectNavigation(s.navigate, config.afterSave.create);
    }));

    it(`Save on an existing record leads to: ${config.afterSave.update}`, fakeAsync(() => {
      const s = open('edit');

      s.page.save();
      answerSave(s, expectRequest(s.http, 'PATCH', recordUrl), config.afterSave.update === 'stay');

      expectNavigation(s.navigate, config.afterSave.update);
    }));

    if (config.afterSaveAndContinue) {
      const afterContinue = config.afterSaveAndContinue;

      it(`Save and continue on a new record sends the same POST and leads to: ${afterContinue.create}`, fakeAsync(() => {
        const s = open('create');
        config.fill(s.page);

        s.page.saveAndContinue();

        const request = expectRequest(s.http, 'POST', collectionUrl);
        expect(createdBody(request)).toEqual(config.createBody);
        answerSave(s, request, false);
        expectNavigation(s.navigate, afterContinue.create);
      }));

      it(`Save and continue on an existing record sends a PATCH and leads to: ${afterContinue.update}`, fakeAsync(() => {
        const s = open('edit');

        s.page.saveAndContinue();

        const request = expectRequest(s.http, 'PATCH', recordUrl);
        answerSave(s, request, afterContinue.update === 'stay');
        expectNavigation(s.navigate, afterContinue.update);
      }));
    } else {
      it('offers no Save and continue button', fakeAsync(() => {
        const s = open('create');

        expect(s.page.saveAndContinueButton).toBeNull();
      }));
    }

    it('blocks saving an empty form and shows the required-field errors', fakeAsync(() => {
      const s = open('create');

      s.page.save();

      expect(s.page.errors()).toEqual(config.requiredErrors);
      s.http.expectNone(req => req.method !== 'GET');
      expect(s.navigate).not.toHaveBeenCalled();
      expect(s.toast.success).not.toHaveBeenCalled();
    }));

    it('clears the errors and saves once the form is completed', fakeAsync(() => {
      const s = open('create');
      s.page.save();

      config.fill(s.page);
      expect(s.page.errors()).toEqual([]);
      s.page.save();

      const request = expectRequest(s.http, 'POST', collectionUrl);
      expect(createdBody(request)).toEqual(config.createBody);
      answerSave(s, request, true);
    }));

    it('disables the save buttons while the request is pending', fakeAsync(() => {
      const s = open('create');
      config.fill(s.page);

      s.page.save();

      expect(s.page.saveButton!.disabled).toBeTrue();
      if (config.afterSaveAndContinue) {
        expect(s.page.saveAndContinueButton!.disabled).toBeTrue();
      }
      answerSave(s, expectRequest(s.http, 'POST', collectionUrl), true);
      expect(s.page.saveButton!.disabled).toBeFalse();
    }));

    it('reports a failed save, stays on the form and allows a retry', fakeAsync(() => {
      const s = open('create');
      config.fill(s.page);

      s.page.save();
      expectRequest(s.http, 'POST', collectionUrl).flush('Server error', { status: 500, statusText: 'Server Error' });
      s.page.detect();

      expect(s.toast.error).toHaveBeenCalledOnceWith(config.saveErrorToast);
      expect(s.toast.success).not.toHaveBeenCalled();
      expect(s.navigate).not.toHaveBeenCalled();
      expect(s.logger.error).toHaveBeenCalled();
      expect(s.page.saveButton!.disabled).toBeFalse();

      s.page.save();
      const retry = expectRequest(s.http, 'POST', collectionUrl);
      expect(createdBody(retry)).toEqual(config.createBody);
      answerSave(s, retry, true);
      expect(s.toast.success).toHaveBeenCalledOnceWith('Saved successfully');
    }));

    describe('when the record cannot be loaded', () => {
      const openFailed = (): EditTestContext & { page: EditPage } => {
        const ctx = configureEditScreen(config.component, { id: RECORD_ID });
        const { page } = openScreen({ ...config, lookups: undefined, afterLoad: undefined }, ctx, 'create');
        config.lookups?.(ctx.http);
        expectRequest(ctx.http, 'GET', recordUrl).flush('Not found', { status: 404, statusText: 'Not Found' });
        flushAll(ctx.http, 'GET', `${API}/product_discounts`, { totalItems: 0, member: [] });
        page.detect();
        return { ...ctx, page };
      };

      it('shows an error state instead of a blank form and tells the user', fakeAsync(() => {
        const s = openFailed();

        expect(s.logger.error).toHaveBeenCalled();
        expect(s.toast.error).toHaveBeenCalledTimes(1);
        expect(s.page.title()).toBe(config.titles.edit);
        expect(s.page.loadError()).toContain('could not be loaded');
        expect(s.page.hasField('Name')).toBeFalse();
        s.http.verify();
      }));

      it('keeps the save buttons disabled so the record cannot be overwritten with blanks', fakeAsync(() => {
        const s = openFailed();

        expect(s.page.saveButton!.disabled).toBeTrue();
        if (config.afterSaveAndContinue) {
          expect(s.page.saveAndContinueButton!.disabled).toBeTrue();
        }
        s.page.mobileButtons().forEach(button => expect(button.disabled).toBeTrue());

        (s.page.component as { onSave(): void }).onSave();
        s.page.detect();

        s.http.expectNone(req => req.method !== 'GET');
        s.http.verify();
      }));

      it('loads the record again from the Retry button and then allows saving', fakeAsync(() => {
        const s = openFailed();

        s.page.retryLoad();
        expectRequest(s.http, 'GET', recordUrl).flush(config.record);
        config.afterLoad?.(s.http);
        s.page.detect();

        expect(s.page.loadError()).toBeNull();
        Object.entries(config.loadedInputs).forEach(([label, value]) => {
          expect(s.page.input(label).value).withContext(label).toBe(value);
        });
        expect(s.page.saveButton!.disabled).toBeFalse();
        flushAll(s.http, 'GET', `${API}/product_discounts`, { totalItems: 0, member: [] });
        s.http.verify();
      }));
    });

    it('returns to the list from the back button without saving', fakeAsync(() => {
      const s = open('edit');

      s.page.back();

      expect(s.navigate).toHaveBeenCalledOnceWith(listRoute);
      s.http.expectNone(req => req.method !== 'GET');
    }));

    if (config.discard) {
      it('returns to the list from the discard button without saving', fakeAsync(() => {
        const s = open('edit');
        s.page.type('Name', 'Changed');

        s.page.discard();

        expect(s.navigate).toHaveBeenCalledOnceWith(listRoute);
        s.http.expectNone(req => req.method !== 'GET');
      }));
    } else {
      it('offers no discard button', fakeAsync(() => {
        const s = open('edit');

        expect(s.page.discardButton).toBeNull();
      }));
    }
  });
});

describeScreen('Tax types: rate between 0 and 100', taxTypes, open => {
  const collectionUrl = `${API}/tax_types`;

  const savedPercent = (s: Opened): string => {
    s.page.save();
    const request = expectRequest(s.http, 'POST', collectionUrl);
    request.flush({ id: CREATED_ID });
    return request.request.body.percent;
  };

  it('starts a new tax type at 0 percent, which is a valid rate', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Exempt');

    expect(s.page.input('Percent').value).toBe('0');
    expect(savedPercent(s)).toBe('0');
  }));

  it('accepts the upper bound of 100', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Full');
    s.page.type('Percent', '100');

    expect(s.page.errorOf('Percent')).toBe('');
    expect(savedPercent(s)).toBe('100');
  }));

  it('keeps a decimal rate as typed', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Reduced');
    s.page.type('Percent', '7.5');

    expect(s.page.input('Percent').value).toBe('7.5');
    expect(savedPercent(s)).toBe('7.5');
  }));

  it('clamps a rate above 100 to 100', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Too high');
    s.page.type('Percent', '150');

    expect(s.page.input('Percent').value).toBe('100');
    expect(savedPercent(s)).toBe('100');
  }));

  it('clamps a negative rate to 0', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Negative');
    s.page.type('Percent', '8');
    s.page.type('Percent', '-5');

    expect(s.page.input('Percent').value).toBe('0');
    expect(savedPercent(s)).toBe('0');
  }));

  it('replaces text that is not a number with 0', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Text');
    s.page.type('Percent', '8');
    s.page.type('Percent', 'abc');

    expect(s.page.input('Percent').value).toBe('0');
    expect(savedPercent(s)).toBe('0');
  }));

  it('requires a rate and blocks the save when the field is emptied', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'No rate');
    s.page.type('Percent', '');

    expect(s.page.errorOf('Percent')).toBe('Percent is required');
    s.page.save();
    s.http.expectNone(collectionUrl);
  }));

  it('shows the clamped rate when more digits are typed after reaching 100', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Typed past the limit');
    s.page.type('Percent', '100');
    s.page.type('Percent', '1000');

    expect(s.page.input('Percent').value).toBe('100');
    expect(savedPercent(s)).toBe('100');
  }));

  it('sends only the name and the rate', fakeAsync(() => {
    const s = open('edit');
    s.page.type('Percent', '19');

    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body).toEqual({ name: 'Standard VAT', percent: '19' });
    request.flush({ id: 7 });
  }));
});

describeScreen('Countries: code, zone and tax type', countries, open => {
  const collectionUrl = `${API}/countries`;

  it('requests the tax type options once, 100 per page', fakeAsync(() => {
    const ctx = configureEditScreen(CountriesEditComponent, {});
    const { page } = openScreen({ ...countries, lookups: undefined }, ctx, 'create');

    const request = expectRequest(ctx.http, 'GET', `${API}/tax_types`);
    expect(request.request.params.get('itemsPerPage')).toBe('100');
    request.flush(TAX_TYPES);
    page.detect();

    expect(page.options('Tax type')).toEqual(['Reduced (10.00%)', 'Standard (20.00%)']);
    ctx.http.verify();
  }));

  it('offers DHL zones 1 to 8', fakeAsync(() => {
    const s = open('create');

    expect(s.page.options('DHL zone')).toEqual(
      ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5', 'Zone 6', 'Zone 7', 'Zone 8']
    );
  }));

  ['A', 'AUT'].forEach(code => {
    it(`rejects the code "${code}" because it is not exactly two characters`, fakeAsync(() => {
      const s = open('create');
      countries.fill(s.page);
      s.page.type('Code', code);

      expect(s.page.errorOf('Code')).toBe('Code must be exactly 2 characters');
      s.page.save();
      s.http.expectNone(collectionUrl);
    }));
  });

  it('requires a tax type even when name and code are valid', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Croatia');
    s.page.type('Code', 'HR');

    s.page.save();

    expect(s.page.errors()).toEqual(['Tax type is required']);
    s.http.expectNone(collectionUrl);
  }));

  it('sends the zone as an integer and the tax type as an IRI', fakeAsync(() => {
    const s = open('edit');
    s.page.select('DHL zone', '8');
    s.page.select('Tax type', '1');

    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.dhlZone).toBe(8);
    expect(request.request.body.taxType).toBe(iri('tax_types', 1));
    request.flush({ id: 7 });
  }));

  it('sends a null zone after the zone is cleared', fakeAsync(() => {
    const s = open('edit');

    s.page.clearSelect('DHL zone');
    expect(s.page.selections('DHL zone')).toEqual([]);
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.dhlZone).toBeNull();
    request.flush({ id: 7 });
  }));

  it('loads a country without a zone as unassigned and keeps it unassigned on save', fakeAsync(() => {
    const s = open('edit', { ...countries.record, dhlZone: null });

    expect(s.page.selections('DHL zone')).toEqual([]);
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.dhlZone).toBeNull();
    request.flush({ id: 7 });
  }));
});

describeScreen('Delivery prices: zone and delivery type', deliveryPrices, open => {
  const collectionUrl = `${API}/delivery_prices`;

  it('offers only active delivery types', fakeAsync(() => {
    const s = open('create');

    expect(s.page.options('Delivery type')).toEqual(['DHL Express']);
  }));

  it('offers DHL zones 1 to 8', fakeAsync(() => {
    const s = open('create');

    expect(s.page.options('DHL zone').length).toBe(8);
  }));

  it('sends a price without a zone and without optional sizes as nulls', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Flat rate');
    s.page.select('Delivery type', '1');
    s.page.type('Price base', '12');

    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body).toEqual(jasmine.objectContaining({
      name: 'Flat rate',
      deliveryType: iri('delivery_types', 1),
      dhlZone: null,
      sizeFrom: null,
      sizeTo: null,
      priceBase: '12',
      stepStartsAt: null,
      forEveryNextSize: null,
      priceBaseStep: null
    }));
    request.flush({ id: CREATED_ID });
  }));

  it('moves a price to another zone and sends the zone as an integer', fakeAsync(() => {
    const s = open('edit');

    s.page.select('DHL zone', '5');
    expect(s.page.selections('DHL zone')).toEqual(['Zone 5']);
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.dhlZone).toBe(5);
    request.flush({ id: 7 });
  }));

  it('sends a null zone after the zone is cleared', fakeAsync(() => {
    const s = open('edit');

    s.page.clearSelect('DHL zone');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.dhlZone).toBeNull();
    request.flush({ id: 7 });
  }));

  it('reads the delivery type from an IRI as well as from an embedded object', fakeAsync(() => {
    const s = open('edit', { ...deliveryPrices.record, deliveryType: iri('delivery_types', 1) });

    expect(s.page.selections('Delivery type')).toEqual(['DHL Express']);
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.deliveryType).toBe(iri('delivery_types', 1));
    request.flush({ id: 7 });
  }));

  it('shows the required error and blocks the save when the delivery type is cleared', fakeAsync(() => {
    const s = open('edit');

    s.page.clearSelect('Delivery type');
    expect(s.page.errorOf('Delivery type')).toBe('Delivery type is required');
    s.page.save();

    s.http.expectNone(`${collectionUrl}/${RECORD_ID}`);
  }));

  ['Size from', 'Size to', 'Price base', 'Step starts at', 'For every next size', 'Price base step'].forEach(label => {
    it(`replaces a negative "${label}" with 0`, fakeAsync(() => {
      const s = open('edit');
      s.page.type(label, '7');

      s.page.type(label, '-3');

      expect(s.page.input(label).value).toBe('0');
    }));
  });

  it('shows 0 when a negative size is typed over a stored 0', fakeAsync(() => {
    const s = open('edit');

    s.page.type('Size from', '-3');

    expect(s.page.input('Size from').value).toBe('0');
  }));
});

describeScreen('Fuel surcharges: value, date and delivery type', fuelSurcharges, open => {
  const collectionUrl = `${API}/fuel_surcharges`;

  it('sends a surcharge without delivery type and name as nulls', fakeAsync(() => {
    const s = open('create');
    s.page.type('Date', '2026-08-01');
    s.page.type('Surcharge', '9.75');

    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body).toEqual({ date: '2026-08-01', fuelSurcharge: '9.75', name: null, deliveryType: null });
    request.flush({ id: CREATED_ID });
  }));

  it('shows only the date part of the stored timestamp and sends a plain date back', fakeAsync(() => {
    const s = open('edit', { ...fuelSurcharges.record, date: '2026-12-31T23:00:00+01:00' });

    expect(s.page.input('Date').value).toBe('2026-12-31');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.date).toBe('2026-12-31');
    request.flush({ id: 7 });
  }));

  it('reads the delivery type from an embedded object as well as from an IRI', fakeAsync(() => {
    const s = open('edit', { ...fuelSurcharges.record, deliveryType: { id: 2, name: 'Pickup' } });

    expect(s.page.selections('Delivery type')).toEqual(['Pickup']);
  }));

  it('sends a null delivery type after it is cleared', fakeAsync(() => {
    const s = open('edit');

    s.page.clearSelect('Delivery type');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.deliveryType).toBeNull();
    request.flush({ id: 7 });
  }));

  it('replaces a negative surcharge with 0', fakeAsync(() => {
    const s = open('create');

    s.page.type('Surcharge', '-2');

    expect(s.page.input('Surcharge').value).toBe('0');
  }));

  it('accepts a surcharge of 0', fakeAsync(() => {
    const s = open('create');
    s.page.type('Date', '2026-08-01');
    s.page.type('Surcharge', '0');

    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body.fuelSurcharge).toBe('0');
    request.flush({ id: CREATED_ID });
  }));

  it('shows the required errors as soon as date or value are emptied', fakeAsync(() => {
    const s = open('edit');

    s.page.type('Date', '');
    s.page.type('Surcharge', '');

    expect(s.page.errors()).toEqual(['Date is required', 'Surcharge value is required']);
    s.page.save();
    s.http.expectNone(`${collectionUrl}/${RECORD_ID}`);
  }));
});

describeScreen('Packaging prices: sizes and price', packagingPrices, open => {
  const collectionUrl = `${API}/packaging_prices`;

  it('sends an option without a size range as nulls', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Envelope');
    s.page.type('Price base', '1.20');

    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body).toEqual({ name: 'Envelope', sizeFrom: null, sizeTo: null, priceBase: '1.20' });
    request.flush({ id: CREATED_ID });
  }));

  it('sends null sizes after the size range is emptied', fakeAsync(() => {
    const s = open('edit');
    s.page.type('Size from', '');
    s.page.type('Size to', '');

    s.page.save();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.sizeFrom).toBeNull();
    expect(request.request.body.sizeTo).toBeNull();
    request.flush({ id: 7 });
  }));

  ['Size from', 'Size to', 'Price base'].forEach(label => {
    it(`replaces a negative "${label}" with 0`, fakeAsync(() => {
      const s = open('edit');

      s.page.type(label, '-1');

      expect(s.page.input(label).value).toBe('0');
    }));
  });

  it('accepts a price of 0', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Free bag');
    s.page.type('Price base', '0');

    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body.priceBase).toBe('0');
    request.flush({ id: CREATED_ID });
  }));

  it('requires a price and blocks the save when the field is emptied', fakeAsync(() => {
    const s = open('edit');

    s.page.type('Price base', '');
    expect(s.page.errorOf('Price base')).toBe('Price base is required');
    s.page.save();

    s.http.expectNone(`${collectionUrl}/${RECORD_ID}`);
  }));
});

describeScreen('Discounts and markups', discounts, open => {
  const collectionUrl = `${API}/discounts`;
  const recordUrl = `${collectionUrl}/${RECORD_ID}`;

  const chooseKind = (page: EditPage, kind: 'discount' | 'markup'): void => {
    const radio = (page.fixture.nativeElement as HTMLElement)
      .querySelector<HTMLInputElement>(`input[type=radio][value=${kind}]`)!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    page.detect();
  };

  const checkedKind = (page: EditPage): string =>
    (page.fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type=radio]:checked')!.value;

  /** Saves a new adjustment and returns the body sent. */
  const createBody = (s: Opened): Record<string, unknown> => {
    s.page.save();
    const request = expectRequest(s.http, 'POST', collectionUrl);
    request.flush({ id: CREATED_ID });
    return request.request.body;
  };

  describe('sign of the percentage', () => {
    it('sends a discount as a negative percentage with four decimals', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      s.page.type('Adjustment', '20');

      expect(checkedKind(s.page)).toBe('discount');
      expect(createBody(s)['adjustmentPercent']).toBe('-20.0000');
    }));

    it('sends a markup as a positive percentage with four decimals', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      chooseKind(s.page, 'markup');
      s.page.type('Adjustment', '15.5');

      expect(createBody(s)['adjustmentPercent']).toBe('15.5000');
    }));

    it('re-signs the entered percentage when the kind is switched', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      s.page.type('Adjustment', '30');

      chooseKind(s.page, 'markup');
      expect(s.page.input('Adjustment').value).toBe('30');
      chooseKind(s.page, 'discount');
      chooseKind(s.page, 'markup');

      expect(createBody(s)['adjustmentPercent']).toBe('30.0000');
    }));

    it('keeps the chosen kind when the percentage is typed afterwards', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      chooseKind(s.page, 'markup');
      s.page.type('Adjustment', '');
      s.page.type('Adjustment', '8');

      expect(createBody(s)['adjustmentPercent']).toBe('8.0000');
    }));

    it('loads a negative percentage as a discount showing its magnitude', fakeAsync(() => {
      const s = open('edit');

      expect(checkedKind(s.page)).toBe('discount');
      expect(s.page.input('Adjustment').value).toBe('20');
    }));

    it('loads a positive percentage as a markup and saves it unchanged', fakeAsync(() => {
      const s = open('edit', { ...discounts.record, adjustmentPercent: '15.5000' });

      expect(checkedKind(s.page)).toBe('markup');
      expect(s.page.input('Adjustment').value).toBe('15.5');
      s.page.save();

      const request = expectRequest(s.http, 'PATCH', recordUrl);
      expect(request.request.body.adjustmentPercent).toBe('15.5000');
      request.flush({ id: 7 });
    }));

    it('turns a stored discount into a markup of the same size', fakeAsync(() => {
      const s = open('edit');

      chooseKind(s.page, 'markup');
      s.page.save();

      const request = expectRequest(s.http, 'PATCH', recordUrl);
      expect(request.request.body.adjustmentPercent).toBe('20.0000');
      request.flush({ id: 7 });
    }));
  });

  describe('percentage limits', () => {
    const rejected: Array<{ kind: 'discount' | 'markup'; text: string; error: string }> = [
      { kind: 'discount', text: '', error: 'Enter a percentage greater than 0' },
      { kind: 'discount', text: '0', error: 'Enter a percentage greater than 0' },
      { kind: 'markup', text: '0', error: 'Enter a percentage greater than 0' },
      { kind: 'discount', text: '100', error: 'A discount must be less than 100 %' },
      { kind: 'discount', text: '250', error: 'A discount must be less than 100 %' },
      { kind: 'markup', text: '999.01', error: 'A markup cannot exceed 999 %' }
    ];

    rejected.forEach(({ kind, text, error }) => {
      it(`rejects a ${kind} of "${text}"`, fakeAsync(() => {
        const s = open('create');
        discounts.fill(s.page);
        chooseKind(s.page, kind);
        s.page.type('Adjustment', text);

        expect(s.page.errorOf('Adjustment')).toBe(error);
        s.page.save();
        s.http.expectNone(collectionUrl);
      }));
    });

    const accepted: Array<{ kind: 'discount' | 'markup'; text: string; sent: string }> = [
      { kind: 'discount', text: '0.01', sent: '-0.0100' },
      { kind: 'discount', text: '99.99', sent: '-99.9900' },
      { kind: 'markup', text: '100', sent: '100.0000' },
      { kind: 'markup', text: '999', sent: '999.0000' }
    ];

    accepted.forEach(({ kind, text, sent }) => {
      it(`accepts a ${kind} of ${text}`, fakeAsync(() => {
        const s = open('create');
        discounts.fill(s.page);
        chooseKind(s.page, kind);
        s.page.type('Adjustment', text);

        expect(s.page.errorOf('Adjustment')).toBe('');
        expect(createBody(s)['adjustmentPercent']).toBe(sent);
      }));
    });

    it('rejects a markup above 100 once it is switched to a discount', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      chooseKind(s.page, 'markup');
      s.page.type('Adjustment', '150');
      expect(s.page.errorOf('Adjustment')).toBe('');

      chooseKind(s.page, 'discount');

      expect(s.page.errorOf('Adjustment')).toBe('A discount must be less than 100 %');
      s.page.save();
      s.http.expectNone(collectionUrl);
    }));

    it('limits the percent input to 99.99 for a discount and 999 for a markup', fakeAsync(() => {
      const s = open('create');

      expect(s.page.input('Adjustment').max).toBe('99.99');
      chooseKind(s.page, 'markup');
      expect(s.page.input('Adjustment').max).toBe('999');
    }));
  });

  describe('client assignment', () => {
    it('requests the first page of clients sorted by name when the screen opens', fakeAsync(() => {
      const ctx = configureEditScreen(DiscountsEditComponent, {});
      const { page } = openScreen({ ...discounts, lookups: undefined }, ctx, 'create');

      const request = expectRequest(ctx.http, 'GET', `${API}/clients`);
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('itemsPerPage')).toBe('20');
      expect(request.request.params.get('order[name]')).toBe('asc');
      expect(request.request.params.has('search')).toBeFalse();
      request.flush(CLIENTS);
      page.detect();

      expect(page.options('Clients')).toEqual(['Acme', 'Borealis']);
      ctx.http.verify();
    }));

    it('requires at least one client', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);

      s.page.selectMany('Clients', []);

      expect(s.page.errorOf('Clients')).toBe('Select at least one client');
      s.page.save();
      s.http.expectNone(collectionUrl);
    }));

    it('sends every assigned client as an IRI', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      s.page.selectMany('Clients', ['3', '4']);

      expect(s.page.selections('Clients')).toEqual(['Acme', 'Borealis']);
      expect(createBody(s)['clients']).toEqual([iri('clients', 3), iri('clients', 4)]);
    }));

    it('searches clients on the server after a pause in typing, once for the last term', fakeAsync(() => {
      const s = open('create');

      s.page.search('Clients', 'bo');
      tick(100);
      s.page.search('Clients', ' bor ');
      tick(299);
      s.http.expectNone(`${API}/clients`);
      tick(1);

      const request = expectRequest(s.http, 'GET', `${API}/clients`);
      expect(request.request.params.get('search')).toBe('bor');
      expect(request.request.params.get('itemsPerPage')).toBe('20');
      request.flush({ totalItems: 1, member: [{ id: 4, name: 'Borealis' }] });
      s.page.detect();

      expect(s.page.options('Clients')).toEqual(['Borealis']);
    }));

    it('keeps an assigned client selectable when a search no longer returns it', fakeAsync(() => {
      const s = open('create');
      s.page.selectMany('Clients', ['3']);

      s.page.search('Clients', 'bor');
      tick(300);
      expectRequest(s.http, 'GET', `${API}/clients`).flush({ totalItems: 1, member: [{ id: 4, name: 'Borealis' }] });
      s.page.detect();

      expect(s.page.options('Clients')).toEqual(['Acme', 'Borealis']);
      expect(s.page.selections('Clients')).toEqual(['Acme']);
    }));

    it('looks up the name of an assigned client that is not on the first page', fakeAsync(() => {
      const ctx = configureEditScreen(DiscountsEditComponent, { id: RECORD_ID });
      const { page } = openScreen({ ...discounts, lookups: undefined }, ctx, 'create');
      flushClients(ctx.http);
      expectRequest(ctx.http, 'GET', recordUrl).flush({ ...discounts.record, clients: [iri('clients', 99)] });
      flushNoProducts(ctx.http);

      expectRequest(ctx.http, 'GET', `${API}/clients/99`).flush({ id: 99, name: 'Zenith' });
      page.detect();

      expect(page.selections('Clients')).toEqual(['Zenith']);
      page.save();
      const request = expectRequest(ctx.http, 'PATCH', recordUrl);
      expect(request.request.body.clients).toEqual([iri('clients', 99)]);
      request.flush({ id: 7 });
      ctx.http.verify();
    }));
  });

  describe('other fields', () => {
    it('sends the name without surrounding spaces', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      s.page.type('Name', '  Dealer terms  ');

      expect(createBody(s)['name']).toBe('Dealer terms');
    }));

    it('rejects a name of spaces only', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      s.page.type('Name', '   ');

      expect(s.page.errorOf('Name')).toBe('Name is required');
      s.page.save();
      s.http.expectNone(collectionUrl);
    }));

    it('creates an adjustment as inactive unless it is switched on', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      expect(s.page.isToggled('Active')).toBeFalse();

      s.page.toggle('Active');

      expect(createBody(s)['isActive']).toBeTrue();
    }));

    it('limits the adjustment to the selected product types', fakeAsync(() => {
      const s = open('create');
      discounts.fill(s.page);
      expect(s.page.options('Product types')).toEqual(['VT', 'ET']);

      s.page.selectMany('Product types', ['VT', 'ET']);

      expect(createBody(s)['productTypes']).toEqual(['VT', 'ET']);
    }));
  });

  describe('rejected saves', () => {
    const rejectWith = (s: Opened, body: unknown): void => {
      discounts.fill(s.page);
      s.page.save();
      expectRequest(s.http, 'POST', collectionUrl)
        .flush(body as object, { status: 422, statusText: 'Unprocessable Entity' });
      s.page.detect();
    };

    it('shows each distinct violation message of a 422 response', fakeAsync(() => {
      const s = open('create');

      rejectWith(s, {
        status: 422,
        detail: 'adjustmentPercent: Out of range.',
        violations: [
          { propertyPath: 'adjustmentPercent', message: 'Out of range.' },
          { propertyPath: 'clients', message: 'Select at least one client.' },
          { propertyPath: 'clients[0]', message: 'Select at least one client.' }
        ]
      });

      expect(s.toast.error).toHaveBeenCalledOnceWith('Out of range. Select at least one client.');
      expect(s.navigate).not.toHaveBeenCalled();
    }));

    it('shows the detail of an error response without violations', fakeAsync(() => {
      const s = open('create');

      rejectWith(s, { status: 422, detail: 'This client already has a discount.' });

      expect(s.toast.error).toHaveBeenCalledOnceWith('This client already has a discount.');
    }));
  });

  describe('linked products', () => {
    const productDiscountsUrl = `${API}/product_discounts`;

    /** Opens discount 7 with product 101 linked through product discount 5. */
    const openWithProduct = (): Opened => {
      const ctx = configureEditScreen(DiscountsEditComponent, { id: RECORD_ID });
      const opened = openScreen({ ...discounts, afterLoad: undefined }, ctx, 'edit');
      const linkRequests = flushAll(ctx.http, 'GET', productDiscountsUrl, {
        totalItems: 1,
        member: [{ id: 5, productId: 101, discountId: 7 }]
      });
      expect(linkRequests[0].request.params.get('discountId')).toBe(RECORD_ID);
      flushAll(ctx.http, 'GET', `${API}/products/101`, { id: 101, partNo: 'RC-101', shortDescription: 'Rotor' });
      opened.page.detect();
      return { ...ctx, ...opened };
    };

    it('hides the product section until the adjustment exists', fakeAsync(() => {
      const s = open('create');

      expect(s.page.button('.add-product-btn')).toBeNull();
    }));

    it('lists the products linked to the adjustment', fakeAsync(() => {
      const s = openWithProduct();

      expect(s.page.tableRows().map(row => row.slice(0, 2))).toEqual([['RC-101', 'Rotor']]);
      s.http.verify();
    }));

    it('searches products for the picker and leaves out the ones already linked', fakeAsync(() => {
      const s = openWithProduct();
      s.page.button('.add-product-btn')!.click();
      s.page.detect();

      const search = (s.page.fixture.nativeElement as HTMLElement)
        .querySelector<HTMLInputElement>('.product-modal__search-input')!;
      search.value = 'rot';
      search.dispatchEvent(new Event('input'));
      tick(300);

      const request = expectRequest(s.http, 'GET', `${API}/products`);
      expect(request.request.params.get('search')).toBe('rot');
      expect(request.request.params.get('itemsPerPage')).toBe('20');
      request.flush({
        totalItems: 2,
        member: [
          { id: 101, partNo: 'RC-101', name: 'Rotor' },
          { id: 102, partNo: 'RC-102', name: 'Rotor blade' }
        ]
      });
      s.page.detect();

      expect(s.page.component.productSearchResults()).toEqual([{ id: 102, code: 'RC-102', name: 'Rotor blade' }]);
      s.http.verify();
    }));

    it('links a product with a POST and adds it to the table', fakeAsync(() => {
      const s = openWithProduct();

      s.page.component.onAddProduct({ id: 102, code: 'RC-102', name: 'Rotor blade' });

      const request = expectRequest(s.http, 'POST', productDiscountsUrl);
      expect(request.request.headers.get('Content-Type')).toBe(JSON_LD);
      expect(request.request.body).toEqual({ productId: 102, discountId: 7 });
      request.flush({ id: 6, productId: 102, discountId: 7 });
      s.page.detect();

      expect(s.page.tableRows().map(row => row[0])).toEqual(['RC-101', 'RC-102']);
      expect(s.toast.success).toHaveBeenCalledOnceWith('Added RC-102');
      s.http.verify();
    }));

    it('unlinks a product with a DELETE and removes it from the table', fakeAsync(() => {
      const s = openWithProduct();

      s.page.component.onProductActionClick({ actionId: 'remove', row: s.page.component.products()[0] });

      expectRequest(s.http, 'DELETE', `${productDiscountsUrl}/5`).flush(null);
      s.page.detect();

      expect(s.page.tableRows().some(row => row.includes('RC-101'))).toBeFalse();
      expect(s.toast.success).toHaveBeenCalledOnceWith('Removed RC-101');
      s.http.verify();
    }));

    it('keeps the product in the table when unlinking fails', fakeAsync(() => {
      const s = openWithProduct();

      s.page.component.onProductActionClick({ actionId: 'remove', row: s.page.component.products()[0] });
      expectRequest(s.http, 'DELETE', `${productDiscountsUrl}/5`)
        .flush('Server error', { status: 500, statusText: 'Server Error' });
      s.page.detect();

      expect(s.page.tableRows().map(row => row[0])).toEqual(['RC-101']);
      expect(s.toast.error).toHaveBeenCalledOnceWith('Failed to remove product');
      s.http.verify();
    }));
  });
});

describeScreen('Warehouses: details', warehouses, open => {
  const collectionUrl = `${API}/warehouses`;

  it('sends a warehouse with only a name, with empty details as nulls', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Depot');

    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body).toEqual({
      name: 'Depot',
      contactPerson: null,
      address: null,
      city: null,
      postalCode: null,
      phone: null,
      email: null,
      url: null,
      description: null,
      readyForShop: false,
      keepUrl: false,
      autoGenerateUrl: false,
      documents: []
    });
    request.flush({ id: CREATED_ID });
  }));

  it('shows the stored flags and sends the flags that were switched', fakeAsync(() => {
    const s = open('edit');
    expect(s.page.isToggled('Ready for Shop')).toBeTrue();
    expect(s.page.isToggled('Keep URL')).toBeFalse();
    expect(s.page.isToggled('Auto generate URL')).toBeTrue();

    s.page.toggle('Ready for Shop');
    s.page.toggle('Keep URL');
    s.page.saveAndContinue();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.readyForShop).toBeFalse();
    expect(request.request.body.keepUrl).toBeTrue();
    expect(request.request.body.autoGenerateUrl).toBeTrue();
    request.flush({ id: 7 });
  }));

  it('sends the description written in the editor', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Depot');

    s.page.writeDescription('<p>Open on weekdays</p>');
    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body.description).toBe('<p>Open on weekdays</p>');
    request.flush({ id: CREATED_ID });
  }));

  it('sends a null detail after the field is emptied', fakeAsync(() => {
    const s = open('edit');
    s.page.type('Phone', '');

    s.page.saveAndContinue();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.phone).toBeNull();
    request.flush({ id: 7 });
  }));

  it('sends the edited postal code', fakeAsync(() => {
    const s = open('edit');

    s.page.type('Postal code', '2564');
    s.page.saveAndContinue();
    const edited = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(edited.request.body.postalCode).toBe('2564');
    edited.flush({ id: 7 });
  }));

  it('sends a null postal code after the field is emptied', fakeAsync(() => {
    const s = open('edit');

    s.page.type('Postal code', '');
    s.page.saveAndContinue();

    const request = expectRequest(s.http, 'PATCH', `${collectionUrl}/${RECORD_ID}`);
    expect(request.request.body.postalCode).toBeNull();
    request.flush({ id: 7 });
  }));
});

describeScreen('Delivery types: details', deliveryTypes, open => {
  const collectionUrl = `${API}/delivery_types`;
  const recordUrl = `${collectionUrl}/${RECORD_ID}`;

  it('offers the supported carriers', fakeAsync(() => {
    const s = open('create');

    expect(s.page.options('Carrier')).toEqual(['DHL', 'DPD', 'GLS', 'UPS', 'Other']);
  }));

  it('sends the selected carrier code', fakeAsync(() => {
    const s = open('edit');

    s.page.select('Carrier', 'OTHER');
    expect(s.page.selections('Carrier')).toEqual(['Other']);
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.carrierCode).toBe('OTHER');
    request.flush({ id: 7 });
  }));

  it('sends a null carrier after the carrier is cleared', fakeAsync(() => {
    const s = open('edit');

    s.page.clearSelect('Carrier');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.carrierCode).toBeNull();
    request.flush({ id: 7 });
  }));

  it('asks for the DHL product only when the carrier is DHL', fakeAsync(() => {
    const s = open('create');
    expect(s.page.hasField('DHL product')).toBeFalse();

    s.page.select('Carrier', 'DHL');
    expect(s.page.hasField('DHL product')).toBeTrue();
    expect(s.page.options('DHL product')).toEqual([
      'Express Worldwide (default)',
      'Express Worldwide',
      'Express 12:00',
      'Express 9:00',
      'Economy Select',
      'Express Easy'
    ]);

    s.page.select('Carrier', 'UPS');
    expect(s.page.hasField('DHL product')).toBeFalse();
  }));

  it('sends the selected DHL product', fakeAsync(() => {
    const s = open('edit');

    s.page.select('DHL product', 'K');
    expect(s.page.selections('DHL product')).toEqual(['Express 9:00']);
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.dhlProductCode).toBe('K');
    request.flush({ id: 7 });
  }));

  it('sends no DHL product when the default is chosen', fakeAsync(() => {
    const s = open('edit');

    s.page.select('DHL product', '');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.dhlProductCode).toBeNull();
    request.flush({ id: 7 });
  }));

  it('drops the DHL product when the carrier is no longer DHL', fakeAsync(() => {
    const s = open('edit');

    s.page.select('Carrier', 'OTHER');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.carrierCode).toBe('OTHER');
    expect(request.request.body.dhlProductCode).toBeNull();
    request.flush({ id: 7 });
  }));

  it('accepts a decimal comma in the gross factor and sends it as a decimal string', fakeAsync(() => {
    const s = open('edit');

    s.page.type('Gross factor', '1,5');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.grossFactor).toBe('1.5');
    request.flush({ id: 7 });
  }));

  it('sends the sort order as an integer', fakeAsync(() => {
    const s = open('edit');

    s.page.type('Order', '12');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.sortOrder).toBe(12);
    request.flush({ id: 7 });
  }));

  it('shows the stored flags and sends the flags that were switched', fakeAsync(() => {
    const s = open('edit');
    expect(s.page.isToggled('Active')).toBeTrue();
    expect(s.page.isToggled('Primary delivery method')).toBeTrue();

    s.page.toggle('Active');
    s.page.toggle('Primary delivery method');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.isActive).toBeFalse();
    expect(request.request.body.useAsDefault).toBeFalse();
    request.flush({ id: 7 });
  }));

  it('sends the description written in the editor', fakeAsync(() => {
    const s = open('edit');

    s.page.writeDescription('<p>Next day</p>');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.shortDescription).toBe('<p>Next day</p>');
    request.flush({ id: 7 });
  }));
});

describeScreen('Payment types: details', paymentTypes, open => {
  const collectionUrl = `${API}/payment_types`;
  const recordUrl = `${collectionUrl}/${RECORD_ID}`;

  it('shows the fee and cart limits on the Details tab', fakeAsync(() => {
    const s = open('edit');
    expect(s.page.hasField('Payment fee')).toBeFalse();

    s.page.openTab('Details');

    expect(s.page.input('Remote code').value).toBe('INV');
    expect(s.page.input('Payment fee').value).toBe('2.5');
    expect(s.page.input('Min cart total').value).toBe('10');
    expect(s.page.input('Max cart total').value).toBe('5000');
    expect(s.page.isToggled('Use as default')).toBeTrue();
  }));

  it('sends the fee and cart limits as decimal strings and accepts a decimal comma', fakeAsync(() => {
    const s = open('create');
    s.page.type('Name', 'Card');
    s.page.openTab('Details');
    s.page.type('Remote code', 'CC');
    s.page.type('Payment fee', '1,75');
    s.page.type('Min cart total', '20');
    s.page.type('Max cart total', '2500.50');

    s.page.save();

    const request = expectRequest(s.http, 'POST', collectionUrl);
    expect(request.request.body.remoteCode).toBe('CC');
    expect(request.request.body.paymentFee).toBe('1.75');
    expect(request.request.body.minCartTotal).toBe('20');
    expect(request.request.body.maxCartTotal).toBe('2500.5');
    request.flush({ id: CREATED_ID });
  }));

  it('sends a null remote code after the field is emptied', fakeAsync(() => {
    const s = open('edit');
    s.page.openTab('Details');

    s.page.type('Remote code', '');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.remoteCode).toBeNull();
    request.flush({ id: 7 });
  }));

  it('shows the stored flags and sends the flags that were switched', fakeAsync(() => {
    const s = open('edit');
    expect(s.page.isToggled('Active')).toBeTrue();
    expect(s.page.isToggled('Enable installments')).toBeFalse();

    s.page.toggle('Active');
    s.page.toggle('Enable installments');
    s.page.openTab('Details');
    s.page.toggle('Use as default');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.isActive).toBeFalse();
    expect(request.request.body.enableInstallments).toBeTrue();
    expect(request.request.body.useAsDefault).toBeFalse();
    request.flush({ id: 7 });
  }));

  it('sends the description written in the editor', fakeAsync(() => {
    const s = open('edit');

    s.page.writeDescription('<p>Due in 14 days</p>');
    s.page.save();

    const request = expectRequest(s.http, 'PATCH', recordUrl);
    expect(request.request.body.shortDescription).toBe('<p>Due in 14 days</p>');
    request.flush({ id: 7 });
  }));
});

const DOCUMENT_SCREENS: Array<{ config: CrudEditConfig; tab: string }> = [
  { config: warehouses, tab: 'Warehouse documents' },
  { config: deliveryTypes, tab: 'Delivery type documents' },
  { config: paymentTypes, tab: 'Payment type documents' }
];

DOCUMENT_SCREENS.forEach(({ config, tab }) => {
  const collectionUrl = `${API}/${config.resource}`;
  const recordUrl = `${collectionUrl}/${RECORD_ID}`;
  const manual = (): File => new File(['manual'], 'manual.pdf', { type: 'application/pdf' });
  const manualMedia = { id: 12, filename: 'manual.pdf', mimeType: 'application/pdf', filePath: '/media/manual.pdf' };

  /** File type, name and size cells of the document rows; the empty-state row is left out. */
  const documentRows = (page: EditPage): string[][] =>
    page.tableRows().filter(row => row.length > 1).map(row => row.slice(1, 4));

  describeScreen(`${config.name}: documents`, config, open => {
    it('lists the stored documents on the documents tab', fakeAsync(() => {
      const s = open('edit');

      s.page.openTab(tab);

      expect(documentRows(s.page)).toEqual([['PDF', 'plan.pdf', '2 KB']]);
    }));

    it('uploads a document and links it to the record right away', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);

      s.page.chooseFiles([manual()]);

      const upload = expectRequest(s.http, 'POST', MEDIA_URL);
      expect(upload.request.body instanceof FormData).toBeTrue();
      expect((upload.request.body as FormData).get('file')).toEqual(jasmine.any(File));
      expect(((upload.request.body as FormData).get('file') as File).name).toBe('manual.pdf');
      expect(upload.request.headers.has('Content-Type')).toBeFalse();
      upload.flush(manualMedia);

      const link = expectRequest(s.http, 'PATCH', recordUrl);
      expect(link.request.headers.get('Content-Type')).toBe(MERGE_PATCH);
      expect(link.request.body).toEqual({ documents: [iri('media_items', 11), iri('media_items', 12)] });
      link.flush({ id: 7 });
      s.page.detect();

      expect(documentRows(s.page).map(row => row[1])).toEqual(['plan.pdf', 'manual.pdf']);
    }));

    it('keeps a document uploaded to a new record for the first save', fakeAsync(() => {
      const s = open('create');
      config.fill(s.page);
      s.page.openTab(tab);

      s.page.chooseFiles([manual()]);
      expectRequest(s.http, 'POST', MEDIA_URL).flush(manualMedia);
      s.page.detect();
      s.http.expectNone(req => req.method === 'PATCH');
      s.page.save();

      const request = expectRequest(s.http, 'POST', collectionUrl);
      expect(request.request.body.documents).toEqual([iri('media_items', 12)]);
      request.flush({ id: CREATED_ID });
    }));

    it('links the documents that did upload when another file of the batch fails', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);

      s.page.chooseFiles([manual(), new File(['broken'], 'broken.pdf', { type: 'application/pdf' })]);
      const uploads = s.http.match(req => req.method === 'POST' && req.url === MEDIA_URL);
      uploads[0].flush(manualMedia);
      uploads[1].flush('Too large', { status: 413, statusText: 'Payload Too Large' });

      const link = expectRequest(s.http, 'PATCH', recordUrl);
      expect(link.request.body).toEqual({ documents: [iri('media_items', 11), iri('media_items', 12)] });
      link.flush({ id: 7 });
      s.page.detect();

      expect(s.toast.error).toHaveBeenCalledOnceWith('Failed to upload broken.pdf');
      expect(documentRows(s.page).map(row => row[1])).toEqual(['plan.pdf', 'manual.pdf']);
    }));

    it('reports every rejected file and links nothing when the whole batch fails', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);

      s.page.chooseFiles([manual(), new File(['broken'], 'broken.pdf', { type: 'application/pdf' })]);
      const uploads = s.http.match(req => req.method === 'POST' && req.url === MEDIA_URL);
      uploads[0].flush({ detail: 'File is empty' }, { status: 400, statusText: 'Bad Request' });
      uploads[1].flush('Too large', { status: 413, statusText: 'Payload Too Large' });
      s.page.detect();

      expect(s.toast.error.calls.allArgs()).toEqual([
        ['Failed to upload manual.pdf: File is empty'],
        ['Failed to upload broken.pdf']
      ]);
      s.http.expectNone(req => req.method === 'PATCH');
      expect(documentRows(s.page).map(row => row[1])).toEqual(['plan.pdf']);
    }));

    it('deletes a document and unlinks it from the record', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);
      const row = s.page.component.documentActions.find((a: { id: string }) => a.id === 'delete');

      s.page.component.onDocumentActionClick({ action: row, actionId: 'delete', row: { id: 11 } });

      expectRequest(s.http, 'DELETE', `${MEDIA_URL}/11`).flush(null);
      const link = expectRequest(s.http, 'PATCH', recordUrl);
      expect(link.request.body).toEqual({ documents: [] });
      link.flush({ id: 7 });
      s.page.detect();

      expect(documentRows(s.page)).toEqual([]);
    }));

    it('keeps the document listed and linked when deleting it fails', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);

      s.page.component.deleteDocument(11);
      expectRequest(s.http, 'DELETE', `${MEDIA_URL}/11`).flush('Server error', { status: 500, statusText: 'Server Error' });
      s.page.detect();

      expect(documentRows(s.page).map(row => row[1])).toEqual(['plan.pdf']);
      s.http.expectNone(recordUrl);
    }));

    it('renames a document and keeps its extension', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);

      s.page.component.renameDocument(11);
      s.page.detect();
      expect(s.page.component.isRenameModalOpen()).toBeTrue();
      expect(s.page.component.renameValue()).toBe('plan');
      expect(s.page.component.renameExtension()).toBe('pdf');
      s.page.component.renameValue.set('layout');
      s.page.component.confirmRename();

      const request = expectRequest(s.http, 'PATCH', `${MEDIA_URL}/11`);
      expect(request.request.headers.get('Content-Type')).toBe(MERGE_PATCH);
      expect(request.request.body).toEqual({ filename: 'layout.pdf' });
      request.flush({ id: 11, filename: 'layout.pdf' });
      s.page.detect();

      expect(documentRows(s.page).map(row => row[1])).toEqual(['layout.pdf']);
      expect(s.page.component.isRenameModalOpen()).toBeFalse();
    }));

    it('ignores a rename to an empty name', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);

      s.page.component.renameDocument(11);
      s.page.component.renameValue.set('');
      s.page.component.confirmRename();
      s.page.detect();

      s.http.expectNone(`${MEDIA_URL}/11`);
      expect(documentRows(s.page).map(row => row[1])).toEqual(['plan.pdf']);
    }));

    it('offers bulk deletion only while documents are selected and deletes the selection', fakeAsync(() => {
      const s = open('edit');
      s.page.openTab(tab);
      const bulkDelete = (): HTMLButtonElement | undefined =>
        Array.from((s.page.fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.tabs-header .btn'))
          .find(button => button.textContent?.includes('Delete selected'));
      expect(bulkDelete()).toBeUndefined();

      s.page.component.onSelectAllDocuments();
      s.page.detect();
      bulkDelete()!.click();
      s.page.detect();

      expectRequest(s.http, 'DELETE', `${MEDIA_URL}/11`).flush(null);
      const link = expectRequest(s.http, 'PATCH', recordUrl);
      expect(link.request.body).toEqual({ documents: [] });
      link.flush({ id: 7 });
      expect(documentRows(s.page)).toEqual([]);
      expect(bulkDelete()).toBeUndefined();
    }));
  });
});
