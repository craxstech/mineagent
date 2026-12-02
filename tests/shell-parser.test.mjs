import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseShell } from '../src/lib/terminal/shell-parser.ts';

test('parses a pipeline and output redirect', () => {
  assert.deepEqual(parseShell('echo hi | grep h > out.txt'), [
    {
      pipeline: [
        { argv: ['echo', 'hi'] },
        { argv: ['grep', 'h'], redirect: { path: 'out.txt', append: false } },
      ],
      operatorAfter: null,
    },
  ]);
});

test('parses logical chains and append redirects', () => {
  assert.deepEqual(parseShell('echo a && echo b >> log.txt || echo c'), [
    { pipeline: [{ argv: ['echo', 'a'] }], operatorAfter: '&&' },
    {
      pipeline: [{ argv: ['echo', 'b'], redirect: { path: 'log.txt', append: true } }],
      operatorAfter: '||',
    },
    { pipeline: [{ argv: ['echo', 'c'] }], operatorAfter: null },
  ]);
});

test('keeps quoted operators as literal text', () => {
  assert.deepEqual(parseShell('echo "a | b" \'c > d\''), [
    { pipeline: [{ argv: ['echo', 'a | b', 'c > d'] }], operatorAfter: null },
  ]);
});

test('rejects trailing pipes and logical operators', () => {
  assert.throws(() => parseShell('echo a |'), /Missing command after \|/);
  assert.throws(() => parseShell('echo a &&'), /Missing command after &&/);
  assert.throws(() => parseShell('echo a ||'), /Missing command after \|\|/);
});

test('allows a trailing semicolon', () => {
  assert.deepEqual(parseShell('echo a ;'), [
    { pipeline: [{ argv: ['echo', 'a'] }], operatorAfter: null },
  ]);
});

test('rejects empty pipe segments', () => {
  assert.throws(() => parseShell('a | | b'), /Empty pipe segment/);
});

test('rejects unsupported shell features explicitly', () => {
  assert.throws(() => parseShell('echo $HOME'), /Variable expansion/);
  assert.throws(() => parseShell('echo `whoami`'), /Command substitution/);
  assert.throws(() => parseShell('cat < file'), /Input redirection/);
  assert.throws(() => parseShell('sleep 1 &'), /Background jobs/);
  assert.throws(() => parseShell('echo 2> err'), /File-descriptor redirection/);
  assert.throws(() => parseShell('echo "unclosed'), /Unclosed double quote/);
});

test('keeps 2 as an argument when separated from the redirect', () => {
  assert.deepEqual(parseShell('echo 2 > out.txt'), [
    {
      pipeline: [{ argv: ['echo', '2'], redirect: { path: 'out.txt', append: false } }],
      operatorAfter: null,
    },
  ]);
});
