import { DebugElement } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';

import { DhlParty, DhlPrefill, DhlRateQuote, DhlRatesResponse } from '@core/models/dhl-shipment.model';
import { DhlShipmentService } from '@core/services/http/dhl-shipment.service';
import { AlertService } from '@services/alert.service';
import { DhlShipmentModalComponent, RATE_REQUOTE_DELAY_MS } from './dhl-shipment-modal.component';

describe('DhlShipmentModalComponent', () => {
  let fixture: ComponentFixture<DhlShipmentModalComponent>;
  let alert: jasmine.SpyObj<AlertService>;
  let dhlService: jasmine.SpyObj<DhlShipmentService>;
  let booked: DhlPrefill[];
  let closed: number;

  function party(overrides: Partial<DhlParty> = {}): DhlParty {
    return {
      companyName: 'Starlinger',
      fullName: 'Eva Gruber',
      addressLine1: 'Furtherstrasse 47a',
      addressLine2: '',
      postalCode: '2564',
      cityName: 'Weissenbach',
      countryCode: 'AT',
      email: 'warehouse@example.test',
      phone: '+43 2674 800',
      vatNumber: 'ATU123',
      ...overrides
    };
  }

  function rate(overrides: Partial<DhlRateQuote> = {}): DhlRateQuote {
    return {
      productCode: 'U',
      productName: 'Express Worldwide',
      price: 45.2,
      currency: 'EUR',
      estimatedDeliveryAt: null,
      pickupCutoffAt: null,
      requiresAgreement: false,
      ...overrides
    };
  }

  function makePrefill(overrides: Partial<DhlPrefill> = {}): DhlPrefill {
    return {
      shipper: party(),
      receiver: party({
        companyName: 'Acme', fullName: 'Ana Kovac', addressLine1: 'Main St 1', postalCode: '10000',
        cityName: 'Zagreb', countryCode: 'HR', email: 'ana@acme.test', phone: '+385 1 444', vatNumber: ''
      }),
      isCustomsDeclarable: false,
      productCode: 'U',
      plannedShippingDate: '2026-12-10',
      plannedShippingTime: '13:00',
      reference: 'EA2068302',
      labelFormat: 'a4',
      packages: [{ weight: 2, length: 30, width: 20, height: 10 }],
      description: 'Spare parts',
      incoterm: 'DAP',
      currency: 'EUR',
      declaredValue: 250,
      lineItems: [
        { orderItemId: 1, partNo: 'P-100', description: 'Blade', quantity: 2, unitPrice: 100, hsCode: '84779080', countryOfOrigin: 'AT', netWeight: 1.5 },
        { orderItemId: 2, partNo: null, description: 'Filter', quantity: 1, unitPrice: 50, hsCode: '', countryOfOrigin: '', netWeight: null }
      ],
      pickup: { requested: false, readyTime: '13:00', closeTime: '16:00', location: 'Reception' },
      rates: [],
      rateError: null,
      isTestEnvironment: false,
      issues: [],
      ...overrides
    };
  }

  // Opens the modal with the given prefill.
  function open(prefill: DhlPrefill = makePrefill(), inputs: Record<string, unknown> = {}): void {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('prefill', prefill);
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function form(): DhlPrefill {
    return fixture.componentInstance.form()!;
  }

  function clean(value: string | null | undefined): string {
    return (value ?? '').replace(/\s+/g, ' ').trim();
  }

  function text(selector?: string): string {
    const root: HTMLElement = fixture.nativeElement;
    return clean((selector ? root.querySelector(selector) : root)?.textContent);
  }

  function section(title: string): DebugElement {
    const match = fixture.debugElement.queryAll(By.css('.dhl__section'))
      .find(de => clean(de.query(By.css('.dhl__section-title')).nativeElement.textContent).startsWith(title));
    if (!match) {
      throw new Error(`Section "${title}" not found`);
    }
    return match;
  }

  function fieldOf(root: DebugElement, label: string): DebugElement {
    const match = root.queryAll(By.css('.dhl__field'))
      .find(de => clean(de.query(By.css('.dhl__label')).nativeElement.textContent).replace(/\*$/, '') === label);
    if (!match) {
      throw new Error(`Field "${label}" not found`);
    }
    return match;
  }

  function inputOf(root: DebugElement, label: string): HTMLInputElement {
    return fieldOf(root, label).query(By.css('input')).nativeElement as HTMLInputElement;
  }

  function type(el: HTMLInputElement, value: string): void {
    el.value = value;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function tableInputs(root: DebugElement, row: number): HTMLInputElement[] {
    return root.queryAll(By.css('tbody tr'))[row].queryAll(By.css('input')).map(de => de.nativeElement as HTMLInputElement);
  }

  function button(label: string): HTMLButtonElement {
    const match = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(b => clean(b.textContent) === label);
    if (!match) {
      throw new Error(`Button "${label}" not found`);
    }
    return match as HTMLButtonElement;
  }

  beforeEach(() => {
    alert = jasmine.createSpyObj<AlertService>('AlertService', ['confirm']);
    alert.confirm.and.resolveTo(true);
    dhlService = jasmine.createSpyObj<DhlShipmentService>('DhlShipmentService', ['rates']);
    dhlService.rates.and.returnValue(of({ rates: [], rateError: null, productCode: 'U' }));

    TestBed.configureTestingModule({
      imports: [DhlShipmentModalComponent],
      providers: [
        provideNoopAnimations(),
        { provide: AlertService, useValue: alert },
        { provide: DhlShipmentService, useValue: dhlService }
      ]
    });

    fixture = TestBed.createComponent(DhlShipmentModalComponent);
    booked = [];
    closed = 0;
    fixture.componentInstance.book.subscribe(value => booked.push(value));
    fixture.componentInstance.closeModal.subscribe(() => closed++);
  });

  describe('header and notices', () => {
    it('renders nothing while there is no prefill', () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.dhl')).toBeNull();
    });

    it('shows the title and the order number', () => {
      open(makePrefill(), { orderNumber: '4000071' });

      expect(text('.dhl__title')).toBe('Create DHL Express shipment');
      expect(text('.dhl__order')).toBe('Order 4000071');
      expect(fixture.nativeElement.querySelector('.dhl__header ui-badge')).toBeNull();
    });

    it('warns when the DHL test system is used and marks a customs shipment', () => {
      open(makePrefill({ isTestEnvironment: true, isCustomsDeclarable: true }));

      const badges = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.dhl__header ui-badge')).map(b => clean(b.textContent));
      expect(badges).toEqual(['DHL test system, nothing real is booked', 'Customs shipment (outside EU)']);
    });

    it('lists what is still missing before booking', () => {
      open(makePrefill({ issues: ['Receiver phone is missing', 'HS code is missing for Filter'] }));

      expect(text('.dhl__notice--warning strong')).toBe('Please complete before booking:');
      const issues = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.dhl__notice--warning li')).map(li => clean(li.textContent));
      expect(issues).toEqual(['Receiver phone is missing', 'HS code is missing for Filter']);
      expect(fixture.nativeElement.querySelector('.dhl__notice--error')).toBeNull();
    });

    it('shows the errors of the last booking attempt instead of the open points', () => {
      open(makePrefill({ issues: ['Receiver phone is missing'] }), { errors: ['DHL refused the request', 'Postal code is invalid'] });

      const errors = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.dhl__notice--error li')).map(li => clean(li.textContent));
      expect(errors).toEqual(['DHL refused the request', 'Postal code is invalid']);
      expect(fixture.nativeElement.querySelector('.dhl__notice--warning')).toBeNull();
    });
  });

  describe('shipper and receiver', () => {
    it('shows both addresses from the prefill', () => {
      open();

      expect(inputOf(section('Shipper (warehouse)'), 'Company').value).toBe('Starlinger');
      expect(inputOf(section('Shipper (warehouse)'), 'Postal code').value).toBe('2564');
      expect(inputOf(section('Receiver (customer)'), 'Company').value).toBe('Acme');
      expect(inputOf(section('Receiver (customer)'), 'Country (ISO-2)').value).toBe('HR');
    });

    it('takes over an edited field of the right party', () => {
      open();

      type(inputOf(section('Receiver (customer)'), 'Phone'), '+385 1 555');

      expect(form().receiver.phone).toBe('+385 1 555');
      expect(form().shipper.phone).toBe('+43 2674 800');
    });

    it('leaves the prefill it received unchanged', () => {
      const prefill = makePrefill();
      open(prefill);

      type(inputOf(section('Shipper (warehouse)'), 'Street'), 'Gate 2');

      expect(form().shipper.addressLine1).toBe('Gate 2');
      expect(prefill.shipper.addressLine1).toBe('Furtherstrasse 47a');
    });

    it('marks a required field that is empty, but not an optional one', () => {
      open(makePrefill({ receiver: party({ phone: '', vatNumber: '', addressLine2: '' }) }));
      const receiver = section('Receiver (customer)');

      expect(inputOf(receiver, 'Phone').classList).toContain('dhl__input--missing');
      expect(inputOf(receiver, 'VAT number').classList).not.toContain('dhl__input--missing');
      expect(inputOf(receiver, 'Address line 2').classList).not.toContain('dhl__input--missing');
      expect(inputOf(receiver, 'Company').classList).not.toContain('dhl__input--missing');
    });

    it('limits the country to two characters', () => {
      open();
      const shipper = section('Shipper (warehouse)');

      expect(inputOf(shipper, 'Country (ISO-2)').getAttribute('maxlength')).toBe('2');
      expect(inputOf(shipper, 'Company').getAttribute('maxlength')).toBe('100');
    });
  });

  describe('shipment', () => {
    function productSelect(): DebugElement {
      return fieldOf(section('Shipment'), 'DHL product').query(By.css('ui-select'));
    }

    it('offers the products DHL quoted for the route, with their prices', () => {
      open(makePrefill({
        rates: [
          rate(),
          rate({ productCode: 'T', productName: 'Express 12:00', price: 61, requiresAgreement: true }),
          rate({ productCode: 'K', productName: 'Express 9:00', price: null })
        ]
      }));

      expect(productSelect().componentInstance.options()).toEqual([
        { value: 'U', label: 'Express Worldwide, 45.20 EUR' },
        { value: 'T', label: 'Express 12:00, 61.00 EUR (agreement)' }
      ]);
    });

    it('keeps the selected product in the list even when DHL sent no price for it', () => {
      open(makePrefill({
        productCode: 'K',
        rates: [rate(), rate({ productCode: 'K', productName: 'Express 9:00', price: null, currency: null })]
      }));

      expect(productSelect().componentInstance.options()).toEqual([
        { value: 'U', label: 'Express Worldwide, 45.20 EUR' },
        { value: 'K', label: 'Express 9:00 (no price)' }
      ]);
    });

    it('falls back to the known products when DHL sent no quotes', () => {
      open(makePrefill({ rates: [], rateError: 'Rating is not available' }));

      const options = productSelect().componentInstance.options() as Array<{ value: string; label: string }>;
      expect(options.map(o => o.value)).toEqual(['U', 'T', 'K', 'W', '7', 'N', '1', 'I']);
      expect(clean(fieldOf(section('Shipment'), 'DHL product').query(By.css('.dhl__hint--warn')).nativeElement.textContent))
        .toBe('Prices unavailable: Rating is not available');
    });

    it('summarises price, delivery and pickup cut-off of the selected product', () => {
      open(makePrefill({
        rates: [rate({ estimatedDeliveryAt: '2026-12-11T12:00:00', pickupCutoffAt: '2026-12-10T15:30:00' })]
      }));

      expect(clean(fieldOf(section('Shipment'), 'DHL product').query(By.css('.dhl__hint')).nativeElement.textContent))
        .toBe('45.20 EUR, delivery 11 Dec 2026, pickup cut-off 15:30');
    });

    it('shows only the price when DHL sent no dates, and dates as sent when they cannot be parsed', () => {
      open(makePrefill({ rates: [rate()] }));
      expect(fixture.componentInstance.rateSummary(rate())).toBe('45.20 EUR');
      expect(fixture.componentInstance.rateSummary(rate({ price: null, currency: null, estimatedDeliveryAt: 'soon', pickupCutoffAt: 'noon' })))
        .toBe('-, delivery soon, pickup cut-off noon');
    });

    it('takes over the selected product', () => {
      open(makePrefill({ rates: [rate(), rate({ productCode: 'T', productName: 'Express 12:00', price: 61 })] }));

      productSelect().triggerEventHandler('selectChange', 'T');
      fixture.detectChanges();

      expect(form().productCode).toBe('T');
      expect(fixture.componentInstance.selectedRate()?.productName).toBe('Express 12:00');
    });

    it('takes over date, time, description and reference', () => {
      open();
      const shipment = section('Shipment');

      type(inputOf(shipment, 'Shipping date'), '2026-12-11');
      type(inputOf(shipment, 'Shipping time'), '09:30');
      type(inputOf(shipment, 'Content description'), 'Knives');
      type(inputOf(shipment, 'Reference number'), 'EA4109536');

      expect(form().plannedShippingDate).toBe('2026-12-11');
      expect(form().plannedShippingTime).toBe('09:30');
      expect(form().description).toBe('Knives');
      expect(form().reference).toBe('EA4109536');
    });

    it('switches the label format', () => {
      open();
      const radios = section('Shipment').queryAll(By.css('input[type="radio"]')).map(de => de.nativeElement as HTMLInputElement);

      expect(radios.map(r => r.checked)).toEqual([true, false]);
      radios[1].dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(form().labelFormat).toBe('thermal');
    });
  });

  describe('packages', () => {
    it('shows the packages and their total weight', () => {
      open(makePrefill({ packages: [{ weight: 2, length: 30, width: 20, height: 10 }, { weight: 2.5, length: 40, width: 30, height: 20 }] }));
      const packages = section('Packages');

      expect(packages.queryAll(By.css('tbody tr')).length).toBe(2);
      expect(tableInputs(packages, 1).map(i => i.value)).toEqual(['2.5', '40', '30', '20']);
      expect(clean(packages.query(By.css('.dhl__section-head > .dhl__muted')).nativeElement.textContent)).toBe('Total 4.5 kg');
    });

    it('takes over an edited weight', () => {
      open();

      type(tableInputs(section('Packages'), 0)[0], '3.25');

      expect(form().packages[0].weight).toBe(3.25);
    });

    it('clears a dimension that is not a positive number and marks it as missing', () => {
      open();

      type(tableInputs(section('Packages'), 0)[1], '-5');
      type(tableInputs(section('Packages'), 0)[2], 'abc');

      expect(form().packages[0].length).toBeNull();
      expect(form().packages[0].width).toBeNull();
      expect(tableInputs(section('Packages'), 0)[1].classList).toContain('dhl__input--missing');
    });

    it('adds an empty package', () => {
      open();

      button('Add package').click();
      fixture.detectChanges();

      expect(form().packages).toEqual([
        { weight: 2, length: 30, width: 20, height: 10 },
        { weight: null, length: null, width: null, height: null }
      ]);
    });

    it('duplicates a package without its tracking number', () => {
      open(makePrefill({ packages: [{ weight: 2, length: 30, width: 20, height: 10, trackingNumber: 'JD01' }] }));

      (section('Packages').query(By.css('button[title="Duplicate"]')).nativeElement as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(form().packages[1]).toEqual({ weight: 2, length: 30, width: 20, height: 10, trackingNumber: null });
    });

    it('removes a package but never the last one', () => {
      open(makePrefill({ packages: [{ weight: 2, length: 30, width: 20, height: 10 }, { weight: 5, length: 40, width: 30, height: 20 }] }));
      const removeButtons = (): HTMLButtonElement[] =>
        section('Packages').queryAll(By.css('button[title="Remove"]')).map(de => de.nativeElement as HTMLButtonElement);

      removeButtons()[0].click();
      fixture.detectChanges();

      expect(form().packages).toEqual([{ weight: 5, length: 40, width: 30, height: 20 }]);
      expect(removeButtons()[0].disabled).toBeTrue();

      fixture.componentInstance.removePackage(0);
      expect(form().packages.length).toBe(1);
    });
  });

  describe('proposed package weight', () => {
    function hints(): Array<{ text: string; warn: boolean }> {
      return section('Packages').queryAll(By.css('.dhl__weight-hint')).map(de => ({
        text: clean(de.nativeElement.textContent),
        warn: (de.nativeElement as HTMLElement).classList.contains('dhl__hint--warn')
      }));
    }

    it('explains the proposal: net parts times the packaging factor', () => {
      open(makePrefill({ weight: { net: 4.5, grossFactor: 1.2, proposed: 5.4, linesWithoutWeight: 0 } }));

      expect(hints()).toEqual([{
        text: 'Parts: 4.5 kg net. Proposed 5.4 kg including packaging (× 1.2). Weigh the parcel and correct the weight.',
        warn: false
      }]);
    });

    it('says that no packaging is included when the delivery type has no gross factor', () => {
      open(makePrefill({ weight: { net: 5.31, grossFactor: 1, proposed: 5.4, linesWithoutWeight: 0 } }));

      expect(hints()).toEqual([{
        text: 'Parts: 5.31 kg net. Proposed 5.4 kg without packaging: the delivery type has no gross factor. Weigh the parcel and correct the weight.',
        warn: true
      }]);
    });

    it('warns that the proposal is incomplete when items have no weight', () => {
      open(makePrefill({ weight: { net: 1.5, grossFactor: 1.2, proposed: 1.8, linesWithoutWeight: 2 } }));

      expect(hints()).toEqual([
        { text: 'Parts: 1.5 kg net. Proposed 1.8 kg including packaging (× 1.2). Weigh the parcel and correct the weight.', warn: false },
        { text: '2 item(s) have no weight in the catalogue: the proposal is incomplete.', warn: true }
      ]);
    });

    it('asks for the weight when no product has one', () => {
      open(makePrefill({ weight: { net: 0, grossFactor: 1.2, proposed: null, linesWithoutWeight: 1 } }));

      expect(hints()).toEqual([{ text: 'No product weights: enter the weight.', warn: true }]);
    });

    it('shows nothing without proposal details', () => {
      open();

      expect(hints()).toEqual([]);
    });
  });

  describe('prices for changed packages', () => {
    const offered: DhlRatesResponse = {
      rates: [rate({ price: 58.4 }), rate({ productCode: 'W', productName: 'Economy Select', price: 21.5 })],
      rateError: null,
      productCode: 'U'
    };

    function productField(): DebugElement {
      return fieldOf(section('Shipment'), 'DHL product');
    }

    function productLabels(): string[] {
      return (productField().query(By.css('ui-select')).componentInstance.options() as Array<{ label: string }>).map(o => o.label);
    }

    function hint(): string {
      return clean(productField().query(By.css('.dhl__hint')).nativeElement.textContent);
    }

    function weightInput(row = 0): HTMLInputElement {
      return tableInputs(section('Packages'), row)[0];
    }

    function openWithRates(): void {
      open(makePrefill({ rates: [rate()] }), { orderId: 42 });
    }

    it('asks DHL again once the packages stay unchanged for a moment', fakeAsync(() => {
      openWithRates();
      dhlService.rates.and.returnValue(of(offered));

      type(weightInput(), '3');
      tick(RATE_REQUOTE_DELAY_MS - 100);
      type(weightInput(), '3.5');
      tick(RATE_REQUOTE_DELAY_MS - 1);
      expect(dhlService.rates).not.toHaveBeenCalled();

      tick(1);
      fixture.detectChanges();

      expect(dhlService.rates).toHaveBeenCalledTimes(1);
      const [orderId, sent] = dhlService.rates.calls.mostRecent().args;
      expect(orderId).toBe(42);
      expect(sent.packages[0].weight).toBe(3.5);
      expect(form().rates.map(r => r.price)).toEqual([58.4, 21.5]);
      expect(productLabels()).toEqual(['Express Worldwide, 58.40 EUR', 'Economy Select, 21.50 EUR']);
      expect(hint()).toBe('58.40 EUR');
    }));

    it('hides the prices while they are outdated and says they are being updated', fakeAsync(() => {
      openWithRates();
      const answer = new Subject<DhlRatesResponse>();
      dhlService.rates.and.returnValue(answer);

      type(tableInputs(section('Packages'), 0)[1], '45');

      expect(fixture.componentInstance.ratesOutdated()).toBeTrue();
      expect(productLabels()).toEqual(['Express Worldwide']);
      expect(hint()).toBe('Updating prices…');

      tick(RATE_REQUOTE_DELAY_MS);
      fixture.detectChanges();
      expect(hint()).toBe('Updating prices…');

      answer.next(offered);
      fixture.detectChanges();
      expect(fixture.componentInstance.ratesOutdated()).toBeFalse();
      expect(hint()).toBe('58.40 EUR');
    }));

    it('only asks when every package has a weight, and keeps the prices hidden until then', fakeAsync(() => {
      openWithRates();

      button('Add package').click();
      fixture.detectChanges();
      tick(RATE_REQUOTE_DELAY_MS);
      fixture.detectChanges();

      expect(dhlService.rates).not.toHaveBeenCalled();
      expect(productLabels()).toEqual(['Express Worldwide']);
      expect(hint()).toBe('Prices are for other packages: enter a weight for every package to update them.');

      type(weightInput(1), '1.2');
      tick(RATE_REQUOTE_DELAY_MS);
      expect(dhlService.rates).toHaveBeenCalledTimes(1);
      expect(dhlService.rates.calls.mostRecent().args[1].packages.map(p => p.weight)).toEqual([2, 1.2]);

      (section('Packages').query(By.css('button[title="Remove"]')).nativeElement as HTMLButtonElement).click();
      tick(RATE_REQUOTE_DELAY_MS);
      expect(dhlService.rates).toHaveBeenCalledTimes(2);
      expect(dhlService.rates.calls.mostRecent().args[1].packages.map(p => p.weight)).toEqual([1.2]);
    }));

    it('uses only the answer for the latest values', fakeAsync(() => {
      openWithRates();
      const first = new Subject<DhlRatesResponse>();
      const second = new Subject<DhlRatesResponse>();
      dhlService.rates.and.returnValues(first, second);

      type(weightInput(), '3');
      tick(RATE_REQUOTE_DELAY_MS);
      type(weightInput(), '7');
      first.next({ rates: [rate({ price: 11 })], rateError: null, productCode: 'U' });
      fixture.detectChanges();

      expect(first.observed).toBeFalse();
      expect(fixture.componentInstance.ratesOutdated()).toBeTrue();
      expect(form().rates[0].price).toBe(45.2);

      tick(RATE_REQUOTE_DELAY_MS);
      second.next({ rates: [rate({ price: 77 })], rateError: null, productCode: 'U' });
      fixture.detectChanges();

      expect(form().rates[0].price).toBe(77);
      expect(fixture.componentInstance.ratesOutdated()).toBeFalse();
    }));

    it('keeps the selected product while DHL offers it, otherwise takes the one the backend picks', fakeAsync(() => {
      open(makePrefill({ productCode: 'W', rates: [rate(), rate({ productCode: 'W', productName: 'Economy Select', price: 20 })] }), { orderId: 42 });
      dhlService.rates.and.returnValue(of(offered));

      type(weightInput(), '3');
      tick(RATE_REQUOTE_DELAY_MS);
      expect(form().productCode).toBe('W');

      dhlService.rates.and.returnValue(of({ rates: [rate({ price: 58.4 })], rateError: null, productCode: 'U' }));
      type(weightInput(), '4');
      tick(RATE_REQUOTE_DELAY_MS);
      expect(form().productCode).toBe('U');
    }));

    it('shows why the prices could not be updated', fakeAsync(() => {
      openWithRates();
      dhlService.rates.and.returnValue(throwError(() => new HttpErrorResponse({
        status: 422,
        error: { message: 'The shipment data is incomplete or invalid.', errors: ['Shipping date is required.'] }
      })));

      type(weightInput(), '3');
      tick(RATE_REQUOTE_DELAY_MS);
      fixture.detectChanges();

      expect(form().rates).toEqual([]);
      expect(form().productCode).toBe('U');
      expect(clean(productField().query(By.css('.dhl__hint--warn')).nativeElement.textContent))
        .toBe('Prices unavailable: The shipment data is incomplete or invalid. Shipping date is required.');

      // The next change asks again
      dhlService.rates.and.returnValue(of(offered));
      type(weightInput(), '4');
      tick(RATE_REQUOTE_DELAY_MS);
      fixture.detectChanges();
      expect(hint()).toBe('58.40 EUR');
    }));

    it('asks nothing without an order, and drops a pending quote when a new prefill arrives', fakeAsync(() => {
      open(makePrefill({ rates: [rate()] }));
      type(weightInput(), '3');
      tick(RATE_REQUOTE_DELAY_MS);
      expect(dhlService.rates).not.toHaveBeenCalled();

      fixture.componentRef.setInput('orderId', 42);
      type(weightInput(), '4');
      fixture.componentRef.setInput('prefill', makePrefill({ rates: [rate()] }));
      fixture.detectChanges();
      tick(RATE_REQUOTE_DELAY_MS);

      expect(dhlService.rates).not.toHaveBeenCalled();
      expect(fixture.componentInstance.ratesOutdated()).toBeFalse();
      expect(hint()).toBe('45.20 EUR');
    }));
  });

  describe('customs declaration', () => {
    it('is hidden for a shipment inside the EU', () => {
      open();

      expect(fixture.debugElement.queryAll(By.css('.dhl__section-title')).map(de => clean(de.nativeElement.textContent)))
        .not.toContain('Customs declaration');
    });

    it('shows the lines and the declared value', () => {
      open(makePrefill({ isCustomsDeclarable: true }));
      const customs = section('Customs declaration');

      expect(clean(customs.query(By.css('.dhl__section-head > .dhl__muted')).nativeElement.textContent)).toBe('Declared value 250.00 EUR');
      expect(tableInputs(customs, 0).map(i => i.value)).toEqual(['Blade', '2', '100', '84779080', 'AT', '1.5']);
      expect(tableInputs(customs, 0)[0].getAttribute('title')).toBe('P-100: Blade');
      expect(tableInputs(customs, 1)[0].getAttribute('title')).toBe('Filter');
    });

    it('marks missing customs data of a line', () => {
      open(makePrefill({ isCustomsDeclarable: true }));
      const [, , , hsCode, origin, netWeight] = tableInputs(section('Customs declaration'), 1);

      expect(hsCode.classList).toContain('dhl__input--missing');
      expect(origin.classList).toContain('dhl__input--missing');
      expect(netWeight.classList).toContain('dhl__input--missing');
    });

    it('takes over the selected incoterm', () => {
      open(makePrefill({ isCustomsDeclarable: true }));
      const select = fieldOf(section('Customs declaration'), 'Incoterm').query(By.css('ui-select'));

      expect((select.componentInstance.options() as Array<{ value: string }>).map(o => o.value))
        .toEqual(['DAP', 'DDP', 'EXW', 'FCA', 'CPT', 'CIP', 'DPU']);
      select.triggerEventHandler('selectChange', 'DDP');
      fixture.detectChanges();

      expect(form().incoterm).toBe('DDP');
    });

    it('takes over edited line data and recalculates the declared value', () => {
      open(makePrefill({ isCustomsDeclarable: true }));
      const inputs = (): HTMLInputElement[] => tableInputs(section('Customs declaration'), 1);

      type(inputs()[0], 'Oil filter');
      type(inputs()[1], '2.6');
      type(inputs()[2], '49.5');
      type(inputs()[3], '84212300');
      type(inputs()[4], 'de');
      type(inputs()[5], '0.4');

      expect(form().lineItems[1]).toEqual({
        orderItemId: 2, partNo: null, description: 'Oil filter', quantity: 3, unitPrice: 49.5,
        hsCode: '84212300', countryOfOrigin: 'DE', netWeight: 0.4
      });
      expect(fixture.componentInstance.declaredValue()).toBe(348.5);
    });

    it('reads an unusable quantity or price as zero and an unusable net weight as missing', () => {
      open(makePrefill({ isCustomsDeclarable: true }));
      const inputs = (): HTMLInputElement[] => tableInputs(section('Customs declaration'), 0);

      type(inputs()[1], '-4');
      type(inputs()[2], 'abc');
      type(inputs()[5], '');

      expect(form().lineItems[0].quantity).toBe(0);
      expect(form().lineItems[0].unitPrice).toBe(0);
      expect(form().lineItems[0].netWeight).toBeNull();
    });
  });

  describe('courier pickup', () => {
    it('explains that no pickup is requested while the switch is off', () => {
      open();
      const pickup = section('Courier pickup');

      expect(clean(pickup.query(By.css('.dhl__hint')).nativeElement.textContent))
        .toBe('No pickup is requested. The parcel goes with the regular daily collection or is dropped off.');
      expect(pickup.queryAll(By.css('input[type="time"]')).length).toBe(0);
    });

    it('shows the pickup window once a pickup is requested and takes over its fields', () => {
      open();

      section('Courier pickup').query(By.css('ui-toggle')).triggerEventHandler('toggleChange', true);
      fixture.detectChanges();
      const pickup = section('Courier pickup');
      type(inputOf(pickup, 'Ready from'), '12:00');
      type(inputOf(pickup, 'Closes at'), '17:00');
      type(inputOf(pickup, 'Pickup location'), 'Gate 2');

      expect(form().pickup).toEqual({ requested: true, readyTime: '12:00', closeTime: '17:00', location: 'Gate 2' });
    });
  });

  describe('booking and closing', () => {
    it('asks for confirmation and emits the edited data', fakeAsync(() => {
      open();
      type(inputOf(section('Shipment'), 'Reference number'), 'EA4109536');

      button('Request DHL').click();
      tick();

      expect(alert.confirm).toHaveBeenCalledOnceWith(
        'Request a DHL Express shipment for this order? A waybill and label will be created.',
        'Request DHL'
      );
      expect(booked.length).toBe(1);
      expect(booked[0].reference).toBe('EA4109536');
    }));

    it('books nothing when the confirmation is declined', fakeAsync(() => {
      alert.confirm.and.resolveTo(false);
      open();

      button('Request DHL').click();
      tick();

      expect(booked).toEqual([]);
    }));

    it('locks the buttons while the booking is running', fakeAsync(() => {
      open(makePrefill(), { saving: true });

      expect(button('Requesting...').disabled).toBeTrue();
      expect(button('Cancel').disabled).toBeTrue();

      fixture.componentInstance.onSubmit();
      fixture.componentInstance.onClose();
      tick();

      expect(alert.confirm).not.toHaveBeenCalled();
      expect(booked).toEqual([]);
      expect(closed).toBe(0);
    }));

    it('closes on Cancel and on the close button', () => {
      open();

      button('Cancel').click();
      (fixture.nativeElement.querySelector('.dhl__close') as HTMLButtonElement).click();

      expect(closed).toBe(2);
    });

    it('starts from the new data when another prefill arrives', () => {
      open();
      type(inputOf(section('Shipment'), 'Reference number'), 'edited');

      fixture.componentRef.setInput('prefill', makePrefill({ reference: 'EA-NEW' }));
      fixture.detectChanges();

      expect(form().reference).toBe('EA-NEW');
      expect(inputOf(section('Shipment'), 'Reference number').value).toBe('EA-NEW');
    });
  });
});
