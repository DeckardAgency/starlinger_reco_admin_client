import { Signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { environment } from '@env/environment';

import { CountriesListComponent } from './countries/list/countries-list.component';
import { WarehousesListComponent } from './warehouses/list/warehouses-list.component';
import { TaxTypesListComponent } from './tax-types/list/tax-types-list.component';
import { DeliveryPricesListComponent } from './delivery-prices/list/delivery-prices-list.component';
import { FuelSurchargesListComponent } from './fuel-surcharges/list/fuel-surcharges-list.component';
import { PackagingPricesListComponent } from './packaging-prices/list/packaging-prices-list.component';
import { DiscountsListComponent } from './discounts/list/discounts-list.component';
import { DeliveryTypesListComponent } from './delivery-types/list/delivery-types-list.component';
import { PaymentTypesListComponent } from './payment-types/list/payment-types-list.component';
import { ProductCategoriesListComponent } from './product-categories/list/product-categories-list.component';

/** Page size every list requests. None of the lists offers a page-size control. */
export const PAGE_SIZE = 30;

/** Id of the first sample row in every configuration. */
export const FIRST_ROW_ID = 7;

export type ApiRow = { id: number } & Record<string, unknown>;

export interface Collection {
  member: ApiRow[];
  totalItems: number;
}

export interface CrudListConfig {
  /** Name used in the describe title. */
  name: string;
  component: Type<unknown>;
  /** API collection path below the API root, for example "tax_types". */
  resource: string;
  /** Admin route of the list; "/new" and "/:id/edit" hang below it. */
  route: string;
  /** Key passed to ColumnSettingsService. */
  columnsKey: string;
  addLabel: string;
  /** Whether the header shows the total count next to the title. */
  showsCount: boolean;
  /** Text shown instead of the table while loading; absent when the table stays rendered. */
  loadingText?: string;
  /** Text shown when the collection is empty. */
  emptyText: string;
  /** Labels of the data columns in display order (checkbox and actions columns excluded). */
  headers: string[];
  /** Two API rows; the first has id FIRST_ROW_ID. */
  rows: [ApiRow, ApiRow];
  /** Cell texts the first row renders, aligned with `headers`. */
  rendered: string[];
  /** A sortable column and the order parameter it sends. */
  sort: { label: string; param: string };
  /** A column whose header does not sort. */
  unsortableLabel?: string;
  /** Query parameter that carries the search text. */
  searchParam: string;
  /** Column that cannot be hidden. */
  lockedLabel: string;
  /** Column hidden in the column-visibility tests. */
  hideable: { key: string; label: string };
  /** Confirmation message for deleting the first row. */
  deleteMessage: string;
  /** How a failed delete is reported to the user. */
  deleteFailureFeedback: 'toast' | 'none';
  /** Confirmation message for bulk-deleting both rows; absent when there is no bulk delete. */
  bulkDeleteMessage?: string;
  /** Set when a failed delete inside a bulk delete is not handled. */
  bulkDeleteFailureDefect?: string;
  /** Whether the Active column is an inline toggle that patches `isActive`. */
  activeToggle?: boolean;
  /** Extra collection requested alongside every list load. */
  lookup?: { resource: string; body: Collection };
}

export function apiUrl(path: string): string {
  return `${environment.apiBaseUrl}${environment.apiPath}/${path}`;
}

export function page(member: ApiRow[], totalItems = member.length): Collection {
  return { member, totalItems };
}

export function paramsOf(req: TestRequest): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of req.request.params.keys()) {
    result[key] = req.request.params.get(key) as string;
  }
  return result;
}

function text(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Drives one list component through its template and the HTTP testing backend. */
export class CrudListHarness {
  fixture!: ComponentFixture<unknown>;
  private readonly httpMock = TestBed.inject(HttpTestingController);

  constructor(readonly config: CrudListConfig) {}

  get listUrl(): string {
    return apiUrl(this.config.resource);
  }

  itemUrl(id: number): string {
    return `${this.listUrl}/${id}`;
  }

  /** Creates the component and leaves its first load request open. */
  create(): void {
    this.fixture = TestBed.createComponent(this.config.component);
    this.fixture.detectChanges();
  }

  /** Creates the component and answers its first load. */
  start(body: Collection = page(this.config.rows)): TestRequest {
    this.create();
    const req = this.expectLoad();
    this.respond(req, body);
    return req;
  }

  /** Expects exactly one open list request and returns it without answering. */
  expectLoad(): TestRequest {
    return this.httpMock.expectOne(r => r.method === 'GET' && r.url === this.listUrl);
  }

  expectNoLoad(): void {
    this.httpMock.expectNone(r => r.method === 'GET' && r.url === this.listUrl);
  }

  respond(req: TestRequest, body: Collection = page(this.config.rows)): void {
    this.answerLookup();
    req.flush(body);
    this.fixture.detectChanges();
  }

  fail(req: TestRequest, status = 500): void {
    // The lookup is answered first: a failed list request cancels a pending lookup.
    this.answerLookup();
    req.flush({ detail: 'Server error' }, { status, statusText: 'Error' });
    this.fixture.detectChanges();
  }

  /** Expects a list request, checks nothing about it and answers it. */
  reload(body: Collection = page(this.config.rows)): TestRequest {
    const req = this.expectLoad();
    this.respond(req, body);
    return req;
  }

  /**
   * Answers every list request that is still live and returns those requests.
   * Requests superseded by a newer load are cancelled and are only drained.
   */
  answerLiveLoads(body: Collection): TestRequest[] {
    const live = this.httpMock
      .match(r => r.method === 'GET' && r.url === this.listUrl)
      .filter(r => !r.cancelled);
    for (const req of live) {
      this.answerLookup();
      req.flush(body);
    }
    this.fixture.detectChanges();
    return live;
  }

  private answerLookup(): void {
    const lookup = this.config.lookup;
    if (!lookup) return;
    const open = this.httpMock
      .match(r => r.method === 'GET' && r.url === apiUrl(lookup.resource))
      .filter(r => !r.cancelled);
    for (const req of open) {
      req.flush(lookup.body);
    }
  }

  expectDelete(id: number): TestRequest {
    return this.httpMock.expectOne({ method: 'DELETE', url: this.itemUrl(id) });
  }

  expectPatch(id: number): TestRequest {
    return this.httpMock.expectOne({ method: 'PATCH', url: this.itemUrl(id) });
  }

  // State and DOM readers

  get root(): HTMLElement {
    return this.fixture.nativeElement as HTMLElement;
  }

  isLoading(): boolean {
    return (this.fixture.componentInstance as { isLoading: Signal<boolean> }).isLoading();
  }

  hasTable(): boolean {
    return this.root.querySelector('ui-data-table') !== null;
  }

  rowElements(): HTMLElement[] {
    return Array.from(this.root.querySelectorAll<HTMLElement>('tr.data-table__row:not(.data-table__row--empty)'));
  }

  /** Texts of the data cells of one row (checkbox and actions cells excluded). */
  rowTexts(index = 0): string[] {
    const cells = Array.from(this.rowElements()[index].querySelectorAll('td'));
    return cells.slice(1, -1).map(text);
  }

  headerTexts(): string[] {
    // The actions column has an empty label and is left out.
    return Array.from(this.root.querySelectorAll('.data-table__header-text')).map(text).filter(label => label !== '');
  }

  containerText(): string {
    return text(this.root.querySelector('.table-container'));
  }

  headerCount(): string | null {
    const el = this.root.querySelector('.list-header__count');
    return el ? text(el) : null;
  }

  footerInfo(): string {
    return text(this.root.querySelector('.table-footer__info'));
  }

  // Interactions

  private click(el: Element | null | undefined, what: string): void {
    if (!el) {
      throw new Error(`${what} not found in ${this.config.name} list`);
    }
    (el as HTMLElement).click();
    this.fixture.detectChanges();
  }

  clickHeader(label: string): void {
    const header = Array.from(this.root.querySelectorAll('th.data-table__header-cell'))
      .find(th => text(th.querySelector('.data-table__header-text')) === label);
    this.click(header, `Header "${label}"`);
  }

  clickPage(pageNumber: number): void {
    const button = Array.from(this.root.querySelectorAll('.ui-pagination__page'))
      .find(b => text(b) === String(pageNumber));
    this.click(button, `Page button ${pageNumber}`);
  }

  typeSearch(value: string): void {
    const input = this.root.querySelector<HTMLInputElement>('.search-input__field');
    if (!input) {
      throw new Error(`Search input not found in ${this.config.name} list`);
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
    this.fixture.detectChanges();
  }

  addButton(): HTMLButtonElement | null {
    return this.root.querySelector<HTMLButtonElement>('.list-header .btn--primary');
  }

  clickAdd(): void {
    this.click(this.addButton(), 'Add button');
  }

  clickMobileAdd(): void {
    this.click(this.root.querySelector('.mobile-footer__btn--primary'), 'Mobile add button');
  }

  /** Opens the actions menu of a row and clicks the action with the given label. */
  clickRowAction(rowIndex: number, label: string): void {
    this.click(this.rowElements()[rowIndex]?.querySelector('.actions-trigger'), 'Row actions trigger');
    const item = Array.from(this.root.querySelectorAll('.dropdown-menu__item')).find(b => text(b) === label);
    this.click(item, `Row action "${label}"`);
  }

  isRowMenuOpen(): boolean {
    return this.root.querySelector('.dropdown-menu') !== null;
  }

  toggleRowSelection(rowIndex: number): void {
    this.click(this.rowElements()[rowIndex]?.querySelector('.checkbox-btn'), 'Row checkbox');
  }

  bulkDeleteButton(): HTMLButtonElement | null {
    return this.root.querySelector<HTMLButtonElement>('.list-header .btn--icon');
  }

  clickBulkDelete(): void {
    this.click(this.bulkDeleteButton(), 'Bulk delete button');
  }

  rowSwitch(rowIndex: number): HTMLButtonElement | null {
    return this.rowElements()[rowIndex]?.querySelector<HTMLButtonElement>('button[role="switch"]') ?? null;
  }

  clickRowSwitch(rowIndex: number): void {
    this.click(this.rowSwitch(rowIndex), 'Row toggle');
  }

  openColumnSelector(): void {
    this.click(this.root.querySelector('.column-selector__trigger'), 'Column selector trigger');
  }

  columnCheckbox(label: string): HTMLInputElement | null {
    const item = Array.from(this.root.querySelectorAll('.column-selector__item'))
      .find(el => text(el.querySelector('.column-selector__label')) === label);
    return item?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? null;
  }

  toggleColumn(label: string): void {
    const checkbox = this.columnCheckbox(label);
    if (!checkbox) {
      throw new Error(`Column checkbox "${label}" not found in ${this.config.name} list`);
    }
    checkbox.dispatchEvent(new Event('change'));
    this.fixture.detectChanges();
  }
}

const NAME_SORT = { label: 'Name', param: 'order[name]' };

export const CRUD_LISTS: CrudListConfig[] = [
  {
    name: 'Countries',
    component: CountriesListComponent,
    resource: 'countries',
    route: '/admin/countries',
    columnsKey: 'countries',
    addLabel: 'Add country',
    showsCount: true,
    loadingText: 'Loading countries...',
    emptyText: 'No countries found',
    headers: ['Name', 'Code'],
    rows: [
      { id: FIRST_ROW_ID, name: 'Austria', code: 'AT' },
      { id: 8, name: 'Belgium', code: 'BE' }
    ],
    rendered: ['Austria', 'AT'],
    sort: NAME_SORT,
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'code', label: 'Code' },
    deleteMessage: 'Are you sure you want to delete "Austria"?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 country/countries?'
  },
  {
    name: 'Warehouses',
    component: WarehousesListComponent,
    resource: 'warehouses',
    route: '/admin/warehouses',
    columnsKey: 'warehouses',
    addLabel: 'Add warehouse',
    showsCount: true,
    emptyText: 'No results',
    headers: ['Name', 'Active'],
    rows: [
      { id: FIRST_ROW_ID, name: 'Vienna hub', isActive: true },
      { id: 8, name: 'Graz depot', isActive: false }
    ],
    rendered: ['Vienna hub', ''],
    sort: NAME_SORT,
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'isActive', label: 'Active' },
    deleteMessage: 'Are you sure you want to delete "Vienna hub"?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 warehouse(s)?',
    activeToggle: true
  },
  {
    name: 'Tax types',
    component: TaxTypesListComponent,
    resource: 'tax_types',
    route: '/admin/tax-types',
    columnsKey: 'tax-types',
    addLabel: 'Add tax type',
    showsCount: true,
    emptyText: 'No results',
    headers: ['Name', 'Percent'],
    rows: [
      { id: FIRST_ROW_ID, name: 'Standard', percent: '20' },
      { id: 8, name: 'Reduced', percent: '10.5' }
    ],
    rendered: ['Standard', '20,00'],
    sort: NAME_SORT,
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'percent', label: 'Percent' },
    deleteMessage: 'Are you sure you want to delete "Standard"?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 tax type(s)?'
  },
  {
    name: 'Delivery prices',
    component: DeliveryPricesListComponent,
    resource: 'delivery_prices',
    route: '/admin/delivery-prices',
    columnsKey: 'delivery-prices',
    addLabel: 'Add delivery price',
    showsCount: true,
    emptyText: 'No results',
    headers: ['ID', 'Delivery type', 'Size from', 'Price base', 'Step starts at', 'For every next size', 'Price base step'],
    rows: [
      {
        id: FIRST_ROW_ID,
        name: 'DP-7',
        deliveryType: { id: 3, name: 'DHL Express' },
        sizeFrom: '0.50',
        priceBase: '12.5',
        stepStartsAt: '30.00',
        forEveryNextSize: '5.00',
        priceBaseStep: '2.10'
      },
      {
        id: 8,
        name: 'DP-8',
        deliveryType: null,
        sizeFrom: '1.00',
        priceBase: '20',
        stepStartsAt: null,
        forEveryNextSize: null,
        priceBaseStep: null
      }
    ],
    rendered: ['DP-7', 'DHL Express', '0.50', '12,50 €', '30.00', '5.00', '2.10'],
    sort: { label: 'ID', param: 'order[name]' },
    unsortableLabel: 'Delivery type',
    searchParam: 'name',
    lockedLabel: 'ID',
    hideable: { key: 'priceBase', label: 'Price base' },
    deleteMessage: 'Are you sure you want to delete this delivery price?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 delivery price(s)?'
  },
  {
    name: 'Fuel surcharges',
    component: FuelSurchargesListComponent,
    resource: 'fuel_surcharges',
    route: '/admin/fuel-surcharges',
    columnsKey: 'fuel-surcharges',
    addLabel: 'Add option',
    showsCount: false,
    emptyText: 'No results',
    headers: ['Date', 'Surcharge', 'Delivery type'],
    rows: [
      { id: FIRST_ROW_ID, date: '2026-03-01', fuelSurcharge: '12.5', deliveryType: '/api/v1/delivery_types/3' },
      { id: 8, date: '2026-04-01', fuelSurcharge: '13', deliveryType: { id: 4, name: 'Pickup' } }
    ],
    rendered: ['01.03.2026', '12,5000', 'DHL Express'],
    sort: { label: 'Date', param: 'order[date]' },
    unsortableLabel: 'Delivery type',
    searchParam: 'name',
    lockedLabel: 'Date',
    hideable: { key: 'fuelSurcharge', label: 'Surcharge' },
    deleteMessage: 'Are you sure you want to delete this fuel surcharge?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 fuel surcharge(s)?',
    lookup: {
      resource: 'delivery_types',
      body: { member: [{ id: 3, name: 'DHL Express' }, { id: 4, name: 'Pickup' }], totalItems: 2 }
    }
  },
  {
    name: 'Packaging prices',
    component: PackagingPricesListComponent,
    resource: 'packaging_prices',
    route: '/admin/packaging-prices',
    columnsKey: 'packaging-prices',
    addLabel: 'Add option',
    showsCount: false,
    emptyText: 'No results',
    headers: ['Name', 'Size from', 'Size to', 'Price base'],
    rows: [
      { id: FIRST_ROW_ID, name: 'Small box', sizeFrom: '0.00', sizeTo: '5.50', priceBase: '3.9' },
      { id: 8, name: 'Large box', sizeFrom: '5.50', sizeTo: null, priceBase: '7' }
    ],
    rendered: ['Small box', '0', '5.5', '3,90 €'],
    sort: NAME_SORT,
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'sizeTo', label: 'Size to' },
    deleteMessage: 'Are you sure you want to delete "Small box"?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 packaging price(s)?'
  },
  {
    name: 'Discounts',
    component: DiscountsListComponent,
    resource: 'discounts',
    route: '/admin/discounts',
    columnsKey: 'discounts',
    addLabel: 'Add discount',
    showsCount: false,
    emptyText: 'No results',
    headers: ['Id', 'Name', 'Status', 'Adjustment', 'Clients'],
    rows: [
      {
        id: FIRST_ROW_ID,
        name: 'Partner',
        isActive: true,
        adjustmentPercent: '-20.00',
        clients: ['/api/v1/clients/1', '/api/v1/clients/2']
      },
      { id: 8, name: 'Retail', isActive: false, adjustmentPercent: '12.50', clients: [] }
    ],
    rendered: ['7', 'Partner', 'Active', '−20 %', '2'],
    sort: NAME_SORT,
    unsortableLabel: 'Clients',
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'clientCount', label: 'Clients' },
    deleteMessage: 'Are you sure you want to delete "Partner"?',
    deleteFailureFeedback: 'none'
  },
  {
    name: 'Delivery types',
    component: DeliveryTypesListComponent,
    resource: 'delivery_types',
    route: '/admin/delivery-types',
    columnsKey: 'delivery-types',
    addLabel: 'Add delivery type',
    showsCount: true,
    emptyText: 'No results',
    headers: ['Name', 'Active'],
    rows: [
      { id: FIRST_ROW_ID, name: 'DHL Express', isActive: true },
      { id: 8, name: 'Pickup', isActive: false }
    ],
    rendered: ['DHL Express', ''],
    sort: NAME_SORT,
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'isActive', label: 'Active' },
    deleteMessage: 'Are you sure you want to delete "DHL Express"?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 delivery type(s)?',
    activeToggle: true
  },
  {
    name: 'Payment types',
    component: PaymentTypesListComponent,
    resource: 'payment_types',
    route: '/admin/payment-types',
    columnsKey: 'payment-types',
    addLabel: 'Add payment type',
    showsCount: true,
    emptyText: 'No results',
    headers: ['ID', 'Name', 'Active'],
    rows: [
      { id: FIRST_ROW_ID, name: 'Invoice', isActive: true },
      { id: 8, name: 'Credit card', isActive: false }
    ],
    rendered: ['7', 'Invoice', ''],
    sort: NAME_SORT,
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'id', label: 'ID' },
    deleteMessage: 'Are you sure you want to delete "Invoice"?',
    deleteFailureFeedback: 'none',
    bulkDeleteMessage: 'Are you sure you want to delete 2 payment type(s)?',
    activeToggle: true
  },
  {
    name: 'Product categories',
    component: ProductCategoriesListComponent,
    resource: 'product_groups',
    route: '/admin/product-categories',
    columnsKey: 'product-categories',
    addLabel: 'Add category',
    showsCount: true,
    loadingText: 'Loading product categories...',
    emptyText: 'No product categories found',
    headers: ['ID', 'Name', 'Code', 'Products', 'Active', 'Homepage'],
    rows: [
      { id: FIRST_ROW_ID, name: 'Extruders', productGroupCode: 'EXT', totalProducts: 12, isActive: true, showOnHomepage: false },
      { id: 8, name: 'Filters', productGroupCode: 'FIL', totalProducts: 0, isActive: false, showOnHomepage: true }
    ],
    rendered: ['7', 'Extruders', 'EXT', '12', 'Yes', 'No'],
    sort: NAME_SORT,
    searchParam: 'name',
    lockedLabel: 'Name',
    hideable: { key: 'productGroupCode', label: 'Code' },
    deleteMessage: 'Are you sure you want to delete "Extruders"?',
    deleteFailureFeedback: 'toast',
    bulkDeleteMessage: 'Are you sure you want to delete 2 product category(ies)?',
    bulkDeleteFailureDefect: 'A failed delete inside a bulk delete has no error handler and does not reload the list'
  }
];
