import { HttpErrorResponse } from '@angular/common/http';

import { apiErrorMessage, loadFailureMessage } from './api-error.utils';

describe('apiErrorMessage', () => {
  const FALLBACK = 'Failed to delete country';

  const response = (body: unknown, status = 422): HttpErrorResponse =>
    new HttpErrorResponse({ error: body, status, statusText: 'Error', url: '/api/v1/countries/7' });

  it('joins the distinct violation messages', () => {
    const error = response({
      detail: 'name: Required. code: Required.',
      violations: [{ message: 'Name is required.' }, { message: 'Code is required.' }, { message: 'Name is required.' }]
    });

    expect(apiErrorMessage(error, FALLBACK)).toBe('Name is required. Code is required.');
  });

  it('uses the detail when there are no violations', () => {
    expect(apiErrorMessage(response({ detail: 'The country is in use.' }, 409), FALLBACK)).toBe('The country is in use.');
    expect(apiErrorMessage(response({ violations: [], detail: 'In use' }), FALLBACK)).toBe('In use');
  });

  it('falls back to description, message and error in that order', () => {
    expect(apiErrorMessage(response({ description: 'D', message: 'M', error: 'E' }), FALLBACK)).toBe('D');
    expect(apiErrorMessage(response({ message: 'M', error: 'E' }), FALLBACK)).toBe('M');
    expect(apiErrorMessage(response({ error: 'E' }), FALLBACK)).toBe('E');
  });

  it('returns the fallback when the API sent no usable message', () => {
    expect(apiErrorMessage(response(null, 500), FALLBACK)).toBe(FALLBACK);
    expect(apiErrorMessage(response('<html>Bad gateway</html>', 502), FALLBACK)).toBe(FALLBACK);
    expect(apiErrorMessage(response({ detail: '   ' }), FALLBACK)).toBe(FALLBACK);
    expect(apiErrorMessage(response(new Blob(['{}']), 500), FALLBACK)).toBe(FALLBACK);
    expect(apiErrorMessage(undefined, FALLBACK)).toBe(FALLBACK);
    expect(apiErrorMessage(new Error('boom'), FALLBACK)).toBe(FALLBACK);
  });

  it('never returns the raw HTTP failure text', () => {
    const error = response(null, 404);

    expect(error.message).toContain('Http failure response');
    expect(apiErrorMessage(error, FALLBACK)).toBe(FALLBACK);
  });
});

describe('loadFailureMessage', () => {
  it('says that a record was not found for a 404', () => {
    expect(loadFailureMessage(new HttpErrorResponse({ status: 404 }), 'order')).toBe('The order was not found.');
  });

  it('says that the record could not be loaded for every other failure', () => {
    expect(loadFailureMessage(new HttpErrorResponse({ status: 500 }), 'order')).toBe('The order could not be loaded.');
    expect(loadFailureMessage(new HttpErrorResponse({ status: 0 }), 'user')).toBe('The user could not be loaded.');
    expect(loadFailureMessage(undefined, 'company')).toBe('The company could not be loaded.');
  });
});
