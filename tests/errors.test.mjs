import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ProviderError,
  describeProviderError,
  isAbortError,
  toProviderError,
} from '../src/lib/provider/errors.ts';

test('ProviderError keeps code, status and retry metadata', () => {
  const error = new ProviderError('nope', { code: 'rate_limit', status: 429, retryable: true, retryAfterMs: 5000 });
  assert.equal(error.name, 'ProviderError');
  assert.equal(error.code, 'rate_limit');
  assert.equal(error.status, 429);
  assert.equal(error.retryable, true);
  assert.equal(error.retryAfterMs, 5000);
});

test('describeProviderError gives actionable messages by code', () => {
  assert.match(describeProviderError(new ProviderError('x', { code: 'auth' })), /401/);
  assert.match(describeProviderError(new ProviderError('x', { code: 'rate_limit' })), /429/);
  assert.match(describeProviderError(new ProviderError('x', { code: 'network' })), /Network/);
  assert.match(describeProviderError(new ProviderError('x', { code: 'server' })), /server/);
  assert.equal(describeProviderError(new ProviderError('bad body', { code: 'invalid_request' })), 'bad body');
  assert.match(describeProviderError(new Error('boom')), /boom/);
  assert.match(describeProviderError('weird'), /Unknown/);
});

test('isAbortError recognises abort shapes', () => {
  const abort = new Error('The operation was aborted.');
  abort.name = 'AbortError';
  assert.equal(isAbortError(abort), true);
  assert.equal(isAbortError(new ProviderError('x', { code: 'aborted' })), true);
  assert.equal(isAbortError(new Error('aborted by user')), true);
  assert.equal(isAbortError(new Error('network request failed')), false);
});

test('toProviderError maps network failures as retryable', () => {
  const error = toProviderError(new Error('Network request failed'));
  assert.equal(error.code, 'network');
  assert.equal(error.retryable, true);

  const timeout = toProviderError(new Error('timeout while connecting'));
  assert.equal(timeout.code, 'network');
  assert.equal(timeout.retryable, true);
});

test('toProviderError preserves existing ProviderError instances', () => {
  const original = new ProviderError('already mapped', { code: 'server', retryable: true });
  assert.equal(toProviderError(original), original);
});

test('toProviderError maps abort errors without retrying', () => {
  const error = toProviderError(new Error('aborted'));
  assert.equal(error.code, 'aborted');
  assert.equal(error.retryable, false);
});

test('toProviderError wraps unknown values', () => {
  const error = toProviderError({ strange: true });
  assert.equal(error.code, 'unknown');
  assert.match(error.message, /Unknown provider error/);
});
