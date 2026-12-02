import type {
  ChatCompletionRequest,
  ModelInfo,
  ModelParameters,
  ProviderConfig,
  ProviderId,
  ProviderTestResult,
  SSEChunk,
  ToolCall,
  UsageStats,
} from '@/types';
import { estimateCost, estimateTokens } from '@/utils/cost';
import { ProviderError, isAbortError, toProviderError } from './errors';
import { SSEParser, decodeChunkFactory } from './sse';

const DEFAULT_TIMEOUT_MS = 45_000;
const MODELS_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 3;

// Token bucket rate limiter: ~33 requests per second (30-35 RPS range)
const RATE_LIMIT_RPS = 33;
const RATE_LIMIT_BURST = 35;
let rateTokens = RATE_LIMIT_BURST;
let lastRefill = Date.now();

function refillRateTokens(): void {
  const now = Date.now();
  const elapsed = (now - lastRefill) / 1000;
  rateTokens = Math.min(RATE_LIMIT_BURST, rateTokens + elapsed * RATE_LIMIT_RPS);
  lastRefill = now;
}

async function acquireRateToken(): Promise<void> {
  refillRateTokens();
  if (rateTokens >= 1) {
    rateTokens -= 1;
    return;
  }
  // Wait for next token
  const waitMs = ((1 - rateTokens) / RATE_LIMIT_RPS) * 1000;
  await new Promise((resolve) => setTimeout(resolve, Math.ceil(waitMs)));
  refillRateTokens();
  rateTokens = Math.max(0, rateTokens - 1);
}

export interface ChatStreamOptions {
  config: ProviderConfig;
  model: string;
  messages: ChatCompletionRequest['messages'];
  tools?: ChatCompletionRequest['tools'];
  parameters: ModelParameters;
  pricing?: Pick<ModelInfo, 'inputPrice' | 'outputPrice'>;
  signal?: AbortSignal;
  onDelta?: (delta: string) => void;
  onToolCallDelta?: (delta: { index: number; id?: string; name?: string; arguments?: string }) => void;
  onUsage?: (usage: UsageStats) => void;
}

export interface ChatStreamResult {
  content: string;
  toolCalls: ToolCall[];
  usage: UsageStats;
  finishReason: string | null;
  model: string;
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}${path}`;
}

function buildHeaders(config: ProviderConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }
  if (config.id === 'openrouter') {
    headers['HTTP-Referer'] = 'https://rajmachawal.app';
    headers['X-Title'] = 'Rajma Chawal';
  }
  return headers;
}

function supportsStreamUsage(id: ProviderId): boolean {
  return ['nvidia', 'openai', 'openrouter', 'groq', 'together', 'fireworks'].includes(id);
}

function usesMaxCompletionTokens(id: ProviderId, model: string): boolean {
  if (id !== 'openai') return false;
  return /^(o\d|gpt-5)/i.test(model);
}

/**
 * Reasoning effort is only sent to providers and models that document it.
 * Sending it to a plain chat model makes some gateways reject the request.
 */
function supportsReasoningEffort(id: ProviderId, model: string): boolean {
  if (!['openai', 'openrouter', 'groq', 'nvidia', 'fireworks'].includes(id)) return false;
  return /(^o[1-9]|gpt-5|gpt-oss|deepseek-r1|reasoning|qwq)/i.test(model);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function responseToError(response: Response): Promise<ProviderError> {
  let message = `HTTP ${response.status}`;
  try {
    const text = await response.text();
    if (text) {
      message = text.slice(0, 600);
      try {
        const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
        if (typeof parsed.error === 'string') message = parsed.error;
        else if (parsed.error && typeof parsed.error === 'object' && parsed.error.message) {
          message = parsed.error.message;
        } else if (parsed.message) {
          message = parsed.message;
        }
      } catch {
        // keep raw text
      }
    }
  } catch {
    // keep status message
  }

  const retryAfterHeader = response.headers.get('retry-after');
  const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : undefined;

  if (response.status === 401 || response.status === 403) {
    return new ProviderError(message, { code: 'auth', status: response.status });
  }
  if (response.status === 429) {
    return new ProviderError(message, {
      code: 'rate_limit',
      status: 429,
      retryable: true,
      retryAfterMs: Number.isFinite(retryAfterMs) ? retryAfterMs : undefined,
    });
  }
  if (response.status >= 500) {
    return new ProviderError(message, { code: 'server', status: response.status, retryable: true });
  }
  return new ProviderError(message, { code: 'invalid_request', status: response.status });
}

interface AccumulatedToolCall {
  id?: string;
  name?: string;
  arguments: string;
}

function parseToolCalls(accumulated: Map<number, AccumulatedToolCall>): ToolCall[] {
  return [...accumulated.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, call]) => {
      let args: Record<string, unknown> = {};
      if (call.arguments.trim()) {
        try {
          const parsed: unknown = JSON.parse(call.arguments);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            args = parsed as Record<string, unknown>;
          } else {
            args = { __raw: call.arguments };
          }
        } catch {
          args = { __raw: call.arguments };
        }
      }
      return {
        id: call.id ?? `call_${index}_${Date.now().toString(36)}`,
        name: call.name ?? 'unknown_tool',
        arguments: args,
      };
    });
}

function estimateUsage(
  messages: ChatCompletionRequest['messages'],
  content: string,
  reported: SSEChunk['usage'],
  pricing: ChatStreamOptions['pricing'],
  latencyMs: number,
): UsageStats {
  const promptTokens = reported?.prompt_tokens ?? estimateTokens(JSON.stringify(messages));
  const completionTokens = reported?.completion_tokens ?? estimateTokens(content);
  const totalTokens = reported?.total_tokens ?? promptTokens + completionTokens;
  return {
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd: estimateCost(pricing, promptTokens, completionTokens),
    latencyMs,
  };
}

async function readJsonCompletion(
  response: Response,
  options: ChatStreamOptions,
  startedAt: number,
  accumulated: Map<number, AccumulatedToolCall>,
): Promise<ChatStreamResult> {
  const json = (await response.json()) as {
    model?: string;
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }>;
      };
      finish_reason?: string | null;
    }>;
    usage?: SSEChunk['usage'];
  };
  const choice = json.choices?.[0];
  const message = choice?.message;
  const content = message?.content ?? '';
  if (content) options.onDelta?.(content);
  for (const [index, call] of (message?.tool_calls ?? []).entries()) {
    accumulated.set(index, {
      id: call.id,
      name: call.function?.name,
      arguments: call.function?.arguments ?? '',
    });
  }
  const usage = estimateUsage(options.messages, content, json.usage, options.pricing, Date.now() - startedAt);
  options.onUsage?.(usage);
  return {
    content,
    toolCalls: parseToolCalls(accumulated),
    usage,
    finishReason: choice?.finish_reason ?? null,
    model: json.model ?? options.model,
  };
}

async function readStream(
  response: Response,
  options: ChatStreamOptions,
  startedAt: number,
  accumulated: Map<number, AccumulatedToolCall>,
  onProduced: () => void,
): Promise<ChatStreamResult> {
  const parser = new SSEParser();
  const decode = decodeChunkFactory();
  let content = '';
  let finishReason: string | null = null;
  let reportedUsage: SSEChunk['usage'];
  let responseModel = options.model;

  const handleEvent = (data: string): boolean => {
    const trimmed = data.trim();
    if (!trimmed) return false;
    if (trimmed === '[DONE]') return true;
    let chunk: SSEChunk;
    try {
      chunk = JSON.parse(trimmed) as SSEChunk;
    } catch {
      return false;
    }
    if (chunk.error?.message) {
      throw new ProviderError(chunk.error.message, { code: 'server', retryable: false });
    }
    if (chunk.model) responseModel = chunk.model;
    if (chunk.usage) reportedUsage = chunk.usage;
    const choice = chunk.choices?.[0];
    if (!choice) return false;
    if (choice.finish_reason) finishReason = choice.finish_reason;
    const delta = choice.delta;
    if (!delta) return false;
    if (typeof delta.content === 'string' && delta.content.length > 0) {
      content += delta.content;
      onProduced();
      options.onDelta?.(delta.content);
    }
    for (const toolDelta of delta.tool_calls ?? []) {
      onProduced();
      const index = toolDelta.index ?? 0;
      const current = accumulated.get(index) ?? { arguments: '' };
      if (toolDelta.id) current.id = toolDelta.id;
      if (toolDelta.function?.name) current.name = toolDelta.function.name;
      if (toolDelta.function?.arguments) current.arguments += toolDelta.function.arguments;
      accumulated.set(index, current);
      options.onToolCallDelta?.({
        index,
        id: toolDelta.id,
        name: toolDelta.function?.name,
        arguments: toolDelta.function?.arguments,
      });
    }
    return false;
  };

  const body = response.body;
  if (!body) {
    const text = await response.text();
    const events = parser.push(text);
    for (const event of events) {
      if (handleEvent(event.data)) break;
    }
  } else {
    const reader = body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (options.signal?.aborted) {
          throw new ProviderError('Generation stopped.', { code: 'aborted' });
        }
        const text = decode(value);
        for (const event of parser.push(text)) {
          if (handleEvent(event.data)) {
            await reader.cancel().catch(() => undefined);
            break;
          }
        }
      }
      for (const event of parser.flush()) {
        if (handleEvent(event.data)) break;
      }
    } finally {
      reader.releaseLock();
    }
  }

  const usage = estimateUsage(options.messages, content, reportedUsage, options.pricing, Date.now() - startedAt);
  options.onUsage?.(usage);
  return {
    content,
    toolCalls: parseToolCalls(accumulated),
    usage,
    finishReason,
    model: responseModel,
  };
}

export async function streamChatCompletion(options: ChatStreamOptions): Promise<ChatStreamResult> {
  const { config, model, messages, tools, parameters, signal } = options;
  if (!config.baseUrl.trim()) {
    throw new ProviderError('Base URL is not configured.', { code: 'invalid_request' });
  }
  if (config.name.toLowerCase().includes('openai') && !config.apiKey.trim() && config.id !== 'ollama') {
    // Only a hint: custom OpenAI-compatible endpoints may be keyless, so this is not enforced.
  }

  const body: Record<string, unknown> = {
    model,
    messages,
    stream: true,
    temperature: parameters.temperature,
    top_p: parameters.topP,
  };
  if (usesMaxCompletionTokens(config.id, model)) {
    body.max_completion_tokens = parameters.maxTokens;
  } else {
    body.max_tokens = parameters.maxTokens;
  }
  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }
  if (supportsReasoningEffort(config.id, model)) {
    body.reasoning_effort = parameters.reasoningBudget;
  }
  if (supportsStreamUsage(config.id)) {
    body.stream_options = { include_usage: true };
  }

  const startedAt = Date.now();
  let attempts = 0;

  for (;;) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    const abortFromCaller = (): void => controller.abort();
    signal?.addEventListener('abort', abortFromCaller);
    let produced = false;
    try {
      await acquireRateToken();
      const response = await fetch(joinUrl(config.baseUrl, '/chat/completions'), {
        method: 'POST',
        headers: buildHeaders(config),
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw await responseToError(response);
      }
      const contentType = response.headers.get('content-type') ?? '';
      const accumulated = new Map<number, AccumulatedToolCall>();
      if (contentType.includes('application/json')) {
        return await readJsonCompletion(response, options, startedAt, accumulated);
      }
      return await readStream(response, options, startedAt, accumulated, () => {
        produced = true;
      });
    } catch (error) {
      const normalized = isAbortError(error) && signal?.aborted
        ? new ProviderError('Generation stopped.', { code: 'aborted' })
        : toProviderError(error);
      if (normalized.code === 'aborted') throw normalized;
      if (produced || !normalized.retryable || attempts >= MAX_RETRIES) throw normalized;
      attempts += 1;
      const backoff = normalized.retryAfterMs ?? 500 * Math.pow(2, attempts) + Math.random() * 250;
      await delay(Math.min(backoff, 15_000));
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abortFromCaller);
    }
  }
}

export async function listModels(
  config: ProviderConfig,
  signal?: AbortSignal,
): Promise<ModelInfo[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MODELS_TIMEOUT_MS);
  const abortFromCaller = (): void => controller.abort();
  signal?.addEventListener('abort', abortFromCaller);
  try {
    await acquireRateToken();
    const response = await fetch(joinUrl(config.baseUrl, '/models'), {
      method: 'GET',
      headers: buildHeaders(config),
      signal: controller.signal,
    });
    if (!response.ok) throw await responseToError(response);
    const json = (await response.json()) as {
      data?: Array<{ id?: string; name?: string; context_length?: number; context_window?: number }>;
      models?: Array<{ name?: string; model?: string }>;
    };
    const entries = json.data ?? [];
    const models: ModelInfo[] = entries
      .filter((entry) => typeof entry.id === 'string' && entry.id.length > 0)
      .map((entry) => ({
        id: entry.id as string,
        name: entry.name ?? (entry.id as string),
        contextLength: entry.context_length ?? entry.context_window ?? 0,
        providerId: config.id,
        tags: [],
      }));
    if (models.length === 0 && Array.isArray(json.models)) {
      for (const entry of json.models) {
        const id = entry.model ?? entry.name;
        if (id) {
          models.push({ id, name: entry.name ?? id, contextLength: 0, providerId: config.id, tags: [] });
        }
      }
    }
    return models;
  } catch (error) {
    if (isAbortError(error)) {
      throw new ProviderError('Model request timed out.', { code: 'network' });
    }
    throw toProviderError(error);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}

export async function testConnection(config: ProviderConfig): Promise<ProviderTestResult> {
  const startedAt = Date.now();
  try {
    const models = await listModels(config);
    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      modelCount: models.length,
      message: `Connected · ${models.length} models available`,
    };
  } catch (error) {
    const normalized = toProviderError(error);
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      modelCount: 0,
      message: normalized.code === 'auth'
        ? 'Authentication failed. Verify the API key.'
        : normalized.message,
    };
  }
}
