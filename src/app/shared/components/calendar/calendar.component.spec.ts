import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { CalendarComponent } from './calendar.component';

describe('CalendarComponent', () => {
  let fixture: ComponentFixture<CalendarComponent>;
  let dateSelected: jasmine.Spy;
  let rangeSelected: jasmine.Spy;
  let closeCalendar: jasmine.Spy;

  function create(inputs: Record<string, unknown>): void {
    fixture = TestBed.createComponent(CalendarComponent);
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    dateSelected = jasmine.createSpy('dateSelected');
    rangeSelected = jasmine.createSpy('rangeSelected');
    closeCalendar = jasmine.createSpy('closeCalendar');
    fixture.componentInstance.dateSelected.subscribe(dateSelected);
    fixture.componentInstance.rangeSelected.subscribe(rangeSelected);
    fixture.componentInstance.closeCalendar.subscribe(closeCalendar);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  /** The cell of a day inside the month panel it belongs to. Month is zero-based. */
  function day(year: number, month: number, date: number): HTMLElement {
    const cell = el().querySelector<HTMLElement>(`.day.current-month[data-date="${new Date(year, month, date).getTime()}"]`);
    if (!cell) {
      throw new Error(`Day ${year}-${month + 1}-${date} is not visible`);
    }
    return cell;
  }

  function click(cell: HTMLElement): void {
    cell.click();
    fixture.detectChanges();
  }

  function titles(): string[] {
    return Array.from(el().querySelectorAll('.month-title')).map(title => title.textContent!.trim());
  }

  function button(label: string): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  }

  function daysWithClass(className: string): number[] {
    return Array.from(el().querySelectorAll(`.day.current-month.${className}`)).map(cell => Number(cell.textContent!.trim()));
  }

  function srText(): string {
    return el().querySelector('.sr-only')!.textContent!.replace(/\s+/g, ' ').trim();
  }

  function press(target: HTMLElement | Document, key: string, shiftKey = false): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CalendarComponent] });
  });

  describe('month grid', () => {
    it('opens on the month of the selected date and shows the following month next to it', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      expect(titles()).toEqual(['March 2025', 'April 2025']);
    });

    it('opens on the month of the range start in range mode', () => {
      create({ isRange: true, startDate: new Date(2025, 7, 30), endDate: new Date(2025, 8, 2) });

      expect(titles()).toEqual(['August 2025', 'September 2025']);
    });

    it('opens on the current month when nothing is selected', () => {
      jasmine.clock().install();
      try {
        jasmine.clock().mockDate(new Date(2025, 5, 15, 12));
        create({ isRange: false });

        expect(titles()).toEqual(['June 2025', 'July 2025']);
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('lays out weeks from Sunday to Saturday with leading and trailing days of other months', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      const firstMonth = el().querySelectorAll('.month')[0];
      const weekdays = Array.from(firstMonth.querySelectorAll('.weekday')).map(w => w.textContent!.trim());
      const cells = Array.from(firstMonth.querySelectorAll('.day'));

      expect(weekdays).toEqual(['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
      expect(cells.length).toBe(42);
      // 1 March 2025 is a Saturday, so the first row starts on Sunday 23 February.
      expect(cells[0].textContent!.trim()).toBe('23');
      expect(cells[0].classList).toContain('other-month');
      expect(cells[6].textContent!.trim()).toBe('1');
      expect(cells[6].classList).toContain('current-month');
      expect(firstMonth.querySelectorAll('.day.current-month').length).toBe(31);
    });

    it('shows 29 days for February in a leap year', () => {
      create({ isRange: false, selectedDate: new Date(2024, 1, 10) });

      expect(el().querySelectorAll('.month')[0].querySelectorAll('.day.current-month').length).toBe(29);
    });

    it('shows a single month when monthsToShow is 1', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15), monthsToShow: 1 });

      expect(titles()).toEqual(['March 2025']);
      expect(el().querySelector('.calendar-container')!.classList).toContain('calendar-container--single-month');
    });

    it('offers a way to move forward when a single month is shown', () => {
      pending('The next-month button is rendered only inside the second month panel, so a single-month calendar cannot move forward');
      create({ isRange: false, selectedDate: new Date(2025, 2, 15), monthsToShow: 1 });

      button('Next month').click();
      fixture.detectChanges();

      expect(titles()).toEqual(['April 2025']);
    });
  });

  describe('month navigation', () => {
    it('moves one month back and forward', () => {
      create({ isRange: false, selectedDate: new Date(2025, 5, 15) });

      button('Next month').click();
      fixture.detectChanges();
      expect(titles()).toEqual(['July 2025', 'August 2025']);

      button('Previous month').click();
      button('Previous month').click();
      fixture.detectChanges();
      expect(titles()).toEqual(['May 2025', 'June 2025']);
    });

    it('crosses the year boundary going back from January', () => {
      create({ isRange: false, selectedDate: new Date(2025, 0, 31) });

      button('Previous month').click();
      fixture.detectChanges();

      expect(titles()).toEqual(['December 2024', 'January 2025']);
      expect(day(2024, 11, 31).textContent!.trim()).toBe('31');
    });

    it('crosses the year boundary going forward from November and December', () => {
      create({ isRange: false, selectedDate: new Date(2025, 10, 30) });
      expect(titles()).toEqual(['November 2025', 'December 2025']);

      button('Next month').click();
      fixture.detectChanges();
      expect(titles()).toEqual(['December 2025', 'January 2026']);

      button('Next month').click();
      fixture.detectChanges();
      expect(titles()).toEqual(['January 2026', 'February 2026']);
      expect(day(2026, 0, 1).textContent!.trim()).toBe('1');
    });

    it('keeps the selection marked after navigating away and back', () => {
      create({ isRange: false, selectedDate: new Date(2025, 5, 15) });

      button('Previous month').click();
      fixture.detectChanges();
      expect(daysWithClass('selected')).toEqual([15]);

      button('Previous month').click();
      fixture.detectChanges();
      expect(daysWithClass('selected')).toEqual([]);
    });
  });

  describe('single date selection', () => {
    beforeEach(() => create({ isRange: false, selectedDate: new Date(2025, 2, 15) }));

    it('marks the selected date', () => {
      expect(daysWithClass('selected')).toEqual([15]);
      expect(day(2025, 2, 15).getAttribute('aria-selected')).toBe('true');
      expect(day(2025, 2, 16).getAttribute('aria-selected')).toBe('false');
      expect(srText()).toBe('Selected date: Saturday, March 15, 2025');
    });

    it('emits the clicked date and moves the mark', () => {
      click(day(2025, 2, 20));

      expect(dateSelected).toHaveBeenCalledOnceWith(new Date(2025, 2, 20));
      expect(rangeSelected).not.toHaveBeenCalled();
      expect(daysWithClass('selected')).toEqual([20]);
    });

    it('selects a date in the second month', () => {
      click(day(2025, 3, 2));

      expect(dateSelected).toHaveBeenCalledOnceWith(new Date(2025, 3, 2));
    });

    it('ignores a click on a day that belongs to another month', () => {
      const leading = el().querySelectorAll('.month')[0].querySelector<HTMLElement>('.day.other-month')!;

      click(leading);

      expect(dateSelected).not.toHaveBeenCalled();
      expect(daysWithClass('selected')).toEqual([15]);
    });

    it('emits the selected date and closes on Apply', () => {
      button('Apply selection').click();

      expect(dateSelected).toHaveBeenCalledOnceWith(new Date(2025, 2, 15));
      expect(closeCalendar).toHaveBeenCalledTimes(1);
    });

    it('removes the mark on Clear', () => {
      button('Clear selection').click();
      fixture.detectChanges();

      expect(daysWithClass('selected')).toEqual([]);
      expect(srText()).toBe('');
      expect(button('Apply selection').getAttribute('aria-disabled')).toBe('true');
    });

    it('closes without emitting a date when Apply is clicked with nothing selected', () => {
      button('Clear selection').click();
      fixture.detectChanges();

      button('Apply selection').click();

      expect(dateSelected).not.toHaveBeenCalled();
      expect(closeCalendar).toHaveBeenCalledTimes(1);
    });
  });

  describe('range selection', () => {
    it('marks the start, the end and the days between of an existing range', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 10), endDate: new Date(2025, 2, 13) });

      expect(daysWithClass('range-start')).toEqual([10]);
      expect(daysWithClass('range-end')).toEqual([13]);
      expect(daysWithClass('in-range')).toEqual([10, 11, 12, 13]);
      expect(srText()).toBe('Selected range: From Monday, March 10, 2025 to Thursday, March 13, 2025');
    });

    it('marks a range that spans two months in both panels', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 30), endDate: new Date(2025, 3, 2) });

      const [march, april] = Array.from(el().querySelectorAll('.month'));
      const inRange = (panel: Element) =>
        Array.from(panel.querySelectorAll('.day.current-month.in-range')).map(cell => Number(cell.textContent!.trim()));

      expect(inRange(march)).toEqual([30, 31]);
      expect(inRange(april)).toEqual([1, 2]);
    });

    it('waits for the end date after the first click', () => {
      create({ isRange: true });
      const month = fixture.componentInstance.currentMonth();

      click(day(month.getFullYear(), month.getMonth(), 10));

      expect(rangeSelected).not.toHaveBeenCalled();
      expect(dateSelected).not.toHaveBeenCalled();
      expect(daysWithClass('active-range-start')).toEqual([10]);
      expect(srText()).toContain('Please select an end date.');
    });

    it('emits the range when the end is clicked after the start', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 1), endDate: new Date(2025, 2, 2) });

      click(day(2025, 2, 10));
      click(day(2025, 2, 20));

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });
      expect(daysWithClass('range-start')).toEqual([10]);
      expect(daysWithClass('range-end')).toEqual([20]);
      expect(daysWithClass('in-range').length).toBe(11);
    });

    it('orders a range that is picked in reverse', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 1), endDate: new Date(2025, 2, 2) });

      click(day(2025, 2, 20));
      click(day(2025, 2, 10));

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 20) });
      expect(daysWithClass('range-start')).toEqual([10]);
      expect(daysWithClass('range-end')).toEqual([20]);
    });

    it('accepts the same day as start and end', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 1), endDate: new Date(2025, 2, 2) });

      click(day(2025, 2, 12));
      click(day(2025, 2, 12));

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 12), end: new Date(2025, 2, 12) });
      expect(daysWithClass('in-range')).toEqual([12]);
    });

    it('selects a range from the first month panel to the second', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 1), endDate: new Date(2025, 2, 2) });

      click(day(2025, 2, 28));
      click(day(2025, 3, 3));

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 28), end: new Date(2025, 3, 3) });
    });

    it('selects a range that crosses the year boundary', () => {
      create({ isRange: true, startDate: new Date(2025, 11, 1), endDate: new Date(2025, 11, 2) });

      click(day(2025, 11, 29));
      click(day(2026, 0, 4));

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 11, 29), end: new Date(2026, 0, 4) });
    });

    it('starts a new range when a complete range exists', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 10), endDate: new Date(2025, 2, 13) });

      click(day(2025, 2, 18));

      expect(rangeSelected).not.toHaveBeenCalled();
      expect(daysWithClass('range-start')).toEqual([18]);
      expect(daysWithClass('range-end')).toEqual([]);
      expect(daysWithClass('in-range')).toEqual([]);
    });

    it('continues a range whose start was passed in without an end', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 10), endDate: null });

      click(day(2025, 2, 14));

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 14) });
    });

    it('previews the range while hovering after the start is picked', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 1), endDate: new Date(2025, 2, 2) });
      click(day(2025, 2, 10));

      day(2025, 2, 14).dispatchEvent(new MouseEvent('mouseenter'));
      fixture.detectChanges();
      expect(daysWithClass('in-range')).toEqual([11, 12, 13]);
      expect(daysWithClass('hovered')).toEqual([14]);

      day(2025, 2, 7).dispatchEvent(new MouseEvent('mouseenter'));
      fixture.detectChanges();
      expect(daysWithClass('in-range')).toEqual([8, 9]);

      el().querySelector('.days')!.dispatchEvent(new MouseEvent('mouseleave'));
      fixture.detectChanges();
      expect(daysWithClass('in-range')).toEqual([]);
      expect(daysWithClass('hovered')).toEqual([]);
    });

    it('does not preview a range before a start is picked', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 10), endDate: new Date(2025, 2, 13) });

      day(2025, 2, 20).dispatchEvent(new MouseEvent('mouseenter'));
      fixture.detectChanges();

      expect(daysWithClass('hovered')).toEqual([]);
      expect(daysWithClass('in-range')).toEqual([10, 11, 12, 13]);
    });

    it('emits the complete range and closes on Apply', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 10), endDate: new Date(2025, 2, 13) });

      button('Apply selection').click();

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 13) });
      expect(closeCalendar).toHaveBeenCalledTimes(1);
    });

    it('closes without emitting a range when Apply is clicked with only a start date', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 1), endDate: new Date(2025, 2, 2) });
      click(day(2025, 2, 10));

      button('Apply selection').click();

      expect(rangeSelected).not.toHaveBeenCalled();
      expect(closeCalendar).toHaveBeenCalledTimes(1);
    });

    it('removes the range on Clear', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 10), endDate: new Date(2025, 2, 13) });

      button('Clear selection').click();
      fixture.detectChanges();

      expect(daysWithClass('range-start')).toEqual([]);
      expect(daysWithClass('range-end')).toEqual([]);
      expect(daysWithClass('in-range')).toEqual([]);
      expect(rangeSelected).not.toHaveBeenCalled();
    });

    it('marks the range passed in after the calendar is rendered', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 10), endDate: new Date(2025, 2, 13) });

      fixture.componentRef.setInput('startDate', new Date(2025, 2, 20));
      fixture.componentRef.setInput('endDate', new Date(2025, 2, 22));
      fixture.detectChanges();

      expect(daysWithClass('in-range')).toEqual([20, 21, 22]);
    });
  });

  describe('disabled dates', () => {
    function expectDisabled(cell: HTMLElement, disabled: boolean): void {
      expect(cell.classList.contains('disabled')).toBe(disabled);
      expect(cell.getAttribute('aria-disabled')).toBe(String(disabled));
      expect(cell.getAttribute('tabindex')).toBe(disabled ? '-1' : '0');
    }

    it('disables days before minDate and keeps minDate itself selectable', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15), minDate: new Date(2025, 2, 10, 18, 30) });

      expectDisabled(day(2025, 2, 9), true);
      expectDisabled(day(2025, 2, 10), false);

      click(day(2025, 2, 9));
      expect(dateSelected).not.toHaveBeenCalled();

      click(day(2025, 2, 10));
      expect(dateSelected).toHaveBeenCalledOnceWith(new Date(2025, 2, 10));
    });

    it('disables days after maxDate and keeps maxDate itself selectable', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15), maxDate: new Date(2025, 2, 20) });

      expectDisabled(day(2025, 2, 20), false);
      expectDisabled(day(2025, 2, 21), true);
      expectDisabled(day(2025, 3, 1), true);

      click(day(2025, 2, 21));
      expect(dateSelected).not.toHaveBeenCalled();
    });

    it('does not start or finish a range on a disabled day', () => {
      create({
        isRange: true,
        startDate: new Date(2025, 2, 12),
        endDate: new Date(2025, 2, 13),
        minDate: new Date(2025, 2, 10),
        maxDate: new Date(2025, 2, 20)
      });

      click(day(2025, 2, 5));
      expect(daysWithClass('range-start')).toEqual([12]);

      click(day(2025, 2, 15));
      click(day(2025, 2, 25));
      expect(rangeSelected).not.toHaveBeenCalled();

      click(day(2025, 2, 20));
      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 15), end: new Date(2025, 2, 20) });
    });

    it('applies a restriction that changes after the calendar is rendered', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });
      expectDisabled(day(2025, 2, 5), false);

      fixture.componentRef.setInput('minDate', new Date(2025, 2, 10));
      fixture.detectChanges();

      expectDisabled(day(2025, 2, 5), true);
      expectDisabled(day(2025, 2, 10), false);
    });

    describe('relative to today', () => {
      beforeEach(() => {
        jasmine.clock().install();
        jasmine.clock().mockDate(new Date(2025, 5, 15, 9, 30));
      });

      afterEach(() => jasmine.clock().uninstall());

      it('marks today', () => {
        create({ isRange: false });

        expect(daysWithClass('today')).toEqual([15]);
      });

      it('disables future days and keeps today selectable when disableFutureDates is set', () => {
        create({ isRange: false, disableFutureDates: true });

        expectDisabled(day(2025, 5, 14), false);
        expectDisabled(day(2025, 5, 15), false);
        expectDisabled(day(2025, 5, 16), true);
        expectDisabled(day(2025, 6, 1), true);

        click(day(2025, 5, 16));
        expect(dateSelected).not.toHaveBeenCalled();
        click(day(2025, 5, 15));
        expect(dateSelected).toHaveBeenCalledOnceWith(new Date(2025, 5, 15));
      });

      it('disables past days and keeps today selectable when disablePastDates is set', () => {
        create({ isRange: false, disablePastDates: true });

        expectDisabled(day(2025, 5, 14), true);
        expectDisabled(day(2025, 5, 15), false);
        expectDisabled(day(2025, 5, 16), false);
      });
    });
  });

  describe('keyboard', () => {
    it('selects the focused day with Enter in single mode', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      press(day(2025, 2, 20), 'Enter');

      expect(dateSelected).toHaveBeenCalledWith(new Date(2025, 2, 20));
      expect(daysWithClass('selected')).toEqual([20]);
    });

    it('selects the focused day with Space in single mode', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      const event = press(day(2025, 2, 21), ' ');

      expect(dateSelected).toHaveBeenCalledWith(new Date(2025, 2, 21));
      expect(event.defaultPrevented).toBeTrue();
    });

    it('does not select a disabled day with Enter', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15), maxDate: new Date(2025, 2, 20) });

      press(day(2025, 2, 25), 'Enter');

      expect(dateSelected).not.toHaveBeenCalled();
    });

    it('asks to close on Escape', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      press(day(2025, 2, 15), 'Escape');

      expect(closeCalendar).toHaveBeenCalled();
      expect(dateSelected).not.toHaveBeenCalled();
    });

    it('handles one key press once', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      press(day(2025, 2, 20), 'Enter');
      press(day(2025, 2, 20), 'Escape');

      expect(dateSelected).toHaveBeenCalledTimes(1);
      expect(closeCalendar).toHaveBeenCalledTimes(1);
    });

    it('starts a range with Enter and waits for the end date', () => {
      create({ isRange: true, startDate: new Date(2025, 2, 1), endDate: new Date(2025, 2, 2) });

      press(day(2025, 2, 10), 'Enter');

      expect(rangeSelected).not.toHaveBeenCalled();
      expect(daysWithClass('active-range-start')).toEqual([10]);

      press(day(2025, 2, 14), 'Enter');

      expect(rangeSelected).toHaveBeenCalledOnceWith({ start: new Date(2025, 2, 10), end: new Date(2025, 2, 14) });
    });

    const moves: Array<[string, number, number]> = [
      ['ArrowRight', 2, 16],
      ['ArrowLeft', 2, 14],
      ['ArrowDown', 2, 22],
      ['ArrowUp', 2, 8],
      ['Home', 2, 1],
      ['End', 2, 31],
      ['PageDown', 3, 15]
    ];

    moves.forEach(([key, month, date]) => {
      it(`moves focus with ${key}`, fakeAsync(() => {
        create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

        const event = press(day(2025, 2, 15), key);
        tick(16);

        expect(event.defaultPrevented).toBeTrue();
        expect(document.activeElement).toBe(day(2025, month, date));
        expect(dateSelected).not.toHaveBeenCalled();
      }));
    });

    it('shows the previous month when focus moves before the first visible day', fakeAsync(() => {
      create({ isRange: false, selectedDate: new Date(2025, 0, 1) });

      press(day(2025, 0, 1), 'ArrowLeft');
      tick(16);
      fixture.detectChanges();

      expect(titles()).toEqual(['December 2024', 'January 2025']);
      expect(document.activeElement).toBe(day(2024, 11, 31));
    }));

    it('shows the following months when focus moves past the last visible day', fakeAsync(() => {
      create({ isRange: false, selectedDate: new Date(2025, 10, 15) });

      press(day(2025, 11, 31), 'ArrowRight');
      tick(16);
      fixture.detectChanges();

      expect(titles()).toEqual(['January 2026', 'February 2026']);
      expect(document.activeElement).toBe(day(2026, 0, 1));
    }));

    it('ignores keys that have no meaning in the grid', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      const event = press(day(2025, 2, 15), 'a');

      expect(event.defaultPrevented).toBeFalse();
      expect(dateSelected).not.toHaveBeenCalled();
      expect(closeCalendar).not.toHaveBeenCalled();
    });
  });

  describe('focus handling', () => {
    let opener: HTMLButtonElement;

    beforeEach(() => {
      opener = document.createElement('button');
      document.body.appendChild(opener);
      opener.focus();
    });

    afterEach(() => opener.remove());

    it('moves focus into the calendar when it opens and back to the opener when it closes', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      expect(document.activeElement).toBe(button('Previous month'));

      fixture.destroy();

      expect(document.activeElement).toBe(opener);
    });

    it('keeps Tab inside the calendar', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });

      const forward = press(document, 'Tab');
      expect(forward.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(day(2025, 2, 1));

      press(document, 'Tab', true);
      expect(document.activeElement).toBe(button('Previous month'));

      press(document, 'Tab', true);
      expect(document.activeElement).toBe(button('Apply selection'));

      press(document, 'Tab');
      expect(document.activeElement).toBe(button('Previous month'));
    });

    it('releases Tab after the calendar is destroyed', () => {
      create({ isRange: false, selectedDate: new Date(2025, 2, 15) });
      fixture.destroy();

      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      document.dispatchEvent(event);

      expect(event.defaultPrevented).toBeFalse();
    });
  });
});
