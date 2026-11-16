import { Component, ChangeDetectionStrategy, Input, Output, EventEmitter } from '@angular/core';

/** Shown instead of a form or a table whose data could not be loaded. */
@Component({
  selector: 'ui-load-error',
  standalone: true,
  template: `
    <div class="load-error" role="alert">
      <p class="load-error__message">{{ message }}</p>
      <button class="load-error__retry" type="button" (click)="retry.emit()">{{ retryLabel }}</button>
    </div>
  `,
  styleUrls: ['./load-error.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoadErrorComponent {
  @Input() message = 'The data could not be loaded.';
  @Input() retryLabel = 'Retry';

  @Output() retry = new EventEmitter<void>();
}
