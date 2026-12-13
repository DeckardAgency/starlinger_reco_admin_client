/**
 * DHL Express booking (backend: DhlShipmentService / OrderDhlShipmentController).
 * The prefill structure is also the booking input: the admin edits it in the modal
 * and sends it back as it is.
 */

export interface DhlParty {
  companyName: string;
  fullName: string;
  addressLine1: string;
  addressLine2: string;
  postalCode: string;
  cityName: string;
  countryCode: string;
  email: string;
  phone: string;
  vatNumber: string;
}

export interface DhlPackage {
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  trackingNumber?: string | null;
}

export interface DhlLineItem {
  orderItemId: number | null;
  partNo?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  hsCode: string;
  countryOfOrigin: string;
  netWeight: number | null;
}

export interface DhlRateQuote {
  productCode: string;
  productName: string;
  price: number | null;
  currency: string | null;
  estimatedDeliveryAt: string | null;
  pickupCutoffAt: string | null;
  requiresAgreement: boolean;
}

export interface DhlPickupInput {
  requested: boolean;
  readyTime: string;
  closeTime: string;
  location: string;
}

export type DhlLabelFormat = 'a4' | 'thermal';

/** How the prefill's package weight was proposed (net parts x gross factor, rounded up to 0.1 kg). */
export interface DhlWeightProposal {
  /** Summed product weight of the order lines, kg */
  net: number;
  /** The delivery type's gross factor (packaging), 1 when it has none */
  grossFactor: number;
  /** Packed weight in kg; null when no product has a weight */
  proposed: number | null;
  /** Lines whose product has no weight in the catalogue (left out of the proposal) */
  linesWithoutWeight: number;
}

/** A new rate quote for the packages entered in the modal (POST .../dhl-shipment/rates). */
export interface DhlRatesResponse {
  rates: DhlRateQuote[];
  rateError: string | null;
  /** The product sent if DHL still offers it, else the cheapest bookable one */
  productCode: string;
}

export interface DhlPrefill {
  shipper: DhlParty;
  receiver: DhlParty;
  isCustomsDeclarable: boolean;
  productCode: string;
  plannedShippingDate: string;
  /** HH:MM in the local time of the origin: when the parcel is ready at the warehouse */
  plannedShippingTime: string;
  /** Free text printed on the label next to the order number (ERP delivery/shipment numbers) */
  reference: string;
  labelFormat: DhlLabelFormat;
  packages: DhlPackage[];
  weight?: DhlWeightProposal;
  description: string;
  incoterm: string;
  currency: string;
  declaredValue: number;
  lineItems: DhlLineItem[];
  pickup: DhlPickupInput;
  rates: DhlRateQuote[];
  rateError: string | null;
  isTestEnvironment: boolean;
  /** What the backend would still reject, for example a missing phone number or HS code */
  issues: string[];
}

export interface DhlShipment {
  id: number;
  /** IRI of the order, e.g. "/api/v1/orders/123" */
  order: string;
  /** failed = DHL refused the request; kept with errorMessage so it can be corrected and requested again */
  status: 'booked' | 'cancelled' | 'failed';
  awb: string | null;
  reference: string | null;
  errorMessage: string | null;
  /** Flat order fields for the shipments list */
  orderNumber: string | null;
  orderStatus: string | null;
  customerName: string | null;
  productCode: string;
  productName: string | null;
  plannedShippingAt: string;
  isCustomsDeclarable: boolean;
  packages: DhlPackage[];
  totalWeight: string;
  shipper: DhlParty;
  receiver: DhlParty;
  /** e.g. ["label", "invoice"] */
  documentTypes: string[];
  labelFormat: DhlLabelFormat;
  price: string | null;
  currency: string | null;
  estimatedDeliveryAt: string | null;
  pickupConfirmationNumber: string | null;
  pickupReadyAt: string | null;
  pickupCloseTime: string | null;
  pickupCancelledAt: string | null;
  pickupError: string | null;
  warnings: string[];
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DhlShipmentsCollection {
  member: DhlShipment[];
  totalItems: number;
}

/** Order fields every booking action returns so the page never saves stale tracking/status back. */
export interface DhlOrderState {
  id: number;
  status: string;
  trackingNumber: string | null;
  trackingCarrier: string | null;
  trackingUrl: string | null;
  dispatchedAt: string | null;
}

export interface DhlBookingResponse {
  shipment: DhlShipment;
  order: DhlOrderState;
}

export interface DhlPickupBookingInput {
  date?: string;
  readyTime: string;
  closeTime: string;
  location: string;
}

/** Error body of the booking endpoints (409/422/502). */
export interface DhlApiError {
  message: string;
  errors?: string[];
  details?: string[];
  dhlReference?: string;
}

export const DHL_LABEL_FORMATS: Array<{ value: DhlLabelFormat; label: string }> = [
  { value: 'a4', label: 'A4 (laser printer)' },
  { value: 'thermal', label: '4 x 6" thermal label' },
];

export const DHL_INCOTERMS = ['DAP', 'DDP', 'EXW', 'FCA', 'CPT', 'CIP', 'DPU'];

/** MyDHL products the Starlinger account is priced for (EU code; dutiable code is mapped server-side). */
export const DHL_PRODUCTS: Array<{ value: string; label: string }> = [
  { value: 'U', label: 'Express Worldwide (U/P)' },
  { value: 'T', label: 'Express 12:00 (T/Y)' },
  { value: 'K', label: 'Express 9:00 (K/E)' },
  { value: 'W', label: 'Economy Select (W/H)' },
  { value: '7', label: 'Express Easy (7/8)' },
  // Same origin and destination country: DHL sells domestic codes instead of U/T/K
  { value: 'N', label: 'Express Domestic (N)' },
  { value: '1', label: 'Express Domestic 12:00 (1)' },
  { value: 'I', label: 'Express Domestic 9:00 (I)' },
];
