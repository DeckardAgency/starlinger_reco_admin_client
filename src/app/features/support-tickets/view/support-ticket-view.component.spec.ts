import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SupportTicketViewComponent } from './support-ticket-view.component';
import { SupportTicketService } from '@core/services/http/support-ticket.service';
import { SupportTicket } from '@core/models/support-ticket.model';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';

describe('SupportTicketViewComponent', () => {
  let fixture: ComponentFixture<SupportTicketViewComponent>;
  let service: jasmine.SpyObj<SupportTicketService>;
  let toast: jasmine.SpyObj<ToastService>;

  const ticket: SupportTicket = {
    '@id': '/api/v1/support_tickets/a1',
    '@type': 'SupportTicket',
    id: 1,
    subject: 'Broken knife',
    message: 'The knife broke after a day.',
    urgency: 'medium',
    status: 'open',
    attachmentUrl: '/api/v1/support_tickets/a1/attachment',
    attachment: {
      '@id': '/api/v1/media_items/5',
      '@type': 'MediaItem',
      id: 5,
      filename: 'photo-0123.png',
      mimeType: 'image/png',
      filePath: 'storage:ticket-attachments/photo-0123.png',
      createdAt: '2026-12-08T10:00:00+00:00',
      updatedAt: '2026-12-08T10:00:00+00:00'
    }
  } as SupportTicket;

  beforeEach(() => {
    service = jasmine.createSpyObj<SupportTicketService>('SupportTicketService', ['getSupportTicketById', 'downloadAttachment', 'updateStatus']);
    service.getSupportTicketById.and.returnValue(of(ticket));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

    TestBed.configureTestingModule({
      imports: [SupportTicketViewComponent],
      providers: [
        provideRouter([]),
        { provide: SupportTicketService, useValue: service },
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { params: of({ id: 'a1' }) } }
      ]
    });
    fixture = TestBed.createComponent(SupportTicketViewComponent);
    fixture.detectChanges();
  });

  it('downloads the attachment from its access-checked URL, never from a public file path', () => {
    service.downloadAttachment.and.returnValue(of(new Blob(['png'])));
    const click = spyOn(HTMLAnchorElement.prototype, 'click');

    fixture.componentInstance.downloadAttachment();

    expect(service.downloadAttachment).toHaveBeenCalledOnceWith('/api/v1/support_tickets/a1/attachment');
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('says so when the attachment cannot be downloaded', () => {
    service.downloadAttachment.and.returnValue(throwError(() => new Error('404')));

    fixture.componentInstance.downloadAttachment();

    expect(toast.error).toHaveBeenCalledOnceWith('The attachment could not be downloaded.');
  });

  it('offers no download for a ticket without an attachment', () => {
    fixture.componentInstance.ticket.set({ ...ticket, attachment: undefined, attachmentUrl: null });

    fixture.componentInstance.downloadAttachment();

    expect(service.downloadAttachment).not.toHaveBeenCalled();
  });
});
