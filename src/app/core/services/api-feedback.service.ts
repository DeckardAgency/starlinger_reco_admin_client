import { Injectable, inject } from '@angular/core';

import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { apiErrorMessage } from '@shared/utils/api-error.utils';
import { SettledBatch } from '@shared/utils/settle-all.utils';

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

  /**
   * Reports the part of a bulk delete that failed, with the reason of the first failure,
   * for example "Failed to delete 1 of 3 countries: The country is in use."
   * Does nothing when every delete succeeded.
   */
  deletesFailed(noun: string, batch: SettledBatch): void {
    if (batch.errors.length === 0) return;
    batch.errors.slice(1).forEach(error => this.logger.error(`Failed to delete ${noun}:`, error));
    this.failed(`Failed to delete ${batch.errors.length} of ${batch.total} ${noun}`, batch.errors[0]);
  }
}
