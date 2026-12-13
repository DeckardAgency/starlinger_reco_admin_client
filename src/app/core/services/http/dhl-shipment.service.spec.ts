import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '@env/environment';
import { DhlBookingResponse, DhlPrefill, DhlShipment, DhlShipmentsCollection } from '@core/models/dhl-shipment.model';
import { DhlShipmentService } from './dhl-shipment.service';

describe('DhlShipmentService', () => {
  const API = `${environment.apiBaseUrl}/api/v1`;
  const shipmentsUrl = `${API}/dhl_shipments`;

  let service: DhlShipmentService;
  let httpMock: HttpTestingController;

  const shipment = { id: 5, status: 'booked', awb: '8501813320' } as DhlShipment;
  const booking = { shipment, order: { id: 12, status: 'shipped' } } as DhlBookingResponse;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(DhlShipmentService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists shipments with the given filters as a JSON-LD collection', () => {
    let result: DhlShipmentsCollection | undefined;
    service.list({ page: 2, itemsPerPage: 30, status: 'failed', 'order[createdAt]': 'desc' }).subscribe(r => (result = r));

    const req = httpMock.expectOne(r => r.url === shipmentsUrl);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Accept')).toBe('application/ld+json');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('itemsPerPage')).toBe('30');
    expect(req.request.params.get('status')).toBe('failed');
    expect(req.request.params.get('order[createdAt]')).toBe('desc');
    req.flush({ member: [shipment], totalItems: 31 });

    expect(result).toEqual({ member: [shipment], totalItems: 31 });
  });

  describe('latest shipment of an order', () => {
    it('asks for the newest shipment of the order only', () => {
      let result: DhlShipment | null | undefined;
      service.getLatestForOrder(12).subscribe(r => (result = r));

      const req = httpMock.expectOne(r => r.url === shipmentsUrl);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('order.id')).toBe('12');
      expect(req.request.params.get('order[createdAt]')).toBe('desc');
      expect(req.request.params.get('itemsPerPage')).toBe('1');
      req.flush({ member: [shipment] });

      expect(result).toEqual(shipment);
    });

    it('returns null for an order without a shipment', () => {
      let result: DhlShipment | null | undefined;
      service.getLatestForOrder('12').subscribe(r => (result = r));

      httpMock.expectOne(r => r.url === shipmentsUrl).flush({ member: [] });

      expect(result).toBeNull();
    });

    it('returns null when the answer has no member list', () => {
      let result: DhlShipment | null | undefined;
      service.getLatestForOrder(12).subscribe(r => (result = r));

      httpMock.expectOne(r => r.url === shipmentsUrl).flush({});

      expect(result).toBeNull();
    });
  });

  it('loads the booking prefill of an order', () => {
    const prefill = { productCode: 'U', reference: 'EA1' } as DhlPrefill;
    let result: DhlPrefill | undefined;
    service.prefill(12).subscribe(r => (result = r));

    const req = httpMock.expectOne(`${API}/orders/12/dhl-shipment/prefill`);
    expect(req.request.method).toBe('GET');
    req.flush(prefill);

    expect(result).toEqual(prefill);
  });

  it('books a shipment by posting the edited prefill as JSON', () => {
    const input = { productCode: 'T', reference: 'EA2' } as DhlPrefill;
    let result: DhlBookingResponse | undefined;
    service.book(12, input).subscribe(r => (result = r));

    const req = httpMock.expectOne(`${API}/orders/12/dhl-shipments`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Content-Type')).toBe('application/json');
    expect(req.request.body).toEqual(input);
    req.flush(booking);

    expect(result).toEqual(booking);
  });

  it('asks for a new rate quote by posting the edited form as JSON', () => {
    const input = { productCode: 'U', packages: [{ weight: 5.4, length: 30, width: 20, height: 15 }] } as DhlPrefill;
    const quote = { rates: [], rateError: null, productCode: 'U' };
    let result: unknown;
    service.rates(12, input).subscribe(r => (result = r));

    const req = httpMock.expectOne(`${API}/orders/12/dhl-shipment/rates`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
    req.flush(quote);

    expect(result).toEqual(quote);
  });

  it('books a courier pickup for a shipment', () => {
    const input = { date: '2026-12-10', readyTime: '13:00', closeTime: '16:00', location: 'Reception' };
    let result: DhlBookingResponse | undefined;
    service.bookPickup(5, input).subscribe(r => (result = r));

    const req = httpMock.expectOne(`${shipmentsUrl}/5/pickup`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
    req.flush(booking);

    expect(result).toEqual(booking);
  });

  it('cancels the courier pickup of a shipment', () => {
    let result: DhlBookingResponse | undefined;
    service.cancelPickup(5).subscribe(r => (result = r));

    const req = httpMock.expectOne(`${shipmentsUrl}/5/pickup`);
    expect(req.request.method).toBe('DELETE');
    req.flush(booking);

    expect(result).toEqual(booking);
  });

  it('cancels a shipment with an empty POST', () => {
    let result: DhlBookingResponse | undefined;
    service.cancel(5).subscribe(r => (result = r));

    const req = httpMock.expectOne(`${shipmentsUrl}/5/cancel`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(booking);

    expect(result).toEqual(booking);
  });

  it('fetches a shipment document as a PDF blob', () => {
    let blob: Blob | undefined;
    service.downloadDocument(5, 'label').subscribe(b => (blob = b));

    const req = httpMock.expectOne(`${shipmentsUrl}/5/documents/label`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.headers.get('Accept')).toBe('application/pdf');
    req.flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));

    expect(blob?.type).toBe('application/pdf');
  });
});
