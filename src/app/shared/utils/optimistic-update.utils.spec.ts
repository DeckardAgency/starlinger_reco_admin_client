import { signal } from '@angular/core';
import { Subject } from 'rxjs';

import { updateRowOptimistically } from './optimistic-update.utils';

interface Row {
  id: number;
  name: string;
  isActive: boolean;
}

describe('updateRowOptimistically', () => {
  const initial = (): Row[] => [
    { id: 1, name: 'Vienna hub', isActive: true },
    { id: 2, name: 'Graz depot', isActive: false }
  ];

  it('shows the change before the request is answered and keeps it on success', () => {
    const rows = signal(initial());
    const request = new Subject<void>();
    const onFailure = jasmine.createSpy('onFailure');

    updateRowOptimistically(rows, 1, { isActive: false }, request, onFailure);

    expect(rows()[0].isActive).toBeFalse();
    request.next();
    request.complete();
    expect(rows()).toEqual([
      { id: 1, name: 'Vienna hub', isActive: false },
      { id: 2, name: 'Graz depot', isActive: false }
    ]);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('restores the previous values and reports the error when the request fails', () => {
    const rows = signal(initial());
    const request = new Subject<void>();
    const onFailure = jasmine.createSpy('onFailure');
    const error = new Error('rejected');

    updateRowOptimistically(rows, 2, { isActive: true }, request, onFailure);
    request.error(error);

    expect(rows()).toEqual(initial());
    expect(onFailure).toHaveBeenCalledOnceWith(error);
  });

  it('keeps changes made to other fields and rows while the request was pending', () => {
    const rows = signal(initial());
    const request = new Subject<void>();

    updateRowOptimistically(rows, 1, { isActive: false }, request, () => {});
    rows.update(list => list.map(r => ({ ...r, name: r.name.toUpperCase() })));
    request.error(new Error('rejected'));

    expect(rows()).toEqual([
      { id: 1, name: 'VIENNA HUB', isActive: true },
      { id: 2, name: 'GRAZ DEPOT', isActive: false }
    ]);
  });

  it('sends nothing for a row that is not in the list', () => {
    const rows = signal(initial());
    const request = new Subject<void>();

    updateRowOptimistically(rows, 99, { isActive: true }, request, () => {});

    expect(request.observed).toBeFalse();
    expect(rows()).toEqual(initial());
  });
});
