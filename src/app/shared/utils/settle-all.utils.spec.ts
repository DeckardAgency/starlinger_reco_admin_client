import { EMPTY, Subject, of, throwError } from 'rxjs';

import { SettledBatch, settleAll } from './settle-all.utils';

describe('settleAll', () => {
  it('emits once all requests succeeded', () => {
    const first = new Subject<void>();
    const second = new Subject<void>();
    let result: SettledBatch | undefined;

    settleAll([first, second]).subscribe(r => (result = r));
    first.next();
    first.complete();
    expect(result).toBeUndefined();
    second.next();
    second.complete();

    expect(result).toEqual({ total: 2, errors: [] });
  });

  it('waits for the remaining requests when one fails and reports the failures in order', () => {
    const slow = new Subject<void>();
    const boom = new Error('boom');
    const bang = new Error('bang');
    let result: SettledBatch | undefined;

    settleAll([throwError(() => boom), slow, throwError(() => bang)]).subscribe(r => (result = r));

    expect(result).toBeUndefined();
    expect(slow.observed).toBeTrue();
    slow.next();
    slow.complete();

    expect(result).toEqual({ total: 3, errors: [boom, bang] });
  });

  it('counts a request that completes without a value as succeeded', () => {
    let result: SettledBatch | undefined;

    settleAll([of(null), EMPTY]).subscribe(r => (result = r));

    expect(result).toEqual({ total: 2, errors: [] });
  });

  it('emits an empty result for no requests', () => {
    let result: SettledBatch | undefined;

    settleAll([]).subscribe(r => (result = r));

    expect(result).toEqual({ total: 0, errors: [] });
  });
});
