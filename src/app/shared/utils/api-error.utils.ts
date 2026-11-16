interface ApiErrorBody {
  violations?: Array<{ message?: string }>;
  detail?: string;
  description?: string;
  message?: string;
  error?: string;
}

function nonEmpty(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Message the API sent with a failed request, or the fallback when it sent none.
 * HttpErrorResponse.message is never used: it holds the request URL and status, not a reason.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const body = (error as { error?: unknown } | null | undefined)?.error;
  if (!body || typeof body !== 'object' || body instanceof Blob || body instanceof ArrayBuffer) {
    return fallback;
  }
  const { violations, detail, description, message, error: reason } = body as ApiErrorBody;
  const violationMessages = (Array.isArray(violations) ? violations : [])
    .map(v => nonEmpty(v?.message))
    .filter(Boolean);
  if (violationMessages.length > 0) {
    return [...new Set(violationMessages)].join(' ');
  }
  return nonEmpty(detail) || nonEmpty(description) || nonEmpty(message) || nonEmpty(reason) || fallback;
}

/** Text for the error state of a record that could not be loaded, for example "The order was not found." */
export function loadFailureMessage(error: unknown, subject: string): string {
  const status = (error as { status?: number } | null | undefined)?.status;
  return status === 404 ? `The ${subject} was not found.` : `The ${subject} could not be loaded.`;
}
