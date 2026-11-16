import { TestBed } from '@angular/core/testing';
import { ColumnDefinition } from '@shared/components/column-selector/column-selector.component';
import { ColumnSettingsService } from './column-settings.service';

describe('ColumnSettingsService', () => {
  const KEY = 'spec-products';
  const OTHER_KEY = 'spec-orders';
  const STORAGE_KEY = `table-columns-${KEY}`;
  const OTHER_STORAGE_KEY = `table-columns-${OTHER_KEY}`;

  let service: ColumnSettingsService;

  function defaults(): ColumnDefinition[] {
    return [
      { key: 'name', label: 'Name', visible: true, locked: true },
      { key: 'sku', label: 'SKU', visible: true },
      { key: 'price', label: 'Price', visible: false }
    ];
  }

  function visibility(columns: ColumnDefinition[]): Record<string, boolean> {
    return Object.fromEntries(columns.map(c => [c.key, c.visible]));
  }

  function clearStorage(): void {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(OTHER_STORAGE_KEY);
  }

  beforeEach(() => {
    clearStorage();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ColumnSettingsService);
  });

  afterEach(() => clearStorage());

  it('returns the defaults when nothing is saved', () => {
    const source = defaults();

    const loaded = service.loadColumns(KEY, source);

    expect(loaded).toEqual(defaults());
    expect(loaded).not.toBe(source);
  });

  it('saves only the visibility of each column under a key specific to the table', () => {
    const columns = defaults();
    columns[1].visible = false;

    service.saveColumns(KEY, columns);

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ name: true, sku: false, price: false });
  });

  it('restores saved visibility on load', () => {
    const columns = defaults();
    columns[1].visible = false;
    columns[2].visible = true;
    service.saveColumns(KEY, columns);

    const loaded = service.loadColumns(KEY, defaults());

    expect(visibility(loaded)).toEqual({ name: true, sku: false, price: true });
  });

  it('keeps labels, order and flags from the defaults, not from storage', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ price: true, sku: false, name: true }));

    const loaded = service.loadColumns(KEY, defaults());

    expect(loaded).toEqual([
      { key: 'name', label: 'Name', visible: true, locked: true },
      { key: 'sku', label: 'SKU', visible: false },
      { key: 'price', label: 'Price', visible: true }
    ]);
  });

  it('uses the default visibility for columns added after the settings were saved', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: true, sku: false }));

    const loaded = service.loadColumns(KEY, [
      ...defaults(),
      { key: 'stock', label: 'Stock', visible: true }
    ]);

    expect(visibility(loaded)).toEqual({ name: true, sku: false, price: false, stock: true });
  });

  it('ignores saved columns that no longer exist', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: true, removed: true }));

    const loaded = service.loadColumns(KEY, defaults());

    expect(loaded.map(c => c.key)).toEqual(['name', 'sku', 'price']);
  });

  it('keeps the settings of different tables apart', () => {
    const hidden = defaults().map(c => ({ ...c, visible: false }));
    service.saveColumns(KEY, hidden);

    expect(visibility(service.loadColumns(OTHER_KEY, defaults()))).toEqual({ name: true, sku: true, price: false });
    expect(visibility(service.loadColumns(KEY, defaults()))).toEqual({ name: false, sku: false, price: false });
  });

  it('overwrites earlier settings on save', () => {
    service.saveColumns(KEY, defaults().map(c => ({ ...c, visible: false })));
    service.saveColumns(KEY, defaults().map(c => ({ ...c, visible: true })));

    expect(visibility(service.loadColumns(KEY, defaults()))).toEqual({ name: true, sku: true, price: true });
  });

  it('does not modify the default definitions', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ sku: false }));
    const source = defaults();

    service.loadColumns(KEY, source);

    expect(source).toEqual(defaults());
  });

  it('falls back to the defaults when the stored value is not valid JSON', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');

    expect(service.loadColumns(KEY, defaults())).toEqual(defaults());
  });

  it('falls back to the defaults when the stored value is JSON null', () => {
    localStorage.setItem(STORAGE_KEY, 'null');

    expect(service.loadColumns(KEY, defaults())).toEqual(defaults());
  });

  it('falls back to the defaults when the stored value is an empty string', () => {
    localStorage.setItem(STORAGE_KEY, '');

    expect(service.loadColumns(KEY, defaults())).toEqual(defaults());
  });
});
