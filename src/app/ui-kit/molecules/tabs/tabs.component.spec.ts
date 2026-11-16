import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TabItem, TabsComponent } from './tabs.component';

const TABS: TabItem[] = [
  { id: 'general', label: 'General' },
  { id: 'prices', label: 'Prices', badge: 0 },
  { id: 'stock', label: 'Stock', badge: 12 },
  { id: 'history', label: 'History', disabled: true }
];

describe('TabsComponent', () => {
  let fixture: ComponentFixture<TabsComponent>;
  let host: HTMLElement;
  let tabChange: jasmine.Spy;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(TabsComponent);
    host = fixture.nativeElement;
    tabChange = jasmine.createSpy('tabChange');
    fixture.componentInstance.tabChange.subscribe(tabChange);
    set({ tabs: TABS, ...inputs });
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function tab(id: string): HTMLButtonElement {
    return host.querySelector<HTMLButtonElement>(`#tab-${id}`)!;
  }

  function selectedIds(): string[] {
    return Array.from(host.querySelectorAll('[role="tab"][aria-selected="true"]')).map(el => el.id.replace('tab-', ''));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TabsComponent] });
  });

  it('renders a tab per item with its label', () => {
    create();

    const labels = Array.from(host.querySelectorAll('.ui-tabs__tab-label')).map(el => el.textContent!.trim());
    expect(labels).toEqual(['General', 'Prices', 'Stock', 'History']);
    expect(host.querySelector('[role="tablist"]')).not.toBeNull();
  });

  it('selects no tab until one is set', () => {
    create();

    expect(selectedIds()).toEqual([]);
  });

  it('marks the active tab set by the parent', () => {
    create({ activeTab: 'prices' });

    expect(selectedIds()).toEqual(['prices']);
    expect(tab('prices').classList).toContain('ui-tabs__tab--active');
  });

  it('follows a later change of the active tab', () => {
    create({ activeTab: 'prices' });

    set({ activeTab: 'stock' });

    expect(selectedIds()).toEqual(['stock']);
  });

  it('activates the clicked tab and emits its id', () => {
    create({ activeTab: 'general' });

    tab('stock').click();
    fixture.detectChanges();

    expect(tabChange).toHaveBeenCalledOnceWith('stock');
    expect(selectedIds()).toEqual(['stock']);
  });

  it('does not activate a disabled tab', () => {
    create({ activeTab: 'general' });

    expect(tab('history').disabled).toBeTrue();
    fixture.componentInstance.selectTab(TABS[3]);
    fixture.detectChanges();

    expect(tabChange).not.toHaveBeenCalled();
    expect(selectedIds()).toEqual(['general']);
  });

  it('shows badges, including a zero, and none when unset', () => {
    create();

    expect(tab('prices').querySelector('.ui-tabs__tab-badge')!.textContent!.trim()).toBe('0');
    expect(tab('stock').querySelector('.ui-tabs__tab-badge')!.textContent!.trim()).toBe('12');
    expect(tab('general').querySelector('.ui-tabs__tab-badge')).toBeNull();
  });

  it('links each tab to its panel', () => {
    create();

    expect(tab('prices').getAttribute('aria-controls')).toBe('panel-prices');
  });

  it('shows a checkmark on the active tab of the underline variant only', () => {
    create({ variant: 'underline', activeTab: 'general' });

    expect(tab('general').querySelector('.ui-tabs__tab-checkmark')).not.toBeNull();
    expect(tab('prices').querySelector('.ui-tabs__tab-checkmark')).toBeNull();
  });

  it('applies variant, size and full width', () => {
    create({ variant: 'pills', size: 'lg', fullWidth: true });

    const classes = host.querySelector('[role="tablist"]')!.classList;
    expect(classes).toContain('ui-tabs--pills');
    expect(classes).toContain('ui-tabs--lg');
    expect(classes).toContain('ui-tabs--full-width');
  });

  it('applies a variant that changes after the first render', () => {
    create({ variant: 'default' });

    set({ variant: 'pills' });

    expect(host.querySelector('[role="tablist"]')!.classList).toContain('ui-tabs--pills');
  });
});
