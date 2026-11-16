import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoggerService } from '@core/services/logger.service';
import { ActionClickEvent, TableAction, TableActionsDropdownComponent } from './table-actions-dropdown.component';

describe('TableActionsDropdownComponent', () => {
  const ROW = { id: 7, name: 'Bearing' };
  const ACTIONS: TableAction[] = [
    { id: 'view', label: 'View', icon: 'search' },
    { id: 'archive', label: 'Archive', disabled: true },
    { id: 'delete', label: 'Delete', icon: 'trash', variant: 'danger' }
  ];

  let fixture: ComponentFixture<TableActionsDropdownComponent>;
  let host: HTMLElement;
  let toggle: jasmine.Spy;
  let actionClick: jasmine.Spy;
  let close: jasmine.Spy;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(TableActionsDropdownComponent);
    host = fixture.nativeElement;
    const component = fixture.componentInstance;
    toggle = jasmine.createSpy('toggle');
    actionClick = jasmine.createSpy('actionClick');
    close = jasmine.createSpy('close');
    component.toggle.subscribe(toggle);
    component.actionClick.subscribe(actionClick);
    component.close.subscribe(close);
    set({ row: ROW, ...inputs });
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function trigger(): HTMLButtonElement {
    return host.querySelector<HTMLButtonElement>('.actions-trigger')!;
  }

  function items(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('.dropdown-menu__item'));
  }

  function item(label: string): HTMLButtonElement {
    const found = items().find(el => el.textContent!.trim() === label);
    if (!found) {
      throw new Error(`No action "${label}"`);
    }
    return found;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TableActionsDropdownComponent],
      providers: [
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']) }
      ]
    });
  });

  it('shows no menu while closed', () => {
    create();

    expect(host.querySelector('.dropdown-menu')).toBeNull();
  });

  it('asks the parent to toggle when the trigger is clicked, without bubbling to the row', () => {
    create();
    const rowClick = jasmine.createSpy('rowClick');
    host.addEventListener('click', rowClick);

    trigger().click();

    expect(toggle).toHaveBeenCalledTimes(1);
    expect(rowClick).not.toHaveBeenCalled();
  });

  it('offers Edit and Delete by default', () => {
    create({ isOpen: true });

    expect(items().map(el => el.textContent!.trim())).toEqual(['Edit', 'Delete']);
    expect(item('Delete').classList).toContain('dropdown-menu__item--danger');
  });

  it('lists the configured actions', () => {
    create({ isOpen: true, actions: ACTIONS });

    expect(items().map(el => el.textContent!.trim())).toEqual(['View', 'Archive', 'Delete']);
    expect(item('Archive').disabled).toBeTrue();
    expect(item('View').disabled).toBeFalse();
  });

  it('emits the clicked action with its row and asks to close', () => {
    create({ isOpen: true, actions: ACTIONS });

    item('Delete').click();

    const expected: ActionClickEvent = { actionId: 'delete', action: ACTIONS[2], row: ROW };
    expect(actionClick).toHaveBeenCalledOnceWith(expected);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('does not bubble an action click to the row', () => {
    create({ isOpen: true, actions: ACTIONS });
    const rowClick = jasmine.createSpy('rowClick');
    host.addEventListener('click', rowClick);

    item('View').click();

    expect(rowClick).not.toHaveBeenCalled();
  });

  it('ignores a disabled action', () => {
    create({ isOpen: true, actions: ACTIONS });

    fixture.componentInstance.onActionClick(ACTIONS[1], new MouseEvent('click'));

    expect(actionClick).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('places the menu below the trigger, aligned to its right edge', () => {
    create();
    spyOn(trigger(), 'getBoundingClientRect').and.returnValue(new DOMRect(300, 100, 32, 32));

    trigger().click();
    set({ isOpen: true });

    const menu = host.querySelector<HTMLElement>('.dropdown-menu')!;
    expect(menu.style.top).toBe('136px');
    expect(menu.style.left).toBe('178px');
  });

  it('asks to close when the user clicks elsewhere while open', () => {
    create({ isOpen: true });

    document.body.click();

    expect(close).toHaveBeenCalledTimes(1);
    expect(actionClick).not.toHaveBeenCalled();
  });

  it('ignores clicks elsewhere while closed', () => {
    create({ isOpen: true });
    set({ isOpen: false });

    document.body.click();

    expect(close).not.toHaveBeenCalled();
  });

  it('ignores clicks elsewhere after it is destroyed', () => {
    create({ isOpen: true });

    fixture.destroy();
    document.body.click();

    expect(close).not.toHaveBeenCalled();
  });
});
