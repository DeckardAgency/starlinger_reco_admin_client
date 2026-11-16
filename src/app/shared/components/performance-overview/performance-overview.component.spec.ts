import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { environment } from '@env/environment';
import { LoggerService } from '@core/services/logger.service';
import { PerformanceOverviewComponent } from './performance-overview.component';

describe('PerformanceOverviewComponent', () => {
  const ENDPOINT = `${environment.apiBaseUrl}${environment.apiPath}/dashboard/performance`;
  const STORAGE_KEYS = ['performance-overview-dates', 'datepicker-selection'];
  // Monday 16 November 2026 at noon local time.
  const NOW = new Date(2026, 10, 16, 12, 0, 0);

  const RESPONSE = {
    '@context': '/api/v1/contexts/Dashboard',
    '@id': '/api/v1/dashboard/performance',
    '@type': 'Dashboard',
    period: { start: '2026-10-18', end: '2026-11-16' },
    shopOrders: { value: 42, percentageChange: 12.5, trend: 'up', history: [0, 10] },
    activeCarts: { value: 7, percentageChange: -3, trend: 'down' },
    completedCarts: { value: 0, percentageChange: 0, trend: 'neutral' },
    totalShopRevenue: { value: 12345.6, formatted: '12.345,60 €', percentageChange: 8.2, trend: 'up' },
    cancelledOrdersRevenue: { value: 99, formatted: '99,00 €', percentageChange: -100, trend: 'down' }
  };

  let fixture: ComponentFixture<PerformanceOverviewComponent>;
  let httpMock: HttpTestingController;
  let logger: jasmine.SpyObj<LoggerService>;

  function url(startDate: string, endDate: string): string {
    return `${ENDPOINT}?startDate=${startDate}&endDate=${endDate}`;
  }

  function expectRequest(startDate: string, endDate: string): TestRequest {
    const request = httpMock.expectOne(url(startDate, endDate));
    expect(request.request.method).toBe('GET');
    expect(request.request.body).toBeNull();
    return request;
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  /** Creates the component and returns the request for the default period. */
  function create(): TestRequest {
    fixture = TestBed.createComponent(PerformanceOverviewComponent);
    fixture.detectChanges();
    return expectRequest('2026-10-18', '2026-11-16');
  }

  function respond(request: TestRequest, body: object = RESPONSE): void {
    request.flush(body);
    fixture.detectChanges();
  }

  function preset(label: string): HTMLButtonElement {
    const button = Array.from(el().querySelectorAll<HTMLButtonElement>('.performance-overview__preset-btn'))
      .find(candidate => candidate.textContent!.trim() === label);
    if (!button) {
      throw new Error(`No preset labelled ${label}`);
    }
    return button;
  }

  function clickPreset(label: string): void {
    preset(label).click();
    fixture.detectChanges();
  }

  function activePresets(): string[] {
    return Array.from(el().querySelectorAll('.performance-overview__preset-btn--active')).map(button => button.textContent!.trim());
  }

  function cards(): Array<{ label: string; value: string; change: string }> {
    return Array.from(el().querySelectorAll('.performance-overview__card:not(.performance-overview__card--skeleton)')).map(card => ({
      label: card.querySelector('.performance-overview__card-label')!.textContent!.trim(),
      value: card.querySelector('.performance-overview__card-value')!.textContent!.trim(),
      change: card.querySelector('.performance-overview__percentage > span')!.textContent!.trim()
    }));
  }

  function card(label: string): HTMLElement {
    return Array.from(el().querySelectorAll<HTMLElement>('.performance-overview__card'))
      .find(candidate => candidate.querySelector('.performance-overview__card-label')?.textContent!.trim() === label)!;
  }

  function pickerText(): string {
    return el().querySelector('.date-picker-value')!.textContent!.trim();
  }

  function day(year: number, month: number, date: number): HTMLElement {
    return el().querySelector<HTMLElement>(`.day.current-month[data-date="${new Date(year, month, date).getTime()}"]`)!;
  }

  beforeEach(() => {
    STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
    jasmine.clock().install();
    jasmine.clock().mockDate(NOW);
    logger = jasmine.createSpyObj('LoggerService', ['debug', 'info', 'warn', 'error']);
    TestBed.configureTestingModule({
      imports: [PerformanceOverviewComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        { provide: LoggerService, useValue: logger }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
    httpMock.verify();
  });

  describe('initial load', () => {
    it('requests the last 30 days and marks that preset as active', () => {
      const request = create();

      expect(activePresets()).toEqual(['Last 30 days']);
      expect(pickerText()).toBe('Oct 18, 2026 | Nov 16, 2026');
      respond(request);
    });

    it('shows five placeholder cards while the request is pending', () => {
      const request = create();

      expect(el().querySelectorAll('.performance-overview__card--skeleton').length).toBe(5);
      expect(cards()).toEqual([]);
      expect(el().querySelector('.performance-overview__error')).toBeNull();

      respond(request);

      expect(el().querySelectorAll('.performance-overview__card--skeleton').length).toBe(0);
    });

    it('offers the period presets', () => {
      const request = create();

      expect(Array.from(el().querySelectorAll('.performance-overview__preset-btn')).map(button => button.textContent!.trim()))
        .toEqual(['Today', 'Last 7 days', 'Last 30 days', 'This month', 'Last month', 'This year']);
      respond(request);
    });
  });

  describe('metrics', () => {
    it('shows the counts, the formatted revenue and the change of each metric', () => {
      respond(create());

      expect(cards()).toEqual([
        { label: 'Shop orders', value: '42', change: '+12.5%' },
        { label: 'Active carts', value: '7', change: '-3.0%' },
        { label: 'Completed carts', value: '0', change: '+0.0%' },
        { label: 'Total shop revenue', value: '12.345,60 €', change: '+8.2%' },
        { label: 'Cancelled orders revenue', value: '99,00 €', change: '-100.0%' }
      ]);
    });

    it('styles revenue values as currency and counts as plain numbers', () => {
      respond(create());

      const isCurrency = (label: string) =>
        card(label).querySelector('.performance-overview__card-value')!.classList.contains('performance-overview__card-value--currency');
      expect(isCurrency('Total shop revenue')).toBeTrue();
      expect(isCurrency('Cancelled orders revenue')).toBeTrue();
      expect(isCurrency('Shop orders')).toBeFalse();
    });

    it('marks a rise, a fall and no change', () => {
      respond(create());

      const changeClasses = (label: string) => card(label).querySelector('.performance-overview__percentage')!.classList;
      expect(changeClasses('Shop orders')).toContain('performance-overview__percentage--increasing');
      expect(changeClasses('Active carts')).toContain('performance-overview__percentage--decreasing');
      expect(changeClasses('Completed carts')).toContain('performance-overview__percentage--neutral');
    });

    it('explains each metric in a tooltip', () => {
      respond(create());

      const tooltip = (label: string) => card(label).querySelector('.performance-overview__info-icon')!.getAttribute('title');
      expect(tooltip('Shop orders')).toBe('Total number of orders placed in your shop');
      expect(tooltip('Active carts')).toBe('Shopping carts that are currently active');
      expect(tooltip('Completed carts')).toBe('Shopping carts that were completed');
      expect(tooltip('Total shop revenue')).toBe('Total revenue generated from completed orders');
      expect(tooltip('Cancelled orders revenue')).toBe('Revenue lost from cancelled orders');
    });

    it('draws the sparkline from the history in the response', () => {
      respond(create());

      const path = card('Shop orders').querySelector('.performance-overview__sparkline path')!;
      expect(path.getAttribute('d')).toBe('M2,30 L78,2');
      expect(path.getAttribute('stroke')).toBe('#10b981');
      expect(card('Active carts').querySelector('.performance-overview__sparkline path')!.getAttribute('stroke')).toBe('#ef4444');
      expect(card('Completed carts').querySelector('.performance-overview__sparkline path')!.getAttribute('stroke')).toBe('#9ca3af');
    });

    it('shows zero for metrics that are missing from the response', () => {
      respond(create(), { period: { start: '2026-10-18', end: '2026-11-16' } });

      expect(cards()).toEqual([
        { label: 'Shop orders', value: '0', change: '+0.0%' },
        { label: 'Active carts', value: '0', change: '+0.0%' },
        { label: 'Completed carts', value: '0', change: '+0.0%' },
        { label: 'Total shop revenue', value: '0,00 €', change: '+0.0%' },
        { label: 'Cancelled orders revenue', value: '0,00 €', change: '+0.0%' }
      ]);
      expect(el().querySelector('.performance-overview__error')).toBeNull();
    });
  });

  describe('presets', () => {
    const noonBased: Array<[string, string, string]> = [
      ['Today', '2026-11-16', '2026-11-16'],
      ['Last 7 days', '2026-11-10', '2026-11-16'],
      ['Last 30 days', '2026-10-18', '2026-11-16']
    ];

    noonBased.forEach(([label, start, end]) => {
      it(`requests ${start} to ${end} for "${label}"`, () => {
        respond(create());

        clickPreset(label);

        expect(activePresets()).toEqual([label]);
        respond(expectRequest(start, end));
      });
    });

    it('requests the whole current month for "This month"', () => {
      respond(create());

      clickPreset('This month');

      respond(expectRequest('2026-11-01', '2026-11-30'));
    });

    it('requests the whole previous month for "Last month"', () => {
      respond(create());

      clickPreset('Last month');

      respond(expectRequest('2026-10-01', '2026-10-31'));
    });

    it('requests 1 January to today for "This year"', () => {
      respond(create());

      clickPreset('This year');

      respond(expectRequest('2026-01-01', '2026-11-16'));
    });

    it('shows the preset period in the date picker', () => {
      respond(create());

      clickPreset('Last 7 days');

      expect(pickerText()).toBe('Nov 10, 2026 | Nov 16, 2026');
      respond(expectRequest('2026-11-10', '2026-11-16'));
    });

    it('shows the placeholder cards again while a preset is loading', () => {
      respond(create());

      clickPreset('Today');

      expect(el().querySelectorAll('.performance-overview__card--skeleton').length).toBe(5);
      expect(cards()).toEqual([]);
      respond(expectRequest('2026-11-16', '2026-11-16'));
      expect(cards().length).toBe(5);
    });

    it('ignores the response of an earlier period that arrives late', () => {
      const initial = create();
      clickPreset('Today');
      const today = expectRequest('2026-11-16', '2026-11-16');

      respond(initial, { ...RESPONSE, shopOrders: { value: 999, percentageChange: 1, trend: 'up' } });

      expect(el().querySelectorAll('.performance-overview__card--skeleton').length).toBe(5);

      respond(today);

      expect(cards()[0]).toEqual({ label: 'Shop orders', value: '42', change: '+12.5%' });
    });

    it('ignores the failure of an earlier period that arrives late', () => {
      const initial = create();
      clickPreset('Today');
      const today = expectRequest('2026-11-16', '2026-11-16');

      initial.flush('down', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      respond(today);

      expect(el().querySelector('.performance-overview__error')).toBeNull();
      expect(cards().length).toBe(5);
    });
  });

  describe('custom period', () => {
    function openPicker(): void {
      el().querySelector<HTMLButtonElement>('.date-picker-button')!.click();
      fixture.detectChanges();
    }

    it('requests the range picked in the date picker and clears the active preset', () => {
      respond(create());
      openPicker();

      day(2026, 9, 20).click();
      fixture.detectChanges();
      day(2026, 10, 5).click();
      fixture.detectChanges();

      const request = expectRequest('2026-10-20', '2026-11-05');
      expect(activePresets()).toEqual([]);
      expect(pickerText()).toBe('Oct 20, 2026 | Nov 5, 2026');
      respond(request);
    });

    it('does not offer days in the future', () => {
      respond(create());
      openPicker();

      expect(day(2026, 10, 16).classList).not.toContain('disabled');
      expect(day(2026, 10, 17).classList).toContain('disabled');

      day(2026, 10, 17).click();
      fixture.detectChanges();
      httpMock.expectNone(() => true);
    });

    it('does not offer days before 2022', () => {
      respond(create());
      openPicker();
      const previous = el().querySelector<HTMLButtonElement>('button[aria-label="Previous month"]')!;
      // From October 2026 back to December 2021.
      for (let i = 0; i < 58; i++) {
        previous.click();
      }
      fixture.detectChanges();

      expect(el().querySelector('.month-title')!.textContent!.trim()).toBe('December 2021');
      expect(day(2021, 11, 31).classList).toContain('disabled');
      expect(day(2022, 0, 1).classList).not.toContain('disabled');
    });
  });

  describe('errors', () => {
    it('shows an error with a retry button when the request fails', () => {
      create().flush('down', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(el().querySelector('.performance-overview__error p')!.textContent!.trim())
        .toBe('Failed to load performance data. Please try again.');
      expect(el().querySelector('.performance-overview__retry-button')!.textContent!.trim()).toBe('Retry');
      expect(cards()).toEqual([]);
      expect(el().querySelectorAll('.performance-overview__card--skeleton').length).toBe(0);
      expect(logger.error).toHaveBeenCalled();
    });

    it('shows the error for a network failure', () => {
      create().error(new ProgressEvent('error'));
      fixture.detectChanges();

      expect(el().querySelector('.performance-overview__error')).not.toBeNull();
    });

    it('repeats the request for the same period on Retry and shows the data', () => {
      create().flush('down', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      el().querySelector<HTMLButtonElement>('.performance-overview__retry-button')!.click();
      fixture.detectChanges();

      expect(el().querySelector('.performance-overview__error')).toBeNull();
      expect(el().querySelectorAll('.performance-overview__card--skeleton').length).toBe(5);

      respond(expectRequest('2026-10-18', '2026-11-16'));

      expect(el().querySelector('.performance-overview__error')).toBeNull();
      expect(cards()[0]).toEqual({ label: 'Shop orders', value: '42', change: '+12.5%' });
    });

    it('clears the error when another period loads', () => {
      create().flush('down', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      clickPreset('Today');
      respond(expectRequest('2026-11-16', '2026-11-16'));

      expect(el().querySelector('.performance-overview__error')).toBeNull();
      expect(cards().length).toBe(5);
    });
  });

  it('does not react to a response that arrives after it is destroyed', () => {
    const request = create();

    fixture.destroy();

    expect(request.cancelled).toBeTrue();
  });
});
