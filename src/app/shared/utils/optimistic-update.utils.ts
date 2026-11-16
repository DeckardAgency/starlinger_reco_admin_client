import { WritableSignal } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Applies a change to one row at once and restores the previous values when the request fails,
 * so a control bound to the row never keeps showing a state that was not saved.
 */
export function updateRowOptimistically<T extends { id: number }>(
  rows: WritableSignal<T[]>,
  id: number,
  change: Partial<T>,
  request: Observable<unknown>,
  onFailure: (error: unknown) => void
): void {
  const row = rows().find(r => r.id === id);
  if (!row) return;

  const previous: Partial<T> = {};
  (Object.keys(change) as Array<keyof T>).forEach(key => { previous[key] = row[key]; });
  const apply = (values: Partial<T>): void =>
    rows.update(list => list.map(r => (r.id === id ? { ...r, ...values } : r)));

  apply(change);
  request.subscribe({
    error: error => {
      apply(previous);
      onFailure(error);
    }
  });
}
