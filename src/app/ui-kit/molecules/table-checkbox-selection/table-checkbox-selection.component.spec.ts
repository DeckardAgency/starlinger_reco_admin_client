import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoggerService } from '@core/services/logger.service';
import { TableCheckboxSelectionComponent } from './table-checkbox-selection.component';

describe('TableCheckboxSelectionComponent', () => {
  let fixture: ComponentFixture<TableCheckboxSelectionComponent>;
  let host: HTMLElement;
  let change: jasmine.Spy;
  let selectAll: jasmine.Spy;
  let selectNone: jasmine.Spy;
  let dropdownToggle: jasmine.Spy;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(TableCheckboxSelectionComponent);
    host = fixture.nativeElement;
    const component = fixture.componentInstance;
    change = jasmine.createSpy('change');
    selectAll = jasmine.createSpy('selectAll');
    selectNone = jasmine.createSpy('selectNone');
    dropdownToggle = jasmine.createSpy('dropdownToggle');
    component.change.subscribe(change);
    component.selectAll.subscribe(selectAll);
    component.selectNone.subscribe(selectNone);
    component.dropdownToggle.subscribe(dropdownToggle);
    set(inputs);
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function mainButton(): HTMLButtonElement {
    return host.querySelector<HTMLButtonElement>('.checkbox-btn')!;
  }

  function menuItem(text: string): HTMLButtonElement {
    const item = Array.from(host.querySelectorAll<HTMLButtonElement>('.header-dropdown__item'))
      .find(el => el.textContent!.trim() === text);
    if (!item) {
      throw new Error(`No menu item "${text}"`);
    }
    return item;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TableCheckboxSelectionComponent],
      providers: [
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']) }
      ]
    });
  });

  describe('row checkbox', () => {
    it('shows the unchecked and the checked icon', () => {
      create();
      expect(host.querySelector('.ui-icon--checkbox-unchecked')).not.toBeNull();
      expect(host.querySelector('.ui-icon--checkbox-checked')).toBeNull();

      set({ checked: true });

      expect(host.querySelector('.ui-icon--checkbox-checked')).not.toBeNull();
      expect(host.querySelector('.ui-icon--checkbox-unchecked')).toBeNull();
    });

    it('asks to select an unchecked row', () => {
      create({ checked: false });

      mainButton().click();

      expect(change).toHaveBeenCalledOnceWith(true);
      expect(dropdownToggle).not.toHaveBeenCalled();
    });

    it('asks to deselect a checked row', () => {
      create({ checked: true });

      mainButton().click();

      expect(change).toHaveBeenCalledOnceWith(false);
    });

    it('leaves the checked state to the parent', () => {
      create({ checked: false });

      mainButton().click();
      fixture.detectChanges();

      expect(host.querySelector('.ui-icon--checkbox-unchecked')).not.toBeNull();
    });

    it('does not trigger a click handler of the surrounding row', () => {
      create();
      const rowClick = jasmine.createSpy('rowClick');
      host.addEventListener('click', rowClick);

      mainButton().click();

      expect(rowClick).not.toHaveBeenCalled();
    });

    it('never shows the header menu', () => {
      create({ isDropdownOpen: true });

      expect(host.querySelector('.header-dropdown')).toBeNull();
    });
  });

  describe('header menu', () => {
    it('asks to open the closed menu', () => {
      create({ isHeader: true });

      mainButton().click();

      expect(dropdownToggle).toHaveBeenCalledOnceWith(true);
      expect(change).not.toHaveBeenCalled();
    });

    it('asks to close the open menu', () => {
      create({ isHeader: true, isDropdownOpen: true });

      mainButton().click();

      expect(dropdownToggle).toHaveBeenCalledOnceWith(false);
    });

    it('shows the menu only while open', () => {
      create({ isHeader: true });
      expect(host.querySelector('.header-dropdown')).toBeNull();

      set({ isDropdownOpen: true });

      expect(Array.from(host.querySelectorAll('.header-dropdown__item')).map(el => el.textContent!.trim()))
        .toEqual(['Select all', 'None']);
    });

    it('selects all rows and closes the menu', () => {
      create({ isHeader: true, isDropdownOpen: true });

      menuItem('Select all').click();

      expect(selectAll).toHaveBeenCalledTimes(1);
      expect(selectNone).not.toHaveBeenCalled();
      expect(dropdownToggle).toHaveBeenCalledOnceWith(false);
    });

    it('clears the selection and closes the menu', () => {
      create({ isHeader: true, isDropdownOpen: true });

      menuItem('None').click();

      expect(selectNone).toHaveBeenCalledTimes(1);
      expect(selectAll).not.toHaveBeenCalled();
      expect(dropdownToggle).toHaveBeenCalledOnceWith(false);
    });

    it('asks to close when the user clicks elsewhere while open', () => {
      create({ isHeader: true, isDropdownOpen: true });

      document.body.click();

      expect(dropdownToggle).toHaveBeenCalledOnceWith(false);
    });

    it('ignores clicks elsewhere while closed', () => {
      create({ isHeader: true, isDropdownOpen: true });
      set({ isDropdownOpen: false });

      document.body.click();

      expect(dropdownToggle).not.toHaveBeenCalled();
    });

    it('ignores clicks elsewhere after it is destroyed', () => {
      create({ isHeader: true, isDropdownOpen: true });

      fixture.destroy();
      document.body.click();

      expect(dropdownToggle).not.toHaveBeenCalled();
    });
  });
});
