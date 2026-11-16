import { Observable, forkJoin, of } from 'rxjs';
import { catchError, defaultIfEmpty, map } from 'rxjs/operators';

export interface SettledBatch {
  total: number;
  /** Errors of the requests that failed, in request order. */
  errors: unknown[];
}

const SUCCEEDED = { failed: false as const };

/**
 * Runs every request to its end and emits once with the failures. One failing request
 * neither cancels the others nor hides their result, unlike forkJoin or Promise.all.
 */
export function settleAll(requests: Array<Observable<unknown>>): Observable<SettledBatch> {
  if (requests.length === 0) {
    return of({ total: 0, errors: [] });
  }
  const settled = requests.map(request => request.pipe(
    map(() => SUCCEEDED),
    defaultIfEmpty(SUCCEEDED),
    catchError(error => of({ failed: true as const, error }))
  ));
  return forkJoin(settled).pipe(
    map(results => ({
      total: results.length,
      errors: results.filter(r => r.failed).map(r => (r as { error: unknown }).error)
    }))
  );
}
