import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';

import { ApiFeedbackService } from './api-feedback.service';
import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';

describe('ApiFeedbackService', () => {
  let service: ApiFeedbackService;
  let logger: jasmine.SpyObj<LoggerService>;
  let toastError: jasmine.Spy;

  beforeEach(() => {
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']);
    TestBed.configureTestingModule({ providers: [{ provide: LoggerService, useValue: logger }] });
    service = TestBed.inject(ApiFeedbackService);
    toastError = spyOn(TestBed.inject(ToastService), 'error').and.returnValue('toast-id');
  });

  it('logs the error and shows the reason the API gave', () => {
    const error = new HttpErrorResponse({ error: { detail: 'The country is in use.' }, status: 409 });

    service.failed('Failed to delete country', error);

    expect(logger.error).toHaveBeenCalledOnceWith('Failed to delete country:', error);
    expect(toastError).toHaveBeenCalledOnceWith('Failed to delete country: The country is in use.');
  });

  it('shows only the summary when the API gave no reason', () => {
    service.failed('Failed to export orders', new HttpErrorResponse({ error: new Blob(), status: 500 }));

    expect(toastError).toHaveBeenCalledOnceWith('Failed to export orders');
  });
});
