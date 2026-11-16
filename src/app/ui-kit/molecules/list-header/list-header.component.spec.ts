import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoggerService } from '@core/services/logger.service';
import { ListHeaderComponent } from './list-header.component';

describe('ListHeaderComponent', () => {
  let fixture: ComponentFixture<ListHeaderComponent>;
  let host: HTMLElement;
  let searchQueryChange: jasmine.Spy;
  let add: jasmine.Spy;
  let refresh: jasmine.Spy;
  let exportSpy: jasmine.Spy;
  let bulkDelete: jasmine.Spy;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(ListHeaderComponent);
    host = fixture.nativeElement;
    const component = fixture.componentInstance;
    searchQueryChange = jasmine.createSpy('searchQueryChange');
    add = jasmine.createSpy('add');
    refresh = jasmine.createSpy('refresh');
    exportSpy = jasmine.createSpy('export');
    bulkDelete = jasmine.createSpy('bulkDelete');
    component.searchQueryChange.subscribe(searchQueryChange);
    component.add.subscribe(add);
    component.refresh.subscribe(refresh);
    component.export.subscribe(exportSpy);
    component.bulkDelete.subscribe(bulkDelete);
    set(inputs);
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function searchField(): HTMLInputElement | null {
    return host.querySelector<HTMLInputElement>('.search-input__field');
  }

  function iconButton(icon: string): HTMLButtonElement | null {
    return host.querySelector<HTMLElement>(`.btn--icon .ui-icon--${icon}`)?.closest('button') ?? null;
  }

  function addButton(): HTMLButtonElement | null {
    return host.querySelector<HTMLButtonElement>('.btn--primary');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ListHeaderComponent],
      providers: [
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']) }
      ]
    });
  });

  it('shows the title', () => {
    create({ title: 'Products' });

    expect(host.querySelector('.list-header__title')!.textContent!.trim()).toBe('Products');
  });

  it('shows the count, including zero, and none when unset', () => {
    create({ title: 'Products' });
    expect(host.querySelector('.list-header__count')).toBeNull();

    set({ count: 0 });
    expect(host.querySelector('.list-header__count')!.textContent!.trim()).toBe('0');

    set({ count: 128 });
    expect(host.querySelector('.list-header__count')!.textContent!.trim()).toBe('128');
  });

  describe('search', () => {
    it('shows the bound query', () => {
      create({ searchQuery: 'bearing' });

      expect(searchField()!.value).toBe('bearing');
    });

    it('emits the text as the user types', () => {
      create();

      searchField()!.value = 'gasket';
      searchField()!.dispatchEvent(new Event('input'));

      expect(searchQueryChange).toHaveBeenCalledOnceWith('gasket');
    });

    it('emits an empty string when the field is emptied', () => {
      create({ searchQuery: 'bearing' });

      searchField()!.value = '';
      searchField()!.dispatchEvent(new Event('input'));

      expect(searchQueryChange).toHaveBeenCalledOnceWith('');
    });

    it('is hidden when switched off', () => {
      create({ showSearch: false });

      expect(searchField()).toBeNull();
    });

    it('applies the configured width', () => {
      create({ searchWidth: '320px' });

      expect(host.querySelector<HTMLElement>('.search-input')!.style.width).toBe('320px');
    });
  });

  describe('add button', () => {
    it('is shown with its label by default and emits add', () => {
      create({ addButtonLabel: 'Add product' });

      expect(addButton()!.textContent!.trim()).toBe('Add product');
      addButton()!.click();

      expect(add).toHaveBeenCalledTimes(1);
    });

    it('is hidden when switched off', () => {
      create({ showAddButton: false });

      expect(addButton()).toBeNull();
    });

    it('can be hidden on mobile only', () => {
      create({ hideAddButtonOnMobile: true });

      expect(addButton()!.classList).toContain('btn--hide-on-mobile');
    });
  });

  describe('optional buttons', () => {
    it('are hidden by default', () => {
      create();

      expect(host.querySelectorAll('.btn--icon').length).toBe(0);
    });

    it('emits refresh and shows the loading state', () => {
      create({ showRefreshButton: true });

      iconButton('refresh')!.click();
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(iconButton('refresh')!.classList).not.toContain('btn--loading');

      set({ isRefreshLoading: true });
      expect(iconButton('refresh')!.classList).toContain('btn--loading');
    });

    it('emits export', () => {
      create({ showExportButton: true });

      iconButton('export')!.click();

      expect(exportSpy).toHaveBeenCalledTimes(1);
    });

    it('offers bulk delete only once rows are selected', () => {
      create({ showBulkDeleteButton: true });
      expect(iconButton('trash')).toBeNull();

      set({ isBulkDeleteDisabled: false });
      iconButton('trash')!.click();

      expect(bulkDelete).toHaveBeenCalledTimes(1);
    });

    it('offers no bulk delete when the feature is off, even with rows selected', () => {
      create({ showBulkDeleteButton: false, isBulkDeleteDisabled: false });

      expect(iconButton('trash')).toBeNull();
    });
  });
});
