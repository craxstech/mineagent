import type { ModelInfo, UsageStats } from '@/types';

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Approximation for provider APIs that omit usage. English/code average ~4 chars/token.
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateCost(
  model: Pick<ModelInfo, 'inputPrice' | 'outputPrice'> | undefined,
  promptTokens: number,
  completionTokens: number,
): number {
  if (!model) return 0;
  const input = model.inputPrice ?? 0;
  const output = model.outputPrice ?? 0;
  return (promptTokens / 1_000_000) * input + (completionTokens / 1_000_000) * output;
}

export function mergeUsage(target: UsageStats, next: UsageStats): UsageStats {
  return {
    promptTokens: target.promptTokens + next.promptTokens,
    completionTokens: target.completionTokens + next.completionTokens,
    totalTokens: target.totalTokens + next.totalTokens,
    costUsd: target.costUsd + next.costUsd,
    latencyMs: target.latencyMs + next.latencyMs,
  };
}

export function emptyUsage(): UsageStats {
  return { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0, latencyMs: 0 };
}
