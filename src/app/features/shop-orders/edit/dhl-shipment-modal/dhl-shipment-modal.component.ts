import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, of, switchMap, timer } from 'rxjs';
import { ModalComponent } from '@app/ui-kit/organisms/modal/modal.component';
import { IconComponent } from '@app/ui-kit/atoms/icon/icon.component';
import { BadgeComponent } from '@app/ui-kit/atoms/badge/badge.component';
import { ToggleComponent } from '@app/ui-kit/atoms/toggle/toggle.component';
import { AlertService } from '@services/alert.service';
import { DhlShipmentService } from '@core/services/http/dhl-shipment.service';
import { SelectComponent, SelectOption } from '@app/ui-kit/atoms/select/select.component';
import {
  DHL_INCOTERMS,
  DHL_LABEL_FORMATS,
  DHL_PRODUCTS,
  DhlApiError,
  DhlLabelFormat,
  DhlLineItem,
  DhlParty,
  DhlPrefill,
  DhlRateQuote,
  DhlRatesResponse
} from '@core/models/dhl-shipment.model';

type PartyKey = 'shipper' | 'receiver';
type PartyField = keyof DhlParty;
type PackageField = 'weight' | 'length' | 'width' | 'height';
type LineField = 'description' | 'quantity' | 'unitPrice' | 'hsCode' | 'countryOfOrigin' | 'netWeight';

/** Quiet time after the last package change before DHL is asked for new prices. */
export const RATE_REQUOTE_DELAY_MS = 600;

/**
 * Booking form for a DHL Express shipment. Receives the backend prefill, lets the
 * admin correct it (addresses, packages, customs data, pickup) and emits the
 * edited structure to book.
 */
@Component({
  selector: 'app-dhl-shipment-modal',
  standalone: true,
  imports: [CommonModule, ModalComponent, IconComponent, BadgeComponent, ToggleComponent, SelectComponent],
  templateUrl: './dhl-shipment-modal.component.html',
  styleUrls: ['./dhl-shipment-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DhlShipmentModalComponent implements OnChanges {
  @Input() isOpen = false;
  @Input() prefill: DhlPrefill | null = null;
  @Input() orderNumber = '';
  /** Order the rate quotes are asked for; without it the prices are not updated. */
  @Input() orderId: number | string | null = null;
  @Input() saving = false;
  /** Errors returned by the last booking attempt (backend validation or DHL). */
  @Input() errors: string[] = [];

  @Output() closeModal = new EventEmitter<void>();
  @Output() book = new EventEmitter<DhlPrefill>();

  private alertService = inject(AlertService);
  private dhlService = inject(DhlShipmentService);

  form = signal<DhlPrefill | null>(null);
  /** The packages changed since DHL's last quote: its prices are not shown. */
  ratesOutdated = signal(false);
  /** A new quote for the current packages is waiting or on its way. */
  ratesUpdating = signal(false);
  /** Form to quote, or null to drop a pending quote. */
  private quoteRequests = new Subject<DhlPrefill | null>();

  readonly parties: PartyKey[] = ['shipper', 'receiver'];
  readonly labelFormats = DHL_LABEL_FORMATS;
  readonly incotermOptions: SelectOption[] = DHL_INCOTERMS.map(i => ({ value: i, label: i }));

  readonly partyFields: Array<{ key: PartyField; label: string; required: boolean; width?: 'half' }> = [
    { key: 'companyName', label: 'Company', required: true },
    { key: 'fullName', label: 'Contact person', required: true },
    { key: 'addressLine1', label: 'Street', required: true },
    { key: 'addressLine2', label: 'Address line 2', required: false },
    { key: 'postalCode', label: 'Postal code', required: true, width: 'half' },
    { key: 'cityName', label: 'City', required: true, width: 'half' },
    { key: 'countryCode', label: 'Country (ISO-2)', required: true, width: 'half' },
    { key: 'vatNumber', label: 'VAT number', required: false, width: 'half' },
    { key: 'email', label: 'Email', required: true, width: 'half' },
    { key: 'phone', label: 'Phone', required: true, width: 'half' },
  ];

  /** Products to choose from: DHL's quotes for this route when available, otherwise the known list. */
  productOptions = computed<SelectOption[]>(() => {
    const f = this.form();
    if (!f) return [];
    const rates = f.rates.filter(r => r.price !== null || r.productCode === f.productCode);
    if (rates.length > 0) {
      const outdated = this.ratesOutdated();
      return rates.map(r => ({
        value: r.productCode,
        label: outdated
          ? `${r.productName}${r.requiresAgreement ? ' (agreement)' : ''}`
          : r.price !== null
          ? `${r.productName}, ${this.money(r.price, r.currency)}${r.requiresAgreement ? ' (agreement)' : ''}`
          : `${r.productName} (no price)`
      }));
    }
    return DHL_PRODUCTS.map(p => ({ value: p.value, label: p.label }));
  });

  selectedRate = computed(() => {
    const f = this.form();
    return f?.rates.find(r => r.productCode === f.productCode) ?? null;
  });

  totalWeight = computed(() =>
    (this.form()?.packages ?? []).reduce((sum, p) => sum + (p.weight ?? 0), 0)
  );

  /** Where the proposed package weight comes from (prefill), and whether it is complete. */
  weightHints = computed<Array<{ text: string; warn: boolean }>>(() => {
    const w = this.form()?.weight;
    if (!w) return [];
    if (w.proposed === null) return [{ text: 'No product weights: enter the weight.', warn: true }];
    // A delivery type without a gross factor adds nothing for packaging: say so instead of "× 1".
    const hints = [w.grossFactor > 1 ? {
      text: `Parts: ${this.kg(w.net)} kg net. Proposed ${this.kg(w.proposed)} kg including packaging (× ${w.grossFactor}). Weigh the parcel and correct the weight.`,
      warn: false
    } : {
      text: `Parts: ${this.kg(w.net)} kg net. Proposed ${this.kg(w.proposed)} kg without packaging: the delivery type has no gross factor. Weigh the parcel and correct the weight.`,
      warn: true
    }];
    if (w.linesWithoutWeight > 0) {
      hints.push({ text: `${w.linesWithoutWeight} item(s) have no weight in the catalogue: the proposal is incomplete.`, warn: true });
    }
    return hints;
  });

  declaredValue = computed(() =>
    (this.form()?.lineItems ?? []).reduce((sum, l) => sum + (l.unitPrice || 0) * (l.quantity || 0), 0)
  );

  constructor() {
    // A newer change cancels both the waiting time and a quote still on its way: the latest values win.
    this.quoteRequests.pipe(
      switchMap(f => f === null ? EMPTY : timer(RATE_REQUOTE_DELAY_MS).pipe(
        switchMap(() => this.dhlService.rates(this.orderId!, f)),
        catchError((err: HttpErrorResponse) => of<DhlRatesResponse>({ rates: [], rateError: this.quoteError(err), productCode: '' }))
      )),
      takeUntilDestroyed()
    ).subscribe(res => this.applyQuote(res));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['prefill'] && this.prefill) {
      // Work on a copy, so the prefill of the parent stays unchanged for another attempt.
      this.form.set(JSON.parse(JSON.stringify(this.prefill)));
      this.quoteRequests.next(null);
      this.ratesOutdated.set(false);
      this.ratesUpdating.set(false);
    }
  }

  updateParty(which: PartyKey, field: PartyField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(f => f && ({ ...f, [which]: { ...f[which], [field]: value } }));
  }

  updateField(field: 'plannedShippingDate' | 'plannedShippingTime' | 'reference' | 'description', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(f => f && ({ ...f, [field]: value }));
  }

  setProduct(value: string | number): void {
    this.form.update(f => f && ({ ...f, productCode: String(value) }));
  }

  setIncoterm(value: string | number): void {
    this.form.update(f => f && ({ ...f, incoterm: String(value) }));
  }

  setLabelFormat(format: DhlLabelFormat): void {
    this.form.update(f => f && ({ ...f, labelFormat: format }));
  }

  updatePackage(index: number, field: PackageField, event: Event): void {
    const value = this.num((event.target as HTMLInputElement).value);
    this.form.update(f => f && ({
      ...f,
      packages: f.packages.map((p, i) => i === index ? { ...p, [field]: value } : p)
    }));
    this.requote();
  }

  addPackage(): void {
    this.form.update(f => f && ({
      ...f,
      packages: [...f.packages, { weight: null, length: null, width: null, height: null }]
    }));
    this.requote();
  }

  copyPackage(index: number): void {
    this.form.update(f => f && ({
      ...f,
      packages: [...f.packages, { ...f.packages[index], trackingNumber: null }]
    }));
    this.requote();
  }

  removePackage(index: number): void {
    if ((this.form()?.packages.length ?? 0) < 2) return;
    this.form.update(f => f && ({ ...f, packages: f.packages.filter((_, i) => i !== index) }));
    this.requote();
  }

  updateLine(index: number, field: LineField, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const value: string | number | null = field === 'quantity' ? Math.max(0, Math.round(this.num(raw) ?? 0))
      : field === 'unitPrice' ? (this.num(raw) ?? 0)
      : field === 'netWeight' ? this.num(raw)
      : field === 'countryOfOrigin' ? raw.toUpperCase()
      : raw;
    this.form.update(f => f && ({
      ...f,
      lineItems: f.lineItems.map((l, i) => i === index ? { ...l, [field]: value } : l)
    }));
  }

  togglePickup(requested: boolean): void {
    this.form.update(f => f && ({ ...f, pickup: { ...f.pickup, requested } }));
  }

  updatePickup(field: 'readyTime' | 'closeTime' | 'location', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(f => f && ({ ...f, pickup: { ...f.pickup, [field]: value } }));
  }

  /**
   * The packages changed: the shown prices are outdated until DHL has quoted the new
   * values. Only asked when every package has a weight.
   */
  private requote(): void {
    const f = this.form();
    if (!f) return;
    const complete = !!this.orderId && f.packages.length > 0 && f.packages.every(p => (p.weight ?? 0) > 0);
    this.ratesOutdated.set(true);
    this.ratesUpdating.set(complete);
    this.quoteRequests.next(complete ? f : null);
  }

  /** The selected product stays if DHL still offers it; otherwise the backend's choice, as in the prefill. */
  private applyQuote(res: DhlRatesResponse): void {
    this.form.update(f => f && ({
      ...f,
      rates: res.rates,
      rateError: res.rateError,
      productCode: res.rates.length === 0 || res.rates.some(r => r.productCode === f.productCode) || !res.productCode
        ? f.productCode
        : res.productCode
    }));
    this.ratesOutdated.set(false);
    this.ratesUpdating.set(false);
  }

  private quoteError(err: HttpErrorResponse): string {
    const body = (err?.error ?? {}) as DhlApiError;
    const lines = [body.message, ...(body.errors ?? [])].filter((l): l is string => !!l);
    return lines.length ? lines.join(' ') : 'Could not update the prices.';
  }

  onClose(): void {
    if (!this.saving) this.closeModal.emit();
  }

  async onSubmit(): Promise<void> {
    const f = this.form();
    if (!f || this.saving) return;
    // Same "Please confirm!" step the warehouse team knows from the old parcel form.
    const ok = await this.alertService.confirm(
      'Request a DHL Express shipment for this order? A waybill and label will be created.',
      'Request DHL'
    );
    if (ok) this.book.emit(f);
  }

  private money(value: number | null | undefined, currency: string | null | undefined): string {
    if (value === null || value === undefined) return '-';
    return `${value.toFixed(2)} ${currency ?? ''}`.trim();
  }

  /** Price, estimated delivery and pickup cut-off of a quote, shown below the product select. */
  rateSummary(rate: DhlRateQuote): string {
    return [
      this.money(rate.price, rate.currency),
      rate.estimatedDeliveryAt ? `delivery ${this.shortDate(rate.estimatedDeliveryAt)}` : '',
      rate.pickupCutoffAt ? `pickup cut-off ${this.shortTime(rate.pickupCutoffAt)}` : ''
    ].filter(Boolean).join(', ');
  }

  private shortDate(value: string): string {
    const d = new Date(value);
    return isNaN(d.getTime()) ? value : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private shortTime(value: string): string {
    const d = new Date(value);
    return isNaN(d.getTime()) ? value : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }

  /** Tooltip of a customs line: part number and description. */
  lineLabel(l: DhlLineItem): string {
    return l.partNo ? `${l.partNo}: ${l.description}` : l.description;
  }

  private kg(value: number): string {
    return String(Number(value.toFixed(3)));
  }

  private num(raw: string): number | null {
    const v = parseFloat(String(raw).replace(',', '.'));
    return isNaN(v) || v < 0 ? null : v;
  }
}
