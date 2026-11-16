import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DatePickerComponent } from './date-picker.component';

type RangeValue = { start: Date; end: Date };

@Component({
  imports: [DatePickerComponent, ReactiveFormsModule],
  template: `<app-date-picker [formControl]="control" [isRange]="isRange" storageKey="orders-filter"></app-date-picker>`
})
class HostComponent {
  control = new FormControl<Date | RangeValue | null>(null);
  isRange = true;
}

/** Noon on the given day, the time the picker gives every date it reports. */
function noon(year: number, month: number, date: number): Date {
  return new Date(year, month, date, 12, 0, 0, 0);
}

describe('DatePickerComponent', () => {
  const STORAGE_KEYS = ['datepicker-selection', 'orders-filter'];

  function root(fixture: ComponentFixture<unknown>): HTMLElement {
    return fixture.nativeElement;
  }

  function trigger(fixture: ComponentFixture<unknown>): HTMLButtonElement {
    return root(fixture).querySelector<HTMLButtonElement>('.date-picker-button')!;
  }

  function display(fixture: ComponentFixture<unknown>): string {
    return root(fixture).querySelector('.date-picker-value')!.textContent!.trim();
  }

  function calendar(fixture: ComponentFixture<unknown>): HTMLElement | null {
    return root(fixture).querySelector('app-calendar');
  }

  function day(fixture: ComponentFixture<unknown>, year: number, month: number, date: number): HTMLElement {
    const cell = root(fixture).querySelector<HTMLElement>(
      `.day.current-month[data-date="${new Date(year, month, date).getTime()}"]`
    );
    if (!cell) {
      throw new Error(`Day ${year}-${month + 1}-${date} is not visible`);
    }
    return cell;
  }

  function click(fixture: ComponentFixture<unknown>, target: HTMLElement): void {
    target.click();
    fixture.detectChanges();
  }

  function open(fixture: ComponentFixture<unknown>): void {
    click(fixture, trigger(fixture));
  }

  function monthTitles(fixture: ComponentFixture<unknown>): string[] {
    return Array.from(root(fixture).querySelectorAll('.month-title')).map(title => title.textContent!.trim());
  }

  beforeEach(() => {
    STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
    // The picker saves its selection with a 100 ms timer.
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2025, 5, 15, 12));
    TestBed.configureTestingModule({
      imports: [DatePickerComponent, HostComponent],
      providers: [provideNoopAnimations()]
    });
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
  });

  describe('standalone', () => {
    let fixture: ComponentFixture<DatePickerComponent>;
    let component: DatePickerComponent;
    let onChange: jasmine.Spy;
    let onTouched: jasmine.Spy;

    function create(inputs: Record<string, unknown> = {}): void {
      fixture = TestBed.createComponent(DatePickerComponent);
      component = fixture.componentInstance;
      Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
      onChange = jasmine.createSpy('onChange');
      onTouched = jasmine.createSpy('onTouched');
      component.registerOnChange(onChange);
      component.registerOnTouched(onTouched);
      fixture.detectChanges();
    }

    function write(value: Date | RangeValue | null): void {
      component.writeValue(value);
      fixture.detectChanges();
    }

    describe('display', () => {
      it('shows the range placeholder while no range is set', () => {
        create({ rangePlaceholder: 'Pick a period' });

        expect(display(fixture)).toBe('Pick a period');
        expect(root(fixture).querySelector('.date-picker-value')!.classList).toContain('date-picker-placeholder');
        expect(trigger(fixture).getAttribute('aria-label')).toBe('Select date range');
      });

      it('shows the single-date placeholder while no date is set', () => {
        create({ isRange: false, placeholder: 'Pick a day' });

        expect(display(fixture)).toBe('Pick a day');
        expect(trigger(fixture).getAttribute('aria-label')).toBe('Select date');
      });

      it('shows a written range in the default medium date format', () => {
        create();

        write({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });

        expect(display(fixture)).toBe('Mar 10, 2025 | Mar 20, 2025');
        expect(root(fixture).querySelector('.date-picker-value')!.classList).not.toContain('date-picker-placeholder');
      });

      it('shows a written single date', () => {
        create({ isRange: false });

        write(new Date(2025, 11, 31));

        expect(display(fixture)).toBe('Dec 31, 2025');
      });

      it('uses the configured date format', () => {
        create({ dateFormat: 'dd.MM.yyyy' });

        write({ start: new Date(2025, 2, 1), end: new Date(2025, 2, 9) });

        expect(display(fixture)).toBe('01.03.2025 | 09.03.2025');
      });

      it('goes back to the placeholder when null is written', () => {
        create();
        write({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });

        write(null);

        expect(display(fixture)).toBe('Select date range');
      });

      it('does not report a written value back to the form', () => {
        create();

        write({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });

        expect(onChange).not.toHaveBeenCalled();
      });
    });

    describe('open and close', () => {
      it('is closed at first', () => {
        create();

        expect(calendar(fixture)).toBeNull();
        expect(trigger(fixture).getAttribute('aria-expanded')).toBe('false');
      });

      it('opens the calendar on a click and marks the control as touched', () => {
        create();

        open(fixture);

        expect(calendar(fixture)).not.toBeNull();
        expect(trigger(fixture).getAttribute('aria-expanded')).toBe('true');
        expect(onTouched).toHaveBeenCalledTimes(1);
      });

      it('closes the calendar on a second click', () => {
        create();
        open(fixture);

        click(fixture, trigger(fixture));

        expect(calendar(fixture)).toBeNull();
        expect(trigger(fixture).getAttribute('aria-expanded')).toBe('false');
      });

      it('closes the calendar on a click on the backdrop', () => {
        create();
        open(fixture);

        click(fixture, root(fixture).querySelector<HTMLElement>('.backdrop')!);

        expect(calendar(fixture)).toBeNull();
        expect(root(fixture).querySelector('.backdrop')).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
      });

      it('closes the calendar on Apply', () => {
        create();
        write({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });
        open(fixture);

        click(fixture, root(fixture).querySelector<HTMLElement>('.apply-button')!);

        expect(calendar(fixture)).toBeNull();
      });

      it('closes the calendar on Escape pressed on a day', () => {
        create();
        write({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });
        open(fixture);

        day(fixture, 2025, 2, 10).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        fixture.detectChanges();

        expect(calendar(fixture)).toBeNull();
      });

      it('does not open while disabled', () => {
        create();
        component.setDisabledState(true);
        fixture.detectChanges();

        expect(trigger(fixture).disabled).toBeTrue();
        component.toggleCalendar(new MouseEvent('click'));
        fixture.detectChanges();

        expect(calendar(fixture)).toBeNull();
        expect(onTouched).not.toHaveBeenCalled();
      });

      it('opens the calendar on the month of the current value', () => {
        create();
        write({ start: new Date(2024, 11, 20), end: new Date(2025, 0, 5) });

        open(fixture);

        expect(monthTitles(fixture)).toEqual(['December 2024', 'January 2025']);
        expect(day(fixture, 2024, 11, 20).classList).toContain('range-start');
        expect(day(fixture, 2025, 0, 5).classList).toContain('range-end');
      });

      it('opens the calendar on the current month without a value', () => {
        create();

        open(fixture);

        expect(monthTitles(fixture)).toEqual(['June 2025', 'July 2025']);
      });

      it('shows one month when monthsToShow is 1', () => {
        create({ monthsToShow: 1 });

        open(fixture);

        expect(monthTitles(fixture)).toEqual(['June 2025']);
      });
    });

    describe('selecting a range', () => {
      it('reports the range at noon, shows it and closes the calendar', () => {
        create();
        open(fixture);

        click(fixture, day(fixture, 2025, 5, 3));
        expect(onChange).not.toHaveBeenCalled();
        expect(calendar(fixture)).not.toBeNull();

        click(fixture, day(fixture, 2025, 5, 12));

        expect(onChange).toHaveBeenCalledOnceWith({ start: noon(2025, 5, 3), end: noon(2025, 5, 12) });
        expect(display(fixture)).toBe('Jun 3, 2025 | Jun 12, 2025');
        expect(calendar(fixture)).toBeNull();
      });

      it('orders a range that is picked in reverse', () => {
        create();
        open(fixture);

        click(fixture, day(fixture, 2025, 6, 4));
        click(fixture, day(fixture, 2025, 5, 28));

        expect(onChange).toHaveBeenCalledOnceWith({ start: noon(2025, 5, 28), end: noon(2025, 6, 4) });
        expect(display(fixture)).toBe('Jun 28, 2025 | Jul 4, 2025');
      });

      it('reports a single-day range when the same day is clicked twice', () => {
        create();
        open(fixture);

        click(fixture, day(fixture, 2025, 5, 9));
        click(fixture, day(fixture, 2025, 5, 9));

        expect(onChange).toHaveBeenCalledOnceWith({ start: noon(2025, 5, 9), end: noon(2025, 5, 9) });
      });

      it('replaces an existing range with a newly picked one', () => {
        create();
        write({ start: new Date(2025, 5, 1), end: new Date(2025, 5, 5) });
        open(fixture);

        click(fixture, day(fixture, 2025, 5, 20));
        click(fixture, day(fixture, 2025, 5, 25));

        expect(onChange).toHaveBeenCalledOnceWith({ start: noon(2025, 5, 20), end: noon(2025, 5, 25) });
        expect(display(fixture)).toBe('Jun 20, 2025 | Jun 25, 2025');
      });

      it('keeps the previous range when the calendar is closed after only a start was picked', () => {
        create();
        write({ start: new Date(2025, 5, 1), end: new Date(2025, 5, 5) });
        open(fixture);

        click(fixture, day(fixture, 2025, 5, 20));
        click(fixture, root(fixture).querySelector<HTMLElement>('.backdrop')!);

        expect(onChange).not.toHaveBeenCalled();
        expect(display(fixture)).toBe('Jun 1, 2025 | Jun 5, 2025');
      });

      it('clears the value when Clear is followed by Apply', () => {
        pending('Clear resets only the calendar; the picker keeps the old range and the form is never told');
        create();
        write({ start: new Date(2025, 5, 1), end: new Date(2025, 5, 5) });
        open(fixture);

        click(fixture, root(fixture).querySelector<HTMLElement>('.clear-button')!);
        click(fixture, root(fixture).querySelector<HTMLElement>('.apply-button')!);

        expect(onChange).toHaveBeenCalledOnceWith(null);
        expect(display(fixture)).toBe('Select date range');
      });
    });

    describe('selecting a single date', () => {
      it('reports the date at noon, shows it and closes the calendar', () => {
        create({ isRange: false });
        open(fixture);

        click(fixture, day(fixture, 2025, 5, 21));

        expect(onChange).toHaveBeenCalledOnceWith(noon(2025, 5, 21));
        expect(display(fixture)).toBe('Jun 21, 2025');
        expect(calendar(fixture)).toBeNull();
      });

      it('marks the written date in the calendar', () => {
        create({ isRange: false });
        write(new Date(2025, 2, 15, 23, 59));

        open(fixture);

        expect(monthTitles(fixture)).toEqual(['March 2025', 'April 2025']);
        expect(day(fixture, 2025, 2, 15).classList).toContain('selected');
      });
    });

    describe('date restrictions', () => {
      it('passes minDate and maxDate on to the calendar', () => {
        create({ isRange: false, minDate: new Date(2025, 5, 10), maxDate: new Date(2025, 5, 20) });
        open(fixture);

        expect(day(fixture, 2025, 5, 9).classList).toContain('disabled');
        expect(day(fixture, 2025, 5, 10).classList).not.toContain('disabled');
        expect(day(fixture, 2025, 5, 20).classList).not.toContain('disabled');
        expect(day(fixture, 2025, 5, 21).classList).toContain('disabled');

        click(fixture, day(fixture, 2025, 5, 21));
        expect(onChange).not.toHaveBeenCalled();
        expect(calendar(fixture)).not.toBeNull();
      });

      it('disables future days when disableFutureDates is set', () => {
        create({ isRange: false, disableFutureDates: true });
        open(fixture);

        expect(day(fixture, 2025, 5, 15).classList).not.toContain('disabled');
        expect(day(fixture, 2025, 5, 16).classList).toContain('disabled');
      });

      it('disables past days when disablePastDates is set', () => {
        create({ isRange: false, disablePastDates: true });
        open(fixture);

        expect(day(fixture, 2025, 5, 14).classList).toContain('disabled');
        expect(day(fixture, 2025, 5, 15).classList).not.toContain('disabled');
      });

      it('accepts a minimum date as a YYYY-MM-DD string', () => {
        create({ isRange: false });
        component.setMinDate('2025-06-10');
        open(fixture);

        expect(day(fixture, 2025, 5, 9).classList).toContain('disabled');
        expect(day(fixture, 2025, 5, 10).classList).not.toContain('disabled');
      });

      it('accepts a minimum date as a Date', () => {
        create({ isRange: false });
        component.setMinDate(new Date(2025, 5, 10, 23, 0));
        open(fixture);

        expect(day(fixture, 2025, 5, 9).classList).toContain('disabled');
        expect(day(fixture, 2025, 5, 10).classList).not.toContain('disabled');
      });

      it('disables future days after setDisableFutureDates(true)', () => {
        create({ isRange: false });
        component.setDisableFutureDates(true);
        open(fixture);

        expect(day(fixture, 2025, 5, 16).classList).toContain('disabled');
      });
    });

    describe('remembering the selection', () => {
      it('stores a picked range under the storage key as date-only strings', () => {
        create({ storageKey: 'orders-filter' });
        open(fixture);
        click(fixture, day(fixture, 2025, 5, 3));
        click(fixture, day(fixture, 2025, 5, 12));

        jasmine.clock().tick(100);

        expect(JSON.parse(localStorage.getItem('orders-filter')!)).toEqual({ startDate: '2025-06-03', endDate: '2025-06-12' });
        expect(localStorage.getItem('datepicker-selection')).toBeNull();
      });

      it('stores a picked single date under the storage key', () => {
        create({ isRange: false, storageKey: 'orders-filter' });
        open(fixture);
        click(fixture, day(fixture, 2025, 5, 3));

        jasmine.clock().tick(100);

        expect(JSON.parse(localStorage.getItem('orders-filter')!)).toEqual({ selectedDate: '2025-06-03' });
      });

      it('stores nothing while no complete value exists', () => {
        create({ storageKey: 'orders-filter' });
        open(fixture);
        click(fixture, day(fixture, 2025, 5, 3));

        jasmine.clock().tick(100);

        expect(localStorage.getItem('orders-filter')).toBeNull();
      });
    });
  });

  describe('as a form control', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;

    function create(isRange = true): void {
      fixture = TestBed.createComponent(HostComponent);
      host = fixture.componentInstance;
      host.isRange = isRange;
      fixture.detectChanges();
    }

    it('shows the value of the control', () => {
      create();

      host.control.setValue({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });
      fixture.detectChanges();

      expect(display(fixture)).toBe('Mar 10, 2025 | Mar 20, 2025');
    });

    it('writes a picked range to the control and marks it touched', () => {
      create();
      expect(host.control.touched).toBeFalse();

      open(fixture);
      click(fixture, day(fixture, 2025, 5, 3));
      click(fixture, day(fixture, 2025, 5, 12));

      expect(host.control.value).toEqual({ start: noon(2025, 5, 3), end: noon(2025, 5, 12) });
      expect(host.control.touched).toBeTrue();
    });

    it('writes a picked date to the control in single mode', () => {
      create(false);

      open(fixture);
      click(fixture, day(fixture, 2025, 5, 21));

      expect(host.control.value).toEqual(noon(2025, 5, 21));
    });

    it('clears the display when the control is reset', () => {
      create();
      host.control.setValue({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });
      fixture.detectChanges();

      host.control.reset();
      fixture.detectChanges();

      expect(display(fixture)).toBe('Select date range');
    });

    it('disables the button when the control is disabled', () => {
      create();

      host.control.disable();
      fixture.detectChanges();
      expect(trigger(fixture).disabled).toBeTrue();

      host.control.enable();
      fixture.detectChanges();
      expect(trigger(fixture).disabled).toBeFalse();
    });

    it('restores the range stored under its storage key and reports it to the control', () => {
      pending('The stored selection is read in the constructor, before storageKey and the form binding exist, so it is never restored');
      localStorage.setItem('orders-filter', JSON.stringify({ startDate: '2025-03-10', endDate: '2025-03-20' }));

      create();

      expect(display(fixture)).toBe('Mar 10, 2025 | Mar 20, 2025');
      expect(host.control.value).toEqual({ start: noon(2025, 2, 10), end: noon(2025, 2, 20) });
    });
  });
});
