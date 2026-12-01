export type ProviderErrorCode =
  | 'auth'
  | 'rate_limit'
  | 'network'
  | 'server'
  | 'invalid_request'
  | 'aborted'
  | 'unsupported'
  | 'unknown';

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly status?: number;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;

  constructor(
    message: string,
    options: {
      code?: ProviderErrorCode;
      status?: number;
      retryable?: boolean;
      retryAfterMs?: number;
      cause?: unknown;
    } = {},
  ) {
    super(message);
    this.name = 'ProviderError';
    this.code = options.code ?? 'unknown';
    this.status = options.status;
    this.retryable = options.retryable ?? false;
    this.retryAfterMs = options.retryAfterMs;
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof ProviderError && error.code === 'aborted') ||
    (error instanceof Error && (error.name === 'AbortError' || /aborted/i.test(error.message)))
  );
}

export function describeProviderError(error: unknown): string {
  if (error instanceof ProviderError) {
    switch (error.code) {
      case 'auth':
        return 'Authentication failed (401). Check the API key and endpoint.';
      case 'rate_limit':
        return 'Rate limit reached (429). Wait a moment, then retry.';
      case 'network':
        return 'Network request failed. Check connectivity and the base URL.';
      case 'server':
        return 'The provider returned a server error. Retry shortly.';
      case 'invalid_request':
        return error.message || 'The provider rejected the request.';
      case 'aborted':
        return 'Generation stopped.';
      case 'unsupported':
        return error.message || 'This endpoint does not support the requested capability.';
      default:
        return error.message || 'Provider request failed.';
    }
  }
  if (error instanceof Error) return error.message;
  return 'Unknown error';
}

export function toProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;
  if (isAbortError(error)) {
    return new ProviderError('Generation stopped.', { code: 'aborted', cause: error });
  }
  if (error instanceof Error) {
    const likelyNetwork = /network request failed|failed to fetch|fetch failed|timeout/i.test(error.message);
    return new ProviderError(error.message, {
      code: likelyNetwork ? 'network' : 'unknown',
      retryable: likelyNetwork,
      cause: error,
    });
  }
  return new ProviderError('Unknown provider error.', { cause: error });
}
