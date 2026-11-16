import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { environment } from '@env/environment';
import { LoggerService } from './logger.service';

describe('LoggerService', () => {
  const env = environment as { production: boolean };
  const originalProduction = env.production;

  let log: jasmine.Spy;
  let info: jasmine.Spy;
  let warn: jasmine.Spy;
  let error: jasmine.Spy;

  function create(production: boolean): LoggerService {
    env.production = production;
    return new LoggerService();
  }

  beforeEach(() => {
    log = spyOn(console, 'log');
    info = spyOn(console, 'info');
    warn = spyOn(console, 'warn');
    error = spyOn(console, 'error');
  });

  afterEach(() => {
    env.production = originalProduction;
  });

  describe('outside production', () => {
    it('writes every level to the matching console method', () => {
      const logger = create(false);

      logger.debug('d');
      logger.info('i');
      logger.warn('w');
      logger.error('e');

      expect(log).toHaveBeenCalledTimes(1);
      expect(info).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledTimes(1);
    });

    it('prefixes the message with a timestamp and the level', () => {
      create(false).warn('Disk almost full');

      expect(warn.calls.mostRecent().args.length).toBe(1);
      expect(warn.calls.mostRecent().args[0])
        .toMatch(/^\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\] \[WARN\] Disk almost full$/);
    });

    it('passes extra arguments through unchanged', () => {
      const data = { id: 5 };
      create(false).debug('Loaded', data, 'more');

      expect(log.calls.mostRecent().args.slice(1)).toEqual([data, 'more']);
      expect(log.calls.mostRecent().args[1]).toBe(data);
    });
  });

  describe('in production', () => {
    it('drops debug and info, keeps warnings and errors', () => {
      const logger = create(true);

      logger.debug('d', { secret: 1 });
      logger.info('i', { secret: 1 });
      logger.warn('w');
      logger.error('e', new Error('boom'));

      expect(log).not.toHaveBeenCalled();
      expect(info).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledTimes(1);
    });
  });

  describe('HTTP errors', () => {
    const httpError = new HttpErrorResponse({
      status: 422,
      statusText: 'Unprocessable Content',
      url: 'https://api.example.test/api/v1/users?email=jane.doe%40example.com&page=2',
      headers: new HttpHeaders({ 'Set-Cookie': 'BEARER=abc' }),
      error: { detail: 'email: jane.doe@example.com is already used', violations: [{ propertyPath: 'email' }] }
    });

    for (const production of [false, true]) {
      it(`reduces an error response to status, status text and URL without query (production: ${production})`, () => {
        create(production).error('Save failed', httpError);

        expect(error.calls.mostRecent().args.slice(1)).toEqual([
          { status: 422, statusText: 'Unprocessable Content', url: 'https://api.example.test/api/v1/users' }
        ]);
        expect(JSON.stringify(error.calls.mostRecent().args)).not.toContain('jane.doe');
        expect(JSON.stringify(error.calls.mostRecent().args)).not.toContain('BEARER');
      });
    }

    it('reduces an error response passed to warn, info and debug as well', () => {
      const logger = create(false);
      const reduced = { status: 422, statusText: 'Unprocessable Content', url: 'https://api.example.test/api/v1/users' };

      logger.warn('w', httpError);
      logger.info('i', httpError);
      logger.debug('d', 'context', httpError);

      expect(warn.calls.mostRecent().args[1]).toEqual(reduced);
      expect(info.calls.mostRecent().args[1]).toEqual(reduced);
      expect(log.calls.mostRecent().args.slice(1)).toEqual(['context', reduced]);
    });

    it('reduces an error response given as an extra argument of error()', () => {
      create(false).error('Failed', new Error('first'), httpError);

      expect(error.calls.mostRecent().args[2])
        .toEqual({ status: 422, statusText: 'Unprocessable Content', url: 'https://api.example.test/api/v1/users' });
    });

    it('logs a null URL when the response has none', () => {
      create(false).error('Network', new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' }));

      expect(error.calls.mostRecent().args[1]).toEqual({ status: 0, statusText: 'Unknown Error', url: null });
    });
  });

  describe('error()', () => {
    it('logs only the message when no error is given', () => {
      create(false).error('Plain failure');

      expect(error.calls.mostRecent().args.length).toBe(1);
      expect(error.calls.mostRecent().args[0]).toMatch(/\[ERROR\] Plain failure$/);
    });

    it('keeps an ordinary Error object as it is', () => {
      const failure = new Error('boom');
      create(false).error('Failed', failure);

      expect(error.calls.mostRecent().args[1]).toBe(failure);
    });
  });

  describe('scoped logger', () => {
    it('adds the scope to the message on every level', () => {
      const scoped = create(false).createLogger('OrdersList');

      scoped.debug('d');
      scoped.info('i');
      scoped.warn('w');
      scoped.error('e');

      expect(log.calls.mostRecent().args[0]).toMatch(/\[DEBUG\] \[OrdersList\] d$/);
      expect(info.calls.mostRecent().args[0]).toMatch(/\[INFO\] \[OrdersList\] i$/);
      expect(warn.calls.mostRecent().args[0]).toMatch(/\[WARN\] \[OrdersList\] w$/);
      expect(error.calls.mostRecent().args[0]).toMatch(/\[ERROR\] \[OrdersList\] e$/);
    });

    it('follows the production level and reduces HTTP errors', () => {
      const scoped = create(true).createLogger('OrdersList');
      const failure = new HttpErrorResponse({ status: 500, statusText: 'Server Error', url: '/api/v1/orders?search=smith', error: 'trace' });

      scoped.debug('hidden');
      scoped.error('Load failed', failure);

      expect(log).not.toHaveBeenCalled();
      expect(error.calls.mostRecent().args.slice(1))
        .toEqual([{ status: 500, statusText: 'Server Error', url: '/api/v1/orders' }]);
    });
  });
});
