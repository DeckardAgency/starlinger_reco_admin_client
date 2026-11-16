import { Component, TemplateRef, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DataTableComponent, SortEvent, TableColumn } from './data-table.component';

interface Row {
  id: number;
  name: string;
  price: number;
}

@Component({
  standalone: true,
  imports: [DataTableComponent],
  template: `
    <ui-data-table
      [columns]="columns"
      [data]="data"
      [sortColumn]="sortColumn"
      [sortDirection]="sortDirection"
      [showHeaders]="showHeaders"
      [emptyMessage]="emptyMessage"
      [loadError]="loadError"
      (sort)="sorts.push($event)"
      (retry)="retries = retries + 1"
    ></ui-data-table>

    <ng-template #priceCell let-row>
      <strong class="price">{{ row.price }} EUR</strong>
    </ng-template>
    <ng-template #actionsCell let-row>
      <button type="button" class="row-action" (click)="clicked.push(row)">Edit</button>
    </ng-template>
    <ng-template #selectHeader>
      <button type="button" class="select-all">All</button>
    </ng-template>
  `
})
class HostComponent {
  @ViewChild('priceCell', { static: true }) priceCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;
  @ViewChild('selectHeader', { static: true }) selectHeader!: TemplateRef<unknown>;

  columns: TableColumn[] = [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'price', label: 'Price', sortable: true, align: 'right', width: '120px' },
    { key: 'id', label: 'Id' }
  ];
  data: Row[] = [
    { id: 1, name: 'Bearing', price: 12 },
    { id: 2, name: 'Gasket', price: 3 }
  ];
  sortColumn: string | null = null;
  sortDirection: 'asc' | 'desc' | null = null;
  showHeaders = true;
  emptyMessage = 'No results';
  loadError: string | null = null;
  retries = 0;
  sorts: SortEvent[] = [];
  clicked: Row[] = [];
}

describe('DataTableComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let hostComponent: HostComponent;
  let host: HTMLElement;

  function headers(): HTMLElement[] {
    return Array.from(host.querySelectorAll<HTMLElement>('.data-table__header-cell'));
  }

  function header(label: string): HTMLElement {
    const cell = headers().find(th => th.textContent!.trim() === label);
    if (!cell) {
      throw new Error(`No header "${label}"`);
    }
    return cell;
  }

  function bodyRows(): string[][] {
    return Array.from(host.querySelectorAll('.data-table__row:not(.data-table__row--empty)'))
      .map(tr => Array.from(tr.querySelectorAll('td')).map(td => td.textContent!.trim()));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    host = fixture.nativeElement;
  });

  describe('rendering', () => {
    it('renders a header per column and a row per record', () => {
      fixture.detectChanges();

      expect(headers().map(th => th.textContent!.trim())).toEqual(['Name', 'Price', 'Id']);
      expect(bodyRows()).toEqual([
        ['Bearing', '12', '1'],
        ['Gasket', '3', '2']
      ]);
    });

    it('hides the header row when headers are switched off', () => {
      hostComponent.showHeaders = false;
      fixture.detectChanges();

      expect(host.querySelector('thead')).toBeNull();
      expect(bodyRows().length).toBe(2);
    });

    it('applies column width and alignment to header and cells', () => {
      fixture.detectChanges();

      const priceHeader = header('Price');
      const priceCell = host.querySelectorAll<HTMLElement>('.data-table__row')[0].querySelectorAll('td')[1];
      expect(priceHeader.style.width).toBe('120px');
      expect(priceHeader.style.textAlign).toBe('right');
      expect(priceCell.style.width).toBe('120px');
      expect(priceCell.style.textAlign).toBe('right');
    });

    it('renders a custom cell template with the row as context', () => {
      hostComponent.columns = [
        { key: 'name', label: 'Name' },
        { key: 'price', label: 'Price', template: hostComponent.priceCell }
      ];
      fixture.detectChanges();

      expect(Array.from(host.querySelectorAll('.price')).map(el => el.textContent!.trim())).toEqual(['12 EUR', '3 EUR']);
    });

    it('passes the row to actions rendered through a cell template', () => {
      hostComponent.columns = [
        { key: 'name', label: 'Name' },
        { key: 'actions', label: '', template: hostComponent.actionsCell }
      ];
      fixture.detectChanges();

      host.querySelectorAll<HTMLButtonElement>('.row-action')[1].click();

      expect(hostComponent.clicked).toEqual([{ id: 2, name: 'Gasket', price: 3 }]);
    });

    it('renders new rows when the data changes', () => {
      fixture.detectChanges();

      hostComponent.data = [{ id: 3, name: 'Seal', price: 5 }];
      fixture.detectChanges();

      expect(bodyRows()).toEqual([['Seal', '5', '3']]);
    });
  });

  describe('empty state', () => {
    it('shows the empty message across all columns when there is no data', () => {
      hostComponent.data = [];
      fixture.detectChanges();

      const cell = host.querySelector<HTMLTableCellElement>('.data-table__cell--empty')!;
      expect(cell.textContent!.trim()).toBe('No results');
      expect(cell.getAttribute('colspan')).toBe('3');
      expect(bodyRows()).toEqual([]);
    });

    it('shows a custom empty message', () => {
      hostComponent.data = [];
      hostComponent.emptyMessage = 'No products found';
      fixture.detectChanges();

      expect(host.querySelector('.data-table__cell--empty')!.textContent!.trim()).toBe('No products found');
    });

    it('shows no empty message when there is data', () => {
      fixture.detectChanges();

      expect(host.querySelector('.data-table__row--empty')).toBeNull();
    });
  });

  describe('load error', () => {
    it('shows the error with a Retry button instead of the empty message', () => {
      hostComponent.data = [];
      hostComponent.loadError = 'The products could not be loaded.';
      fixture.detectChanges();

      const cell = host.querySelector<HTMLTableCellElement>('.data-table__row--error td')!;
      expect(cell.getAttribute('colspan')).toBe('3');
      expect(cell.querySelector('.load-error__message')!.textContent).toBe('The products could not be loaded.');
      expect(host.textContent).not.toContain('No results');
      expect(headers().length).toBe(3);
    });

    it('hides rows of an earlier load while the error is shown', () => {
      hostComponent.loadError = 'The products could not be loaded.';
      fixture.detectChanges();

      expect(bodyRows()).toEqual([]);
      expect(host.querySelector('.data-table__row--error')).not.toBeNull();
    });

    it('emits retry from the Retry button', () => {
      hostComponent.loadError = 'The products could not be loaded.';
      fixture.detectChanges();

      host.querySelector<HTMLButtonElement>('.load-error__retry')!.click();

      expect(hostComponent.retries).toBe(1);
    });

    it('shows the rows again once the error is cleared', () => {
      hostComponent.loadError = 'The products could not be loaded.';
      fixture.detectChanges();

      hostComponent.loadError = null;
      fixture.detectChanges();

      expect(host.querySelector('.data-table__row--error')).toBeNull();
      expect(bodyRows().length).toBe(2);
    });
  });

  describe('sorting', () => {
    it('requests ascending order on the first click of a sortable column', () => {
      fixture.detectChanges();

      header('Name').click();

      expect(hostComponent.sorts).toEqual([{ column: 'name', direction: 'asc' }]);
    });

    it('requests descending order when the column is already ascending', () => {
      hostComponent.sortColumn = 'name';
      hostComponent.sortDirection = 'asc';
      fixture.detectChanges();

      header('Name').click();

      expect(hostComponent.sorts).toEqual([{ column: 'name', direction: 'desc' }]);
    });

    it('clears the order when the column is already descending', () => {
      hostComponent.sortColumn = 'name';
      hostComponent.sortDirection = 'desc';
      fixture.detectChanges();

      header('Name').click();

      expect(hostComponent.sorts).toEqual([{ column: 'name', direction: null }]);
    });

    it('starts ascending again after the order was cleared', () => {
      hostComponent.sortColumn = 'name';
      hostComponent.sortDirection = null;
      fixture.detectChanges();

      header('Name').click();

      expect(hostComponent.sorts).toEqual([{ column: 'name', direction: 'asc' }]);
    });

    it('starts ascending when another column is clicked', () => {
      hostComponent.sortColumn = 'name';
      hostComponent.sortDirection = 'desc';
      fixture.detectChanges();

      header('Price').click();

      expect(hostComponent.sorts).toEqual([{ column: 'price', direction: 'asc' }]);
    });

    it('does not reorder the rows itself', () => {
      fixture.detectChanges();

      header('Price').click();
      fixture.detectChanges();

      expect(bodyRows().map(r => r[0])).toEqual(['Bearing', 'Gasket']);
    });

    it('ignores clicks on a column that is not sortable', () => {
      fixture.detectChanges();

      header('Id').click();

      expect(hostComponent.sorts).toEqual([]);
      expect(header('Id').classList).not.toContain('data-table__header-cell--sortable');
      expect(header('Id').querySelector('svg')).toBeNull();
    });

    it('marks the sorted column with the direction', () => {
      hostComponent.sortColumn = 'price';
      hostComponent.sortDirection = 'desc';
      fixture.detectChanges();

      expect(header('Price').querySelector('svg')!.classList).toContain('data-table__sort-icon--desc');
      expect(header('Name').querySelector('svg')!.classList).not.toContain('data-table__sort-icon--desc');
      expect(header('Name').querySelector('svg')!.classList).not.toContain('data-table__sort-icon--asc');

      hostComponent.sortDirection = 'asc';
      fixture.detectChanges();

      expect(header('Price').querySelector('svg')!.classList).toContain('data-table__sort-icon--asc');
    });

    it('renders a custom header template and leaves its clicks to the template', () => {
      hostComponent.columns = [
        { key: 'select', label: 'Select', sortable: true, headerTemplate: hostComponent.selectHeader },
        { key: 'name', label: 'Name', sortable: true }
      ];
      fixture.detectChanges();

      host.querySelector<HTMLButtonElement>('.select-all')!.click();

      expect(hostComponent.sorts).toEqual([]);
    });
  });

  describe('drag to scroll', () => {
    function wrapper(): HTMLElement {
      return host.querySelector<HTMLElement>('.data-table')!;
    }

    function mouse(type: string, pageX: number, target: EventTarget = document): void {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 });
      Object.defineProperty(event, 'pageX', { value: pageX });
      target.dispatchEvent(event);
    }

    it('marks the table as dragging once the pointer moved past the threshold', () => {
      fixture.detectChanges();

      mouse('mousedown', 100, wrapper());
      mouse('mousemove', 103);
      expect(wrapper().classList).not.toContain('data-table--dragging');

      mouse('mousemove', 80);
      expect(wrapper().classList).toContain('data-table--dragging');

      mouse('mouseup', 80);
      expect(wrapper().classList).not.toContain('data-table--dragging');
    });

    it('stops following the pointer after the button is released', () => {
      fixture.detectChanges();

      mouse('mousedown', 100, wrapper());
      mouse('mouseup', 100);
      mouse('mousemove', 20);

      expect(wrapper().classList).not.toContain('data-table--dragging');
    });
  });
});
