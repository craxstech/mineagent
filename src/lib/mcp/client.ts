import type { McpServerConfig } from '@/types';

export interface McpProbeResult {
  ok: boolean;
  latencyMs: number;
  serverName?: string;
  protocolVersion?: string;
  tools: string[];
  message: string;
}

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: number | string | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string };
}

function parseSseJson(text: string): JsonRpcResponse[] {
  const messages: JsonRpcResponse[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim());
    if (dataLines.length === 0) continue;
    const payload = dataLines.join('\n');
    try {
      messages.push(JSON.parse(payload) as JsonRpcResponse);
    } catch {
      // Ignore non-JSON SSE comments/heartbeats.
    }
  }
  return messages;
}

async function parseResponse(response: Response): Promise<JsonRpcResponse[]> {
  const contentType = response.headers.get('content-type') ?? '';
  const text = await response.text();
  if (contentType.includes('text/event-stream')) return parseSseJson(text);
  try {
    return [JSON.parse(text) as JsonRpcResponse];
  } catch {
    return [];
  }
}

async function rpc(
  url: string,
  body: Record<string, unknown>,
  sessionId: string | null,
  key: string | undefined,
  signal: AbortSignal,
): Promise<{ messages: JsonRpcResponse[]; sessionId: string | null }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    throw new Error(`MCP endpoint returned HTTP ${response.status}`);
  }
  const nextSession = response.headers.get('mcp-session-id') ?? sessionId;
  return { messages: await parseResponse(response), sessionId: nextSession };
}

function extractTools(messages: JsonRpcResponse[]): string[] {
  for (const message of messages) {
    const tools = message.result?.tools;
    if (Array.isArray(tools)) {
      return tools
        .map((tool) => (tool && typeof tool === 'object' ? (tool as { name?: unknown }).name : undefined))
        .filter((name): name is string => typeof name === 'string');
    }
  }
  return [];
}

export async function probeMcpServer(
  server: McpServerConfig,
  apiKey?: string,
): Promise<McpProbeResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    if (!/^https?:\/\//i.test(server.url)) {
      return {
        ok: false,
        latencyMs: 0,
        tools: [],
        message: 'MCP URL must start with http:// or https://.',
      };
    }
    const init = await rpc(
      server.url,
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'rajma-chawal', version: '1.0.0' },
        },
      },
      null,
      apiKey,
      controller.signal,
    );
    const initResult = init.messages.find((message) => message.id === 1)?.result;
    const errorMessage = init.messages.find((message) => message.error)?.error?.message;
    if (errorMessage) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        tools: [],
        message: errorMessage,
      };
    }
    if (!initResult) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        tools: [],
        message: 'Endpoint responded but did not return a JSON-RPC initialize result.',
      };
    }

    await rpc(
      server.url,
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      init.sessionId,
      apiKey,
      controller.signal,
    ).catch(() => undefined);

    const listed = await rpc(
      server.url,
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      init.sessionId,
      apiKey,
      controller.signal,
    );
    const tools = extractTools(listed.messages);
    const serverInfo = initResult.serverInfo as { name?: string; version?: string } | undefined;
    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      serverName: serverInfo?.name ?? server.name,
      protocolVersion:
        typeof initResult.protocolVersion === 'string' ? initResult.protocolVersion : undefined,
      tools,
      message: `Connected · ${tools.length} tool${tools.length === 1 ? '' : 's'} discovered`,
    };
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'AbortError'
        ? 'MCP probe timed out.'
        : error instanceof Error
          ? error.message
          : 'MCP probe failed.';
    return { ok: false, latencyMs: Date.now() - startedAt, tools: [], message };
  } finally {
    clearTimeout(timeout);
  }
}
