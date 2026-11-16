import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ColumnDefinition, ColumnSelectorComponent } from './column-selector.component';

describe('ColumnSelectorComponent', () => {
  let fixture: ComponentFixture<ColumnSelectorComponent>;
  let emitted: ColumnDefinition[][];
  let columns: ColumnDefinition[];

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function trigger(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('.column-selector__trigger')!;
  }

  function dropdown(): HTMLElement | null {
    return el().querySelector('.column-selector__dropdown');
  }

  function open(): void {
    trigger().click();
    fixture.detectChanges();
  }

  function checkbox(label: string): HTMLInputElement {
    const item = Array.from(el().querySelectorAll<HTMLElement>('.column-selector__item'))
      .find(candidate => candidate.querySelector('.column-selector__label')!.textContent!.trim() === label);
    if (!item) {
      throw new Error(`No column labelled ${label}`);
    }
    return item.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  }

  function toggle(label: string): void {
    checkbox(label).click();
    fixture.detectChanges();
  }

  function action(text: string): HTMLButtonElement {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('.column-selector__action'))
      .find(button => button.textContent!.trim() === text)!;
  }

  function count(): string {
    return el().querySelector('.column-selector__count')!.textContent!.trim();
  }

  function lastEmitted(): ColumnDefinition[] {
    return emitted[emitted.length - 1];
  }

  beforeEach(() => {
    columns = [
      { key: 'name', label: 'Name', visible: true, locked: true },
      { key: 'sku', label: 'SKU', visible: true },
      { key: 'price', label: 'Price', visible: false },
      { key: 'stock', label: 'Stock', visible: true }
    ];
    TestBed.configureTestingModule({ imports: [ColumnSelectorComponent] });
    fixture = TestBed.createComponent(ColumnSelectorComponent);
    emitted = [];
    fixture.componentInstance.columnsChange.subscribe(value => emitted.push(value));
    fixture.componentRef.setInput('columns', columns);
    fixture.detectChanges();
  });

  describe('dropdown', () => {
    it('is closed at first', () => {
      expect(dropdown()).toBeNull();
      expect(trigger().classList).not.toContain('column-selector__trigger--active');
    });

    it('opens and closes with the trigger', () => {
      open();
      expect(dropdown()).not.toBeNull();
      expect(trigger().classList).toContain('column-selector__trigger--active');

      trigger().click();
      fixture.detectChanges();
      expect(dropdown()).toBeNull();
    });

    it('lists every column with its state and the visible count', () => {
      open();

      const items = Array.from(el().querySelectorAll<HTMLElement>('.column-selector__item')).map(item => ({
        label: item.querySelector('.column-selector__label')!.textContent!.trim(),
        checked: item.querySelector<HTMLInputElement>('input')!.checked,
        disabled: item.querySelector<HTMLInputElement>('input')!.disabled,
        lockIcon: !!item.querySelector('.column-selector__lock-icon')
      }));

      expect(items).toEqual([
        { label: 'Name', checked: true, disabled: true, lockIcon: true },
        { label: 'SKU', checked: true, disabled: false, lockIcon: false },
        { label: 'Price', checked: false, disabled: false, lockIcon: false },
        { label: 'Stock', checked: true, disabled: false, lockIcon: false }
      ]);
      expect(count()).toBe('3/4');
    });

    it('closes on a click outside', () => {
      open();

      document.body.click();
      fixture.detectChanges();

      expect(dropdown()).toBeNull();
    });

    it('stays open on a click inside the dropdown', () => {
      open();

      el().querySelector<HTMLElement>('.column-selector__title')!.click();
      fixture.detectChanges();

      expect(dropdown()).not.toBeNull();
    });

    it('stays open while columns are toggled', () => {
      open();

      toggle('SKU');
      toggle('Price');

      expect(dropdown()).not.toBeNull();
    });

    it('does not emit when it is only opened and closed', () => {
      open();
      document.body.click();
      fixture.detectChanges();

      expect(emitted).toEqual([]);
    });
  });

  describe('toggling a column', () => {
    it('hides a visible column and emits the full list', () => {
      open();

      toggle('SKU');

      expect(emitted.length).toBe(1);
      expect(lastEmitted()).toEqual([
        { key: 'name', label: 'Name', visible: true, locked: true },
        { key: 'sku', label: 'SKU', visible: false },
        { key: 'price', label: 'Price', visible: false },
        { key: 'stock', label: 'Stock', visible: true }
      ]);
      expect(checkbox('SKU').checked).toBeFalse();
      expect(count()).toBe('2/4');
    });

    it('shows a hidden column', () => {
      open();

      toggle('Price');

      expect(lastEmitted().find(column => column.key === 'price')!.visible).toBeTrue();
      expect(checkbox('Price').checked).toBeTrue();
      expect(count()).toBe('4/4');
    });

    it('carries earlier changes into the next emission', () => {
      open();

      toggle('SKU');
      toggle('Stock');

      expect(emitted.length).toBe(2);
      expect(lastEmitted().map(column => column.visible)).toEqual([true, false, false, false]);
    });

    it('does not change the array or the objects it was given', () => {
      const snapshot = JSON.parse(JSON.stringify(columns));
      open();

      toggle('SKU');

      expect(columns).toEqual(snapshot);
      expect(lastEmitted()).not.toBe(columns);
    });

    it('does not let a locked column be hidden', () => {
      open();

      expect(checkbox('Name').disabled).toBeTrue();
      fixture.componentInstance.toggleColumn(columns[0]);
      fixture.detectChanges();

      expect(emitted).toEqual([]);
      expect(checkbox('Name').checked).toBeTrue();
    });
  });

  describe('bulk actions', () => {
    it('shows every column with "Select all"', () => {
      open();

      action('Select all').click();
      fixture.detectChanges();

      expect(lastEmitted().map(column => column.visible)).toEqual([true, true, true, true]);
      expect(count()).toBe('4/4');
    });

    it('hides every column except locked ones with "Deselect all"', () => {
      open();

      action('Deselect all').click();
      fixture.detectChanges();

      expect(lastEmitted().map(column => [column.key, column.visible])).toEqual([
        ['name', true],
        ['sku', false],
        ['price', false],
        ['stock', false]
      ]);
      expect(count()).toBe('1/4');
      expect(checkbox('Name').checked).toBeTrue();
    });

    it('keeps the locked flag and labels in the emitted list', () => {
      open();

      action('Deselect all').click();

      expect(lastEmitted()[0]).toEqual({ key: 'name', label: 'Name', visible: true, locked: true });
      expect(lastEmitted()[1]).toEqual({ key: 'sku', label: 'SKU', visible: false });
    });
  });

  it('shows a new list of columns passed in by the parent', () => {
    open();

    fixture.componentRef.setInput('columns', [
      { key: 'email', label: 'Email', visible: true },
      { key: 'role', label: 'Role', visible: false }
    ]);
    fixture.detectChanges();

    expect(Array.from(el().querySelectorAll('.column-selector__label')).map(label => label.textContent!.trim()))
      .toEqual(['Email', 'Role']);
    expect(count()).toBe('1/2');
  });
});
