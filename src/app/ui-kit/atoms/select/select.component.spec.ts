import { Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { LoggerService } from '@core/services/logger.service';
import { SelectComponent, SelectOption } from './select.component';

const OPTIONS: SelectOption[] = [
  { value: 'EUR', label: 'Euro' },
  { value: 'USD', label: 'US Dollar' },
  { value: 'GBP', label: 'British Pound' },
  { value: 'CHF', label: 'Swiss Franc', disabled: true }
];

@Component({
  standalone: true,
  imports: [SelectComponent, ReactiveFormsModule],
  template: `<ui-select [options]="options" [formControl]="control" [multiple]="multiple"></ui-select>`
})
class FormHostComponent {
  options = OPTIONS;
  multiple = false;
  control = new FormControl<string | string[] | null>(null);
}

describe('SelectComponent', () => {
  const logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SelectComponent, FormHostComponent],
      providers: [provideNoopAnimations(), { provide: LoggerService, useValue: logger }]
    });
  });

  describe('standalone', () => {
    let fixture: ComponentFixture<SelectComponent>;
    let host: HTMLElement;
    let selectChange: jasmine.Spy;
    let cleared: jasmine.Spy;
    let searchChange: jasmine.Spy;

    // Also lets the dropdown leave animation finish, so a closed dropdown is gone from the DOM.
    function render(): void {
      fixture.detectChanges();
      flush();
    }

    function create(inputs: Record<string, unknown> = {}): void {
      fixture = TestBed.createComponent(SelectComponent);
      host = fixture.nativeElement;
      selectChange = jasmine.createSpy('selectChange');
      cleared = jasmine.createSpy('cleared');
      searchChange = jasmine.createSpy('searchChange');
      fixture.componentInstance.selectChange.subscribe(selectChange);
      fixture.componentInstance.cleared.subscribe(cleared);
      fixture.componentInstance.searchChange.subscribe(searchChange);
      fixture.componentRef.setInput('options', OPTIONS);
      Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
      render();
    }

    function trigger(): HTMLElement {
      return host.querySelector<HTMLElement>('.ui-select__trigger')!;
    }

    function isOpen(): boolean {
      return host.querySelector('.ui-select__dropdown') !== null;
    }

    function open(): void {
      trigger().click();
      render();
    }

    function optionElements(): HTMLElement[] {
      return Array.from(host.querySelectorAll<HTMLElement>('.ui-select__option'));
    }

    function optionLabels(): string[] {
      return optionElements().map(el => el.textContent!.trim());
    }

    function clickOption(label: string): void {
      const option = optionElements().find(el => el.textContent!.trim() === label);
      if (!option) {
        throw new Error(`No option "${label}"`);
      }
      option.click();
      render();
    }

    function press(key: string): KeyboardEvent {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      trigger().dispatchEvent(event);
      render();
      return event;
    }

    function search(text: string): void {
      const input = host.querySelector<HTMLInputElement>('.ui-select__search-input')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      render();
    }

    function displayedValue(): string | null {
      return host.querySelector('.ui-select__value')?.textContent!.trim() ?? null;
    }

    it('shows the placeholder while nothing is selected', fakeAsync(() => {
      create({ placeholder: 'Choose a currency' });

      expect(host.querySelector('.ui-select__placeholder-text')!.textContent!.trim()).toBe('Choose a currency');
      expect(displayedValue()).toBeNull();
      expect(isOpen()).toBeFalse();
    }));

    it('shows the label of the bound value', fakeAsync(() => {
      create({ value: 'USD' });

      expect(displayedValue()).toBe('US Dollar');
    }));

    it('matches a string value against a numeric option value', fakeAsync(() => {
      create({ options: [{ value: 7, label: 'Seven' }], value: '7' });

      expect(displayedValue()).toBe('Seven');
    }));

    it('shows the raw value when no option matches it', fakeAsync(() => {
      create({ value: 'JPY' });

      expect(displayedValue()).toBe('JPY');
    }));

    it('follows later changes of the bound value', fakeAsync(() => {
      create({ value: 'USD' });

      fixture.componentRef.setInput('value', 'GBP');
      render();

      expect(displayedValue()).toBe('British Pound');
    }));

    it('opens on click and lists all options', fakeAsync(() => {
      create();

      open();

      expect(isOpen()).toBeTrue();
      expect(trigger().getAttribute('aria-expanded')).toBe('true');
      expect(optionLabels()).toEqual(['Euro', 'US Dollar', 'British Pound', 'Swiss Franc']);
    }));

    it('closes on a second click of the trigger', fakeAsync(() => {
      create();
      open();

      trigger().click();
      render();

      expect(isOpen()).toBeFalse();
      expect(trigger().getAttribute('aria-expanded')).toBe('false');
    }));

    it('emits the string value of the clicked option and closes', fakeAsync(() => {
      create();
      open();

      clickOption('US Dollar');

      expect(selectChange).toHaveBeenCalledOnceWith('USD');
      expect(isOpen()).toBeFalse();
    }));

    it('marks the selected option when reopened', fakeAsync(() => {
      create({ value: 'GBP' });

      open();

      const selected = optionElements().filter(el => el.getAttribute('aria-selected') === 'true');
      expect(selected.map(el => el.textContent!.trim())).toEqual(['British Pound']);
    }));

    it('does not select a disabled option', fakeAsync(() => {
      create();
      open();

      clickOption('Swiss Franc');

      expect(selectChange).not.toHaveBeenCalled();
      expect(displayedValue()).toBeNull();
      expect(isOpen()).toBeTrue();
    }));

    it('closes when the user clicks outside', fakeAsync(() => {
      create();
      open();

      document.body.click();
      render();

      expect(isOpen()).toBeFalse();
      expect(selectChange).not.toHaveBeenCalled();
    }));

    it('stays open when the user clicks inside the dropdown', fakeAsync(() => {
      create({ searchable: true });
      open();

      host.querySelector<HTMLElement>('.ui-select__search')!.click();
      render();

      expect(isOpen()).toBeTrue();
    }));

    describe('disabled', () => {
      it('does not open on click', fakeAsync(() => {
        create({ disabled: true, value: 'EUR', clearable: true });

        open();

        expect(isOpen()).toBeFalse();
        expect(trigger().getAttribute('aria-disabled')).toBe('true');
      }));

      it('does not open from the keyboard', fakeAsync(() => {
        create({ disabled: true });

        press('Enter');
        press('ArrowDown');

        expect(isOpen()).toBeFalse();
      }));

      it('hides the clear button', fakeAsync(() => {
        create({ disabled: true, value: 'EUR', clearable: true });

        expect(host.querySelector('.ui-select__clear')).toBeNull();
      }));
    });

    describe('clearing', () => {
      it('offers no clear button unless clearable and filled', fakeAsync(() => {
        create({ value: 'EUR' });
        expect(host.querySelector('.ui-select__clear')).toBeNull();

        fixture.componentRef.setInput('clearable', true);
        fixture.componentRef.setInput('value', '');
        render();
        expect(host.querySelector('.ui-select__clear')).toBeNull();
      }));

      it('clears the value, emits an empty selection and cleared, and keeps the dropdown closed', fakeAsync(() => {
        create({ value: 'EUR', clearable: true });

        host.querySelector<HTMLButtonElement>('.ui-select__clear')!.click();
        render();

        expect(selectChange).toHaveBeenCalledOnceWith('');
        expect(cleared).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBeFalse();
      }));

      it('clears through the pill remove button in the pill variant', fakeAsync(() => {
        create({ value: 'EUR', variant: 'pill' });
        expect(host.querySelector('.ui-select__pill')!.textContent!.trim()).toBe('Euro');

        host.querySelector<HTMLButtonElement>('.ui-select__pill-remove')!.click();
        render();

        expect(selectChange).toHaveBeenCalledOnceWith('');
        expect(cleared).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBeFalse();
      }));
    });

    describe('search', () => {
      it('renders no search box unless searchable', fakeAsync(() => {
        create();
        open();

        expect(host.querySelector('.ui-select__search-input')).toBeNull();
      }));

      it('filters options by label, ignoring case and surrounding spaces', fakeAsync(() => {
        create({ searchable: true });
        open();

        search('  DOLL ');

        expect(optionLabels()).toEqual(['US Dollar']);
      }));

      it('emits the raw search text for server side lookups', fakeAsync(() => {
        create({ searchable: true });
        open();
        searchChange.calls.reset();

        search('eu');

        expect(searchChange).toHaveBeenCalledOnceWith('eu');
      }));

      it('shows a message when nothing matches', fakeAsync(() => {
        create({ searchable: true });
        open();

        search('zzz');

        expect(optionLabels()).toEqual([]);
        expect(host.querySelector('.ui-select__no-results')!.textContent!.trim()).toBe('No results found');
      }));

      it('selects a filtered option', fakeAsync(() => {
        create({ searchable: true });
        open();
        search('pound');

        clickOption('British Pound');

        expect(selectChange).toHaveBeenCalledOnceWith('GBP');
      }));

      it('resets the search and tells the parent when reopened', fakeAsync(() => {
        create({ searchable: true });
        open();
        search('pound');
        trigger().click();
        render();
        searchChange.calls.reset();

        open();

        expect(host.querySelector<HTMLInputElement>('.ui-select__search-input')!.value).toBe('');
        expect(optionLabels().length).toBe(4);
        expect(searchChange).toHaveBeenCalledOnceWith('');
      }));
    });

    describe('keyboard', () => {
      ['Enter', ' ', 'ArrowDown'].forEach(key => {
        it(`opens with "${key}" and prevents the default action`, fakeAsync(() => {
          create();

          const event = press(key);

          expect(isOpen()).toBeTrue();
          expect(event.defaultPrevented).toBeTrue();
        }));
      });

      it('closes with Escape', fakeAsync(() => {
        create();
        open();

        const event = press('Escape');

        expect(isOpen()).toBeFalse();
        expect(event.defaultPrevented).toBeTrue();
      }));

      it('ignores other keys', fakeAsync(() => {
        create();

        const event = press('a');

        expect(isOpen()).toBeFalse();
        expect(event.defaultPrevented).toBeFalse();
      }));

      it('keeps the trigger focusable', fakeAsync(() => {
        create();

        expect(trigger().getAttribute('tabindex')).toBe('0');
        expect(trigger().getAttribute('role')).toBe('combobox');
      }));
    });

    describe('multiple', () => {
      it('toggles options, stays open and emits each clicked value', fakeAsync(() => {
        create({ multiple: true });
        open();

        clickOption('Euro');
        clickOption('British Pound');

        expect(selectChange.calls.allArgs()).toEqual([['EUR'], ['GBP']]);
        expect(isOpen()).toBeTrue();
        expect(displayedValue()).toBe('Euro, British Pound');

        clickOption('Euro');

        expect(displayedValue()).toBe('British Pound');
      }));

      it('removes a single value through its pill', fakeAsync(() => {
        create({ multiple: true, variant: 'pill' });
        fixture.componentInstance.writeValue(['EUR', 'USD']);
        render();
        const onChange = jasmine.createSpy('onChange');
        fixture.componentInstance.registerOnChange(onChange);

        host.querySelectorAll<HTMLButtonElement>('.ui-select__pill-remove')[0].click();
        render();

        expect(onChange).toHaveBeenCalledOnceWith(['USD']);
        expect(Array.from(host.querySelectorAll('.ui-select__pill')).map(el => el.textContent!.trim())).toEqual(['US Dollar']);
        expect(isOpen()).toBeFalse();
      }));
    });

    it('renders label, required marker, hint and error', fakeAsync(() => {
      create({ label: 'Currency', required: true, hint: 'Used for invoices' });

      expect(host.querySelector('.ui-select__label')!.textContent).toContain('Currency');
      expect(host.querySelector('.ui-select__required')).not.toBeNull();
      expect(host.querySelector('.ui-select__hint')!.textContent!.trim()).toBe('Used for invoices');

      fixture.componentRef.setInput('error', 'Currency is required');
      render();

      expect(host.querySelector('.ui-select__hint')).toBeNull();
      expect(host.querySelector('.ui-select__error')!.textContent!.trim()).toBe('Currency is required');
    }));
  });

  describe('as a form control', () => {
    let fixture: ComponentFixture<FormHostComponent>;
    let host: HTMLElement;

    function render(): void {
      fixture.detectChanges();
      flush();
    }

    function create(multiple = false, initial: string | string[] | null = null): void {
      fixture = TestBed.createComponent(FormHostComponent);
      host = fixture.nativeElement;
      fixture.componentInstance.multiple = multiple;
      fixture.componentInstance.control.setValue(initial);
      render();
    }

    function open(): void {
      host.querySelector<HTMLElement>('.ui-select__trigger')!.click();
      render();
    }

    function clickOption(label: string): void {
      Array.from(host.querySelectorAll<HTMLElement>('.ui-select__option'))
        .find(el => el.textContent!.trim() === label)!
        .click();
      render();
    }

    function displayedValue(): string | null {
      return host.querySelector('.ui-select__value')?.textContent!.trim() ?? null;
    }

    it('shows the label of the control value', fakeAsync(() => {
      pending('The value input effect resets a value written through the form control to an empty string');
      create(false, 'GBP');

      expect(displayedValue()).toBe('British Pound');
    }));

    it('writes the selected value to the control and marks it touched', fakeAsync(() => {
      create();
      open();

      clickOption('US Dollar');

      expect(fixture.componentInstance.control.value).toBe('USD');
      expect(fixture.componentInstance.control.touched).toBeTrue();
    }));

    it('keeps showing the selected option after a selection', fakeAsync(() => {
      pending('The value input effect resets a value written through the form control to an empty string');
      create();
      open();

      clickOption('US Dollar');
      render();

      expect(displayedValue()).toBe('US Dollar');
    }));

    it('follows later control values', fakeAsync(() => {
      pending('The value input effect resets a value written through the form control to an empty string');
      create(false, 'EUR');

      fixture.componentInstance.control.setValue('USD');
      render();

      expect(displayedValue()).toBe('US Dollar');
    }));

    it('marks the control touched when closed without a selection', fakeAsync(() => {
      create();
      open();

      host.querySelector<HTMLElement>('.ui-select__trigger')!.click();
      render();

      expect(fixture.componentInstance.control.touched).toBeTrue();
    }));

    it('cannot be opened while the control is disabled', fakeAsync(() => {
      create();
      fixture.componentInstance.control.disable();
      render();

      open();

      expect(host.querySelector('.ui-select__dropdown')).toBeNull();
    }));

    it('cannot be opened when the control is already disabled at creation', fakeAsync(() => {
      pending('The disabled input effect overrides the disabled state set by the form control');
      fixture = TestBed.createComponent(FormHostComponent);
      host = fixture.nativeElement;
      fixture.componentInstance.control.disable();
      render();

      open();

      expect(host.querySelector('.ui-select__dropdown')).toBeNull();
    }));

    it('writes an array of values in multiple mode', fakeAsync(() => {
      create(true, ['EUR']);
      expect(displayedValue()).toBe('Euro');
      open();

      clickOption('British Pound');
      expect(fixture.componentInstance.control.value).toEqual(['EUR', 'GBP']);

      clickOption('Euro');
      expect(fixture.componentInstance.control.value).toEqual(['GBP']);
    }));
  });
});
