import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applySelectedHunks,
  createUnifiedDiff,
  summarizeDiff,
} from '../src/utils/diff.ts';

const BEFORE = [
  'function add(a, b) {',
  '  return a + b;',
  '}',
  '',
  'const first = add(1, 2);',
  'const second = add(3, 4);',
  'const third = add(5, 6);',
  'const fourth = add(7, 8);',
  'const fifth = add(9, 10);',
  'const sixth = add(11, 12);',
  'const seventh = add(13, 14);',
  'const eighth = add(15, 16);',
  'const ninth = add(17, 18);',
  'const tenth = add(19, 20);',
  '',
  'module.exports = { add };',
].join('\n');

const AFTER = BEFORE
  .replace('  return a + b;', '  return a + b; // sum')
  .replace('const tenth = add(19, 20);', 'const tenth = add(19, 20);\nconst eleventh = add(21, 22);');

test('identical text produces no hunks', () => {
  const diff = createUnifiedDiff('math.js', BEFORE, BEFORE);
  assert.equal(diff.additions, 0);
  assert.equal(diff.deletions, 0);
  assert.deepEqual(diff.hunks, []);
  assert.equal(summarizeDiff(diff), 'math.js +0 -0');
});

test('createUnifiedDiff counts changes and produces separate hunks', () => {
  const diff = createUnifiedDiff('math.js', BEFORE, AFTER);
  assert.equal(diff.additions, 2);
  assert.equal(diff.deletions, 1);
  assert.equal(diff.hunks.length, 2);

  const headers = diff.hunks.map((hunk) => hunk.header);
  assert.match(headers[0], /^@@ -\d+,\d+ \+\d+,\d+ @@$/);
  assert.match(headers[1], /^@@ -\d+,\d+ \+\d+,\d+ @@$/);
});

test('applySelectedHunks applies only the selected hunk', () => {
  const diff = createUnifiedDiff('math.js', BEFORE, AFTER);
  const onlyFirst = applySelectedHunks(BEFORE, diff, [0]);
  assert.match(onlyFirst, /return a \+ b; \/\/ sum/);
  assert.doesNotMatch(onlyFirst, /eleventh/);
  assert.match(onlyFirst, /const tenth = add\(19, 20\);/);

  const onlySecond = applySelectedHunks(BEFORE, diff, [1]);
  assert.doesNotMatch(onlySecond, /\/\/ sum/);
  assert.match(onlySecond, /const eleventh = add\(21, 22\);/);
});

test('applySelectedHunks applies every selected hunk and matches the target', () => {
  const diff = createUnifiedDiff('math.js', BEFORE, AFTER);
  const result = applySelectedHunks(BEFORE, diff, [0, 1]);
  assert.equal(result, AFTER);
});

test('applySelectedHunks with no selection returns the original text', () => {
  const diff = createUnifiedDiff('math.js', BEFORE, AFTER);
  assert.equal(applySelectedHunks(BEFORE, diff, []), BEFORE);
});

test('CRLF input is normalized when diffing and applying', () => {
  const before = 'a\r\nb\r\nc\r\n';
  const after = 'a\r\nB\r\nc\r\n';
  const diff = createUnifiedDiff('file.txt', before, after);
  assert.equal(diff.additions, 1);
  assert.equal(diff.deletions, 1);
  assert.equal(applySelectedHunks(before, diff, [0]), 'a\nB\nc\n');
});

test('empty file to content is handled', () => {
  const diff = createUnifiedDiff('new.txt', '', 'hello\nworld');
  assert.equal(diff.additions, 2);
  assert.equal(diff.deletions, 0);
  assert.equal(applySelectedHunks('', diff, [0]), 'hello\nworld');
});

test('content to empty file is handled', () => {
  const diff = createUnifiedDiff('gone.txt', 'hello\nworld', '');
  assert.equal(diff.additions, 0);
  assert.equal(diff.deletions, 2);
  assert.equal(applySelectedHunks('hello\nworld', diff, [0]), '');
});
