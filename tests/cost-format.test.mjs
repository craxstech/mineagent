import test from 'node:test';
import assert from 'node:assert/strict';

import { emptyUsage, estimateCost, estimateTokens, mergeUsage } from '../src/utils/cost.ts';
import {
  clamp,
  formatBytes,
  formatCost,
  formatDuration,
  formatPercent,
  formatTokens,
  pluralize,
  titleFromPrompt,
  truncate,
} from '../src/utils/format.ts';

test('estimateTokens approximates four characters per token', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens('abcd'), 1);
  assert.equal(estimateTokens('abcde'), 2);
  assert.equal(estimateTokens('a'.repeat(4000)), 1000);
});

test('estimateCost uses per-million pricing', () => {
  const model = { inputPrice: 3, outputPrice: 15 };
  assert.equal(estimateCost(model, 1_000_000, 0), 3);
  assert.equal(estimateCost(model, 0, 1_000_000), 15);
  assert.equal(estimateCost(model, 500_000, 250_000), 1.5 + 3.75);
  assert.equal(estimateCost(undefined, 1000, 1000), 0);
  assert.equal(estimateCost({}, 1000, 1000), 0);
});

test('mergeUsage sums every field', () => {
  const merged = mergeUsage(
    { promptTokens: 10, completionTokens: 5, totalTokens: 15, costUsd: 0.001, latencyMs: 100 },
    { promptTokens: 20, completionTokens: 7, totalTokens: 27, costUsd: 0.002, latencyMs: 50 },
  );
  assert.deepEqual(merged, {
    promptTokens: 30,
    completionTokens: 12,
    totalTokens: 42,
    costUsd: 0.003,
    latencyMs: 150,
  });
  assert.deepEqual(emptyUsage(), {
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    latencyMs: 0,
  });
});

test('formatBytes handles zero, units and precision', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(-5), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(10 * 1024), '10 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
});

test('formatTokens abbreviates thousands and millions', () => {
  assert.equal(formatTokens(0), '0');
  assert.equal(formatTokens(999), '999');
  assert.equal(formatTokens(1500), '1.5k');
  assert.equal(formatTokens(12_345), '12k');
  assert.equal(formatTokens(2_500_000), '2.5M');
});

test('formatCost scales decimal places', () => {
  assert.equal(formatCost(0), '$0.0000');
  assert.equal(formatCost(0.0001), '$0.0001');
  assert.equal(formatCost(0.5), '$0.500');
  assert.equal(formatCost(2.5), '$2.50');
});

test('formatDuration renders ms, seconds and minutes', () => {
  assert.equal(formatDuration(0), '0ms');
  assert.equal(formatDuration(500), '500ms');
  assert.equal(formatDuration(1500), '1.5s');
  assert.equal(formatDuration(15_000), '15s');
  assert.equal(formatDuration(65_000), '1m 5s');
});

test('formatPercent clamps to 100 and guards division by zero', () => {
  assert.equal(formatPercent(1, 0), '0%');
  assert.equal(formatPercent(1, 4), '25%');
  assert.equal(formatPercent(9, 4), '100%');
});

test('truncate adds an ellipsis only when needed', () => {
  assert.equal(truncate('short', 10), 'short');
  assert.equal(truncate('abcdef', 4), 'abc…');
  assert.equal(truncate('abcdef', 1), '…');
});

test('titleFromPrompt collapses whitespace and limits length', () => {
  assert.equal(titleFromPrompt('  hello   world  '), 'hello world');
  assert.equal(titleFromPrompt('   '), 'New session');
  assert.ok(titleFromPrompt('x'.repeat(100)).length <= 52);
});

test('pluralize and clamp behave predictably', () => {
  assert.equal(pluralize(1, 'file'), 'file');
  assert.equal(pluralize(2, 'file'), 'files');
  assert.equal(pluralize(2, 'match', 'matches'), 'matches');
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});
