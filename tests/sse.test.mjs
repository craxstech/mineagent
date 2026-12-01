import test from 'node:test';
import assert from 'node:assert/strict';

import { SSEParser, decodeChunkFactory } from '../src/lib/provider/sse.ts';

test('parses a complete event', () => {
  const parser = new SSEParser();
  assert.deepEqual(parser.push('data: hello\n\n'), [{ event: undefined, data: 'hello' }]);
});

test('buffers partial events across chunks', () => {
  const parser = new SSEParser();
  assert.deepEqual(parser.push('data: hel'), []);
  assert.deepEqual(parser.push('lo\n'), []);
  assert.deepEqual(parser.push('\n'), [{ event: undefined, data: 'hello' }]);
});

test('parses multiple events from one chunk', () => {
  const parser = new SSEParser();
  const events = parser.push('data: one\n\ndata: two\n\ndata: three\n\n');
  assert.deepEqual(
    events.map((event) => event.data),
    ['one', 'two', 'three'],
  );
});

test('supports CRLF boundaries and event names', () => {
  const parser = new SSEParser();
  const events = parser.push('event: delta\r\ndata: {"x":1}\r\n\r\n');
  assert.deepEqual(events, [{ event: 'delta', data: '{"x":1}' }]);
});

test('joins multi-line data fields and ignores comments', () => {
  const parser = new SSEParser();
  const events = parser.push(': keepalive\ndata: line one\ndata: line two\n\n');
  assert.deepEqual(events, [{ event: undefined, data: 'line one\nline two' }]);
});

test('ignores blocks without data and [DONE] is preserved for the caller', () => {
  const parser = new SSEParser();
  assert.deepEqual(parser.push(': ping\n\n'), []);
  assert.deepEqual(parser.push('data: [DONE]\n\n'), [{ event: undefined, data: '[DONE]' }]);
});

test('flush returns a trailing event without a delimiter', () => {
  const parser = new SSEParser();
  assert.deepEqual(parser.push('data: tail'), []);
  assert.deepEqual(parser.flush(), [{ event: undefined, data: 'tail' }]);
  assert.deepEqual(parser.flush(), []);
});

test('decoder reconstructs multi-byte UTF-8 split across chunks', () => {
  const decode = decodeChunkFactory();
  const bytes = new TextEncoder().encode('{"text":"héllo ✓"}');
  const splitAt = bytes.indexOf(0xc3) + 1; // split inside "é"
  const first = decode(bytes.slice(0, splitAt));
  const second = decode(bytes.slice(splitAt));
  assert.equal(first + second, '{"text":"héllo ✓"}');
});
