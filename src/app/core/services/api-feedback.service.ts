import { Injectable, inject } from '@angular/core';

import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { apiErrorMessage } from '@shared/utils/api-error.utils';

/** Reports a failed API call: the error goes to the log, the reason to the user. */
@Injectable({ providedIn: 'root' })
export class ApiFeedbackService {
  private readonly logger = inject(LoggerService);
  private readonly toast = inject(ToastService);

  /**
   * Logs the error and shows a toast with the summary and the API's own message,
   * for example "Failed to delete country: The country is in use."
   */
  failed(summary: string, error: unknown): void {
    this.logger.error(`${summary}:`, error);
    const reason = apiErrorMessage(error, '');
    this.toast.error(reason ? `${summary}: ${reason}` : summary);
  }
}
