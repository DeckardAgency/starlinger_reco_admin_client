import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env/environment';
import { LoggerService } from '@services/logger.service';
import { AddressService } from './address.service';
import { ClientService } from './client.service';
import { DashboardService } from './dashboard.service';
import { DocumentationService } from './documentation.service';
import { MediaService } from './media.service';
import { OrderService } from './order.service';
import { SupportTicketService } from './support-ticket.service';

const API = `${environment.apiBaseUrl}/api/v1`;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const noContent = { status: 204, statusText: 'No Content' };

function expectMergePatch(headers: { get(name: string): string | null }): void {
  expect(headers.get('Content-Type')).toBe('application/merge-patch+json');
  expect(headers.get('Accept')).toBe('application/ld+json');
}

describe('API services with their own endpoints', () => {
  let httpMock: HttpTestingController;
  let logError: jasmine.Spy;

  beforeEach(() => {
    logError = jasmine.createSpy('error');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LoggerService, useValue: { error: logError, warn: () => {} } }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  describe('ClientService', () => {
    let service: ClientService;
    const url = `${API}/clients`;

    beforeEach(() => (service = TestBed.inject(ClientService)));

    it('lists page 1 with 30 items by default and maps member and totalItems', () => {
      let result: any;
      service.getClients().subscribe(value => (result = value));

      const req = httpMock.expectOne(r => r.url === url);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('page')).toBe('1');
      expect(req.request.params.get('itemsPerPage')).toBe('30');
      req.flush({ member: [{ id: 1, name: 'Acme' }], totalItems: 95 });

      expect(result.clients).toEqual([{ id: 1, name: 'Acme' }]);
      expect(result.totalClients).toBe(95);
      expect(result.currentPage).toBe(1);
      expect(result.totalPages).toBe(4);
    });

    it('sends filters and takes the page count from the last-page link', () => {
      let result: any;
      service.getClients({ page: 2, search: 'acme', isClientAgent: false, 'order[name]': 'asc' }).subscribe(value => (result = value));

      const req = httpMock.expectOne(r => r.url === url);
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('search')).toBe('acme');
      expect(req.request.params.get('isClientAgent')).toBe('false');
      expect(req.request.params.get('order[name]')).toBe('asc');
      req.flush({
        member: [], totalItems: 61,
        view: { first: '/api/v1/clients?page=1', last: '/api/v1/clients?search=acme&page=7', next: '/api/v1/clients?page=3' }
      });

      expect(result.currentPage).toBe(2);
      expect(result.totalPages).toBe(7);
      expect(result.pagination.next).toBe('/api/v1/clients?page=3');
    });

    it('returns an empty collection for an empty answer', () => {
      let result: any;
      service.getClients().subscribe(value => (result = value));
      httpMock.expectOne(r => r.url === url).flush({});

      expect(result.clients).toEqual([]);
      expect(result.totalClients).toBe(0);
      expect(result.totalPages).toBe(1);
    });

    it('passes a failed list request on to the caller instead of an empty page', () => {
      let result: unknown = 'nothing emitted';
      let error: HttpErrorResponse | undefined;
      service.getClients().subscribe({ next: value => (result = value), error: (e: HttpErrorResponse) => (error = e) });

      httpMock.expectOne(r => r.url === url).flush(null, { status: 500, statusText: 'Server Error' });

      expect(result).toBe('nothing emitted');
      expect(error?.status).toBe(500);
    });

    it('reads, creates, updates and deletes a client', () => {
      service.getClient('4').subscribe();
      httpMock.expectOne(`${url}/4`).flush({ id: 4 });

      service.createClient({ name: 'Acme', code: 'AC' } as any).subscribe();
      const create = httpMock.expectOne(url);
      expect(create.request.method).toBe('POST');
      expect(create.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(create.request.body).toEqual({ name: 'Acme', code: 'AC' });
      create.flush({ id: 5 });

      service.updateClient('4', { purchaseLimit: '5000', managedClients: ['/api/v1/clients/9'] } as any).subscribe();
      const update = httpMock.expectOne(`${url}/4`);
      expect(update.request.method).toBe('PATCH');
      expectMergePatch(update.request.headers);
      expect(update.request.body).toEqual({ purchaseLimit: '5000', managedClients: ['/api/v1/clients/9'] });
      update.flush({ id: 4 });

      service.deleteClient('4').subscribe();
      const remove = httpMock.expectOne(`${url}/4`);
      expect(remove.request.method).toBe('DELETE');
      remove.flush(null, noContent);
    });

    it('passes read and write errors on to the caller', () => {
      const statuses: number[] = [];
      const record = { error: (e: HttpErrorResponse) => statuses.push(e.status) };
      service.getClient('4').subscribe(record);
      httpMock.expectOne(`${url}/4`).flush({}, { status: 404, statusText: 'Not Found' });
      service.updateClient('4', {} as any).subscribe(record);
      httpMock.expectOne(`${url}/4`).flush({}, { status: 422, statusText: 'Unprocessable Content' });
      service.deleteClient('4').subscribe(record);
      httpMock.expectOne(`${url}/4`).flush({}, { status: 409, statusText: 'Conflict' });

      expect(statuses).toEqual([404, 422, 409]);
    });

    it('exports to Excel as a blob', () => {
      let blob: Blob | undefined;
      service.exportToExcel().subscribe(value => (blob = value));

      const req = httpMock.expectOne(r => r.url === `${environment.apiBaseUrl}/api/clients/export/excel`);
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('Accept')).toBe(XLSX);
      expect(req.request.responseType).toBe('blob');
      // The export endpoint reads no parameters, so none are sent.
      expect(req.request.params.keys()).toEqual([]);
      req.flush(new Blob(['abc']));

      expect(blob?.size).toBe(3);
    });
  });

  describe('OrderService', () => {
    let service: OrderService;
    const url = `${API}/orders`;

    beforeEach(() => (service = TestBed.inject(OrderService)));

    it('passes a failed list request on to the caller instead of an empty page', () => {
      let result: unknown = 'nothing emitted';
      let error: HttpErrorResponse | undefined;
      service.getOrders().subscribe({ next: value => (result = value), error: (e: HttpErrorResponse) => (error = e) });

      httpMock.expectOne(r => r.url === url).flush(null, { status: 503, statusText: 'Service Unavailable' });

      expect(result).toBe('nothing emitted');
      expect(error?.status).toBe(503);
    });

    it('lists with paging, filters and a status filter, mapping member and totalItems', () => {
      let result: any;
      service.getOrders({ page: 3, 'order[createdAt]': 'desc', 'status[]': 'paid', isDraft: false }).subscribe(value => (result = value));

      const req = httpMock.expectOne(r => r.url === url);
      expect(req.request.params.get('page')).toBe('3');
      expect(req.request.params.get('itemsPerPage')).toBe('30');
      expect(req.request.params.get('order[createdAt]')).toBe('desc');
      expect(req.request.params.getAll('status[]')).toEqual(['paid']);
      expect(req.request.params.get('isDraft')).toBe('false');
      req.flush({ member: [{ id: 1 }], totalItems: 61 });

      expect(result.orders).toEqual([{ id: 1 }]);
      expect(result.totalOrders).toBe(61);
      expect(result.currentPage).toBe(3);
      expect(result.totalPages).toBe(3);
    });

    it('reads one order', () => {
      let order: any;
      service.getOrder('15').subscribe(value => (order = value));
      httpMock.expectOne(`${url}/15`).flush({ id: 15, status: 'new' });
      expect(order.status).toBe('new');
    });

    it('updates an order with a merge patch and passes a refusal on', () => {
      let error: HttpErrorResponse | undefined;
      service.updateOrder('15', { status: 'canceled', cancelReason: 'Duplicate' } as any)
        .subscribe({ error: (e: HttpErrorResponse) => (error = e) });

      const req = httpMock.expectOne(`${url}/15`);
      expect(req.request.method).toBe('PATCH');
      expectMergePatch(req.request.headers);
      expect(req.request.body).toEqual({ status: 'canceled', cancelReason: 'Duplicate' });
      req.flush({ detail: 'A shipped order cannot be canceled.' }, { status: 400, statusText: 'Bad Request' });

      expect(error?.status).toBe(400);
      expect(error?.error.detail).toBe('A shipped order cannot be canceled.');
    });

    it('asks the API to refresh the tracking events of an order', () => {
      let result: any;
      service.refreshTracking('15').subscribe(value => (result = value));

      const req = httpMock.expectOne(`${url}/15/tracking/refresh`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({});
      req.flush({ created: 2, events: [{ id: 1 }, { id: 2 }] });

      expect(result.created).toBe(2);
    });

    it('downloads the order PDF as a blob', () => {
      let blob: Blob | undefined;
      service.exportOrderPdf('15').subscribe(value => (blob = value));

      const req = httpMock.expectOne(`${url}/15/export/pdf`);
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('Accept')).toBe('application/pdf');
      expect(req.request.responseType).toBe('blob');
      req.flush(new Blob(['%PDF'], { type: 'application/pdf' }));

      expect(blob?.size).toBe(4);
    });

    it('exports the filtered list to Excel as a blob', () => {
      service.exportOrdersToExcel({ orderNumber: 'RE-100', status: ['paid', 'shipped'] }).subscribe();

      const req = httpMock.expectOne(r => r.url === `${environment.apiBaseUrl}/api/orders/export/excel`);
      expect(req.request.headers.get('Accept')).toBe(XLSX);
      expect(req.request.responseType).toBe('blob');
      // Only the parameters the export endpoint reads.
      expect(req.request.params.keys().sort()).toEqual(['orderNumber', 'status[]']);
      expect(req.request.params.get('orderNumber')).toBe('RE-100');
      expect(req.request.params.getAll('status[]')).toEqual(['paid', 'shipped']);
      req.flush(new Blob(['x']));
    });

    it('passes a failed export on to the caller', () => {
      let error: HttpErrorResponse | undefined;
      service.exportOrdersToExcel().subscribe({ error: (e: HttpErrorResponse) => (error = e) });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/api/orders/export/excel`);
      expect(req.request.params.keys()).toEqual([]);
      req.flush(new Blob(), { status: 500, statusText: 'Server Error' });

      expect(error?.status).toBe(500);
    });
  });

  describe('AddressService', () => {
    let service: AddressService;
    const url = `${API}/addresses`;

    beforeEach(() => (service = TestBed.inject(AddressService)));

    it('lists the addresses of a client', () => {
      let result: unknown;
      service.getAddressesByClient('4').subscribe(value => (result = value));

      const req = httpMock.expectOne(`${API}/clients/4/addresses`);
      expect(req.request.method).toBe('GET');
      req.flush({ member: [{ id: 1, city: 'Vienna' }], totalItems: 1 });

      expect(result).toEqual([{ id: 1, city: 'Vienna' }]);
    });

    it('passes a failed address list on to the caller instead of an empty list', () => {
      let result: unknown = 'nothing emitted';
      let error: HttpErrorResponse | undefined;
      service.getAddressesByClient('4').subscribe({
        next: value => (result = value),
        error: (e: HttpErrorResponse) => (error = e)
      });

      httpMock.expectOne(`${API}/clients/4/addresses`).flush(null, { status: 500, statusText: 'Server Error' });

      expect(result).toBe('nothing emitted');
      expect(error?.status).toBe(500);
    });

    it('creates an address linked to its client by IRI', () => {
      service.createAddressForClient('4', { street: 'Main St 1', city: 'Vienna', isDelivery: true } as any).subscribe();

      const req = httpMock.expectOne(url);
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(req.request.body).toEqual({
        street: 'Main St 1', city: 'Vienna', isDelivery: true, client: '/api/v1/clients/4'
      });
      req.flush({ id: 9 });
    });

    it('updates with a merge patch and deletes by id', () => {
      service.updateAddress('9', { city: 'Graz' } as any).subscribe();
      const update = httpMock.expectOne(`${url}/9`);
      expect(update.request.method).toBe('PATCH');
      expectMergePatch(update.request.headers);
      expect(update.request.body).toEqual({ city: 'Graz' });
      update.flush({ id: 9 });

      service.deleteAddress('9').subscribe();
      const remove = httpMock.expectOne(`${url}/9`);
      expect(remove.request.method).toBe('DELETE');
      remove.flush(null, noContent);
    });

    it('passes write errors on to the caller', () => {
      let error: HttpErrorResponse | undefined;
      service.createAddress({ street: '' } as any).subscribe({ error: (e: HttpErrorResponse) => (error = e) });
      httpMock.expectOne(url).flush({}, { status: 422, statusText: 'Unprocessable Content' });
      expect(error?.status).toBe(422);
    });
  });

  describe('MediaService', () => {
    let service: MediaService;
    const url = `${API}/media_items`;

    beforeEach(() => (service = TestBed.inject(MediaService)));

    it('uploads a file as multipart form data and reports progress', () => {
      const file = new File(['12345'], 'drawing.pdf', { type: 'application/pdf' });
      const events: number[] = [];
      let uploaded: unknown;
      service.uploadFile(file).subscribe(event => {
        events.push(event.type);
        if (event.type === HttpEventType.Response) uploaded = event.body;
      });

      const req = httpMock.expectOne(url);
      expect(req.request.method).toBe('POST');
      expect(req.request.body instanceof FormData).toBeTrue();
      const sent = (req.request.body as FormData).get('file') as File;
      expect(sent.name).toBe('drawing.pdf');
      expect(sent.size).toBe(5);
      // The browser sets the multipart boundary itself.
      expect(req.request.headers.has('Content-Type')).toBeFalse();
      expect(req.request.headers.get('Accept')).toBe('application/ld+json');
      expect(req.request.reportProgress).toBeTrue();
      req.event({ type: HttpEventType.UploadProgress, loaded: 3, total: 5 });
      req.flush({ id: 77, originalName: 'drawing.pdf' });

      expect(events).toContain(HttpEventType.UploadProgress);
      expect(uploaded).toEqual({ id: 77, originalName: 'drawing.pdf' });
    });

    it('uploads a batch file by file and reports a rejected file without failing the batch', () => {
      const outcomes: Array<{ name: string; id: number | null; status?: number }> = [];
      let completed = false;
      const files = [new File(['a'], 'a.pdf'), new File(['b'], 'b.exe'), new File(['c'], 'c.pdf')];

      service.uploadEach(files).subscribe({
        next: outcome => outcomes.push({
          name: outcome.file.name,
          id: outcome.media?.id ?? null,
          status: (outcome.error as HttpErrorResponse | undefined)?.status
        }),
        complete: () => (completed = true)
      });

      const requests = httpMock.match(r => r.method === 'POST' && r.url === url);
      expect(requests.length).toBe(3);
      requests[0].flush({ id: 1 });
      requests[1].flush({ detail: 'File type not allowed' }, { status: 422, statusText: 'Unprocessable Entity' });
      expect(completed).toBeFalse();
      requests[2].flush({ id: 3 });

      expect(outcomes).toEqual([
        { name: 'a.pdf', id: 1, status: undefined },
        { name: 'b.exe', id: null, status: 422 },
        { name: 'c.pdf', id: 3, status: undefined }
      ]);
      expect(completed).toBeTrue();
    });

    it('completes at once for an empty batch', () => {
      let completed = false;

      service.uploadEach([]).subscribe({ complete: () => (completed = true) });

      expect(completed).toBeTrue();
    });

    it('reads, renames and deletes a media item', () => {
      service.getMediaItem('77').subscribe();
      httpMock.expectOne(`${url}/77`).flush({ id: 77 });

      service.updateMediaItem('77', { originalName: 'manual.pdf' } as any).subscribe();
      const update = httpMock.expectOne(`${url}/77`);
      expect(update.request.method).toBe('PATCH');
      expectMergePatch(update.request.headers);
      expect(update.request.body).toEqual({ originalName: 'manual.pdf' });
      update.flush({ id: 77 });

      service.deleteMediaItem('77').subscribe();
      const remove = httpMock.expectOne(`${url}/77`);
      expect(remove.request.method).toBe('DELETE');
      remove.flush(null, noContent);
    });

    it('downloads a relative path from the API host and an absolute URL as given', () => {
      service.downloadFile('/uploads/media/a.pdf').subscribe();
      service.downloadFile('https://cdn.example.test/b.pdf').subscribe();

      const relative = httpMock.expectOne(`${environment.apiBaseUrl}/uploads/media/a.pdf`);
      expect(relative.request.responseType).toBe('blob');
      relative.flush(new Blob());
      httpMock.expectOne('https://cdn.example.test/b.pdf').flush(new Blob());
    });

    it('passes a rejected upload on to the caller', () => {
      let error: HttpErrorResponse | undefined;
      service.uploadFile(new File(['x'], 'big.exe')).subscribe({ error: (e: HttpErrorResponse) => (error = e) });
      httpMock.expectOne(url).flush({ detail: 'File type not allowed' }, { status: 422, statusText: 'Unprocessable Content' });
      expect(error?.error.detail).toBe('File type not allowed');
    });
  });

  describe('DashboardService', () => {
    let service: DashboardService;

    beforeEach(() => (service = TestBed.inject(DashboardService)));

    it('passes failed dashboard requests on to the caller', () => {
      const statuses: number[] = [];
      const record = { error: (e: HttpErrorResponse) => statuses.push(e.status) };
      service.getRecentOrders().subscribe(record);
      service.getOrderStatusDistribution().subscribe(record);

      httpMock.expectOne(r => r.url === `${API}/orders`).flush(null, { status: 500, statusText: 'Server Error' });
      httpMock.expectOne(`${API}/dashboard/order-status-distribution`).flush(null, { status: 502, statusText: 'Bad Gateway' });

      expect(statuses).toEqual([500, 502]);
    });

    it('loads the latest non-draft orders, five by default', () => {
      let result: unknown;
      service.getRecentOrders().subscribe(value => (result = value));

      const req = httpMock.expectOne(r => r.url === `${API}/orders`);
      expect(req.request.params.get('itemsPerPage')).toBe('5');
      expect(req.request.params.get('order[createdAt]')).toBe('desc');
      expect(req.request.params.get('isDraft')).toBe('false');
      req.flush({ member: [{ id: 1 }], totalItems: 40 });

      expect(result).toEqual([{ id: 1 }]);
    });

    it('loads as many recent orders as asked for', () => {
      service.getRecentOrders(10).subscribe();
      const req = httpMock.expectOne(r => r.url === `${API}/orders`);
      expect(req.request.params.get('itemsPerPage')).toBe('10');
      req.flush({ member: [] });
    });

    it('loads the order status distribution', () => {
      let result: any;
      service.getOrderStatusDistribution().subscribe(value => (result = value));

      const req = httpMock.expectOne(`${API}/dashboard/order-status-distribution`);
      expect(req.request.method).toBe('GET');
      req.flush({ distribution: [{ status: 'paid', count: 3, label: 'Paid' }], total: 3 });

      expect(result.total).toBe(3);
    });

    it('labels every order status and falls back to the raw value', () => {
      const labels: Record<string, string> = {
        draft: 'Draft', new: 'New', in_process: 'In process', waiting_for_payment: 'Waiting for payment',
        paid: 'Paid', ready_for_shipment: 'Ready for shipment', shipped: 'Shipped', delivered: 'Delivered',
        canceled: 'Canceled', reversal: 'Reversal'
      };
      for (const [status, label] of Object.entries(labels)) {
        expect(service.getStatusLabel(status)).toBe(label);
        expect(service.getStatusClass(status)).toBe(`status--${status.replace(/_/g, '-')}`);
      }
      expect(service.getStatusLabel('on_hold')).toBe('on_hold');
      expect(service.getStatusClass('on_hold')).toBe('status--default');
    });
  });

  describe('DocumentationService', () => {
    let service: DocumentationService;
    const url = `${API}/documentations`;

    beforeEach(() => (service = TestBed.inject(DocumentationService)));

    it('passes failed list, revision and media requests on to the caller', () => {
      const statuses: number[] = [];
      const record = { error: (e: HttpErrorResponse) => statuses.push(e.status) };
      service.getDocumentations().subscribe(record);
      service.getRevisions('5').subscribe(record);
      service.getMedia('5').subscribe(record);

      httpMock.expectOne(r => r.url === url).flush(null, { status: 500, statusText: 'Server Error' });
      httpMock.expectOne(`${url}/5/revisions`).flush(null, { status: 404, statusText: 'Not Found' });
      httpMock.expectOne(`${url}/5/media`).flush(null, { status: 403, statusText: 'Forbidden' });

      expect(statuses).toEqual([500, 404, 403]);
    });

    it('lists a page with search, sort and filters, mapping member and totalItems', () => {
      let result: any;
      service.getDocumentations(2, 'install', 'title', 'asc', 'manuals', true).subscribe(value => (result = value));

      const req = httpMock.expectOne(r => r.url === url);
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('title')).toBe('install');
      expect(req.request.params.get('order[title]')).toBe('asc');
      expect(req.request.params.get('category')).toBe('manuals');
      expect(req.request.params.get('isPublished')).toBe('true');
      req.flush({ member: [{ id: 1 }], totalItems: 31 });

      expect(result.documentations).toEqual([{ id: 1 }]);
      expect(result.totalItems).toBe(31);
      expect(result.currentPage).toBe(2);
      expect(result.totalPages).toBe(2);
    });

    it('sends only the page when nothing else is given, and can filter for unpublished', () => {
      service.getDocumentations().subscribe();
      const plain = httpMock.expectOne(r => r.url === url);
      expect(plain.request.params.keys()).toEqual(['page']);
      plain.flush({ member: [], totalItems: 0 });

      service.getDocumentations(1, undefined, undefined, undefined, undefined, false).subscribe();
      const unpublished = httpMock.expectOne(r => r.url === url);
      expect(unpublished.request.params.get('isPublished')).toBe('false');
      unpublished.flush({ member: [], totalItems: 0 });
    });

    it('reads, creates, updates and deletes a page', () => {
      service.getDocumentation('3').subscribe();
      httpMock.expectOne(`${url}/3`).flush({ id: 3 });

      service.createDocumentation({ title: 'Setup', content: '<p>Hi</p>' } as any).subscribe();
      const create = httpMock.expectOne(url);
      expect(create.request.method).toBe('POST');
      expect(create.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(create.request.body).toEqual({ title: 'Setup', content: '<p>Hi</p>' });
      create.flush({ id: 4 });

      service.updateDocumentation('3', { isPublished: false } as any).subscribe();
      const update = httpMock.expectOne(`${url}/3`);
      expect(update.request.method).toBe('PATCH');
      expectMergePatch(update.request.headers);
      expect(update.request.body).toEqual({ isPublished: false });
      update.flush({ id: 3 });

      service.deleteDocumentation('3').subscribe();
      const remove = httpMock.expectOne(`${url}/3`);
      expect(remove.request.method).toBe('DELETE');
      remove.flush(null, noContent);
    });

    it('deletes several pages and reports which ones failed', () => {
      let result: any;
      service.deleteDocumentations(['1', '2', '3']).subscribe(value => (result = value));

      httpMock.expectOne(`${url}/1`).flush(null, noContent);
      httpMock.expectOne(`${url}/2`).flush({}, { status: 409, statusText: 'Conflict' });
      httpMock.expectOne(`${url}/3`).flush(null, noContent);

      expect(result).toEqual({ deletedCount: 2, failedCount: 1, successIds: ['1', '3'], failedIds: ['2'] });
    });

    it('sends nothing when asked to delete an empty selection', () => {
      let result: any;
      service.deleteDocumentations([]).subscribe(value => (result = value));
      expect(result).toEqual({ deletedCount: 0, failedCount: 0, successIds: [], failedIds: [] });
    });

    it('lists revisions and restores one', () => {
      let revisions: any;
      service.getRevisions('3').subscribe(value => (revisions = value));
      httpMock.expectOne(`${url}/3/revisions`).flush({ member: [{ id: 11 }, { id: 12 }], totalItems: 2 });
      expect(revisions).toEqual({ revisions: [{ id: 11 }, { id: 12 }], totalItems: 2 });

      service.restoreFromRevision('3', '11').subscribe();
      const restore = httpMock.expectOne(`${url}/3/restore/11`);
      expect(restore.request.method).toBe('POST');
      expect(restore.request.body).toEqual({});
      restore.flush({ message: 'Restored' });
    });

    it('uploads media as multipart form data, lists and deletes it', () => {
      service.uploadMedia('3', new File(['abc'], 'photo.png', { type: 'image/png' })).subscribe();
      const upload = httpMock.expectOne(`${url}/3/media`);
      expect(upload.request.method).toBe('POST');
      expect(upload.request.body instanceof FormData).toBeTrue();
      expect(((upload.request.body as FormData).get('file') as File).name).toBe('photo.png');
      expect(upload.request.headers.has('Content-Type')).toBeFalse();
      upload.flush({ id: 1 });

      let media: unknown;
      service.getMedia('3').subscribe(value => (media = value));
      httpMock.expectOne(`${url}/3/media`).flush([{ id: 1 }]);
      expect(media).toEqual([{ id: 1 }]);

      service.deleteMedia('3', '1').subscribe();
      const remove = httpMock.expectOne(`${url}/3/media/1`);
      expect(remove.request.method).toBe('DELETE');
      remove.flush(null, noContent);
    });
  });

  describe('SupportTicketService', () => {
    let service: SupportTicketService;
    const url = `${API}/support_tickets`;

    beforeEach(() => (service = TestBed.inject(SupportTicketService)));

    it('lists with sort, search and status and urgency filters', () => {
      let result: any;
      service.getSupportTickets(2, 'createdAt', 'desc', { query: 'invoice', clientId: '4' }, { status: ['open', 'in_progress'], urgency: ['high'] })
        .subscribe(value => (result = value));

      const req = httpMock.expectOne(r => r.url === url);
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('order[createdAt]')).toBe('desc');
      expect(req.request.params.get('subject')).toBe('invoice');
      expect(req.request.params.get('clientId')).toBe('4');
      expect(req.request.params.has('query')).toBeFalse();
      expect(req.request.params.getAll('status[]')).toEqual(['open', 'in_progress']);
      expect(req.request.params.getAll('urgency[]')).toEqual(['high']);
      req.flush({ member: [{ id: 1 }], totalItems: 45, view: { last: '/api/v1/support_tickets?page=2' } });

      expect(result.tickets).toEqual([{ id: 1 }]);
      expect(result.totalTickets).toBe(45);
      expect(result.currentPage).toBe(2);
      expect(result.totalPages).toBe(2);
    });

    it('passes a failed list request on to the caller', () => {
      let error: HttpErrorResponse | undefined;
      service.getSupportTickets().subscribe({ error: (e: HttpErrorResponse) => (error = e) });
      httpMock.expectOne(r => r.url === url).flush({}, { status: 500, statusText: 'Server Error' });
      expect(error?.status).toBe(500);
    });

    it('reads one ticket', () => {
      service.getSupportTicketById('8').subscribe();
      const req = httpMock.expectOne(`${url}/8`);
      expect(req.request.headers.get('Accept')).toBe('application/ld+json');
      req.flush({ id: 8 });
    });

    for (const status of ['open', 'in_progress', 'resolved', 'closed'] as const) {
      it(`sets the status to ${status} with a merge patch`, () => {
        service.updateStatus('8', status).subscribe();

        const req = httpMock.expectOne(`${url}/8`);
        expect(req.request.method).toBe('PATCH');
        expectMergePatch(req.request.headers);
        expect(req.request.body).toEqual({ status });
        req.flush({ id: 8, status });
      });
    }
  });
});
