import type {
  AgentMode,
  ChatMessage,
  Checkpoint,
  ModelInfo,
  ToolCall,
  ToolExecution,
  UsageStats,
} from '@/types';
import { streamChatCompletion } from '@/lib/provider/client';
import { describeProviderError, isAbortError } from '@/lib/provider/errors';
import { buildSystemPrompt, parsePlanFromText } from '@/lib/agent/prompts';
import {
  TOOL_BY_NAME,
  decidePermission,
  toolSchemas,
  type ToolSpec,
} from '@/lib/agent/tools';
import {
  getWorkspaceInfo,
  listWorkspace,
  readProjectInstructions,
  readWorkspaceFile,
} from '@/lib/storage/workspace';
import { insertCheckpoint, updateSessionMeta, deleteMessagesFrom } from '@/lib/storage/db';
import { useChatStore } from '@/stores/chatStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { toolLabel } from '@/constants/tools';
import { emptyUsage, estimateTokens } from '@/utils/cost';
import { uid } from '@/utils/id';
import { titleFromPrompt } from '@/utils/format';

const EFFORT_TOOL_ROUNDS: Record<'low' | 'medium' | 'high', number> = {
  low: 3,
  medium: 6,
  high: 12,
};
const READ_ONLY_TOOLS = new Set(['list_files', 'read_file', 'search_files']);
const PLAN_TOOLS = new Set([...READ_ONLY_TOOLS, 'update_plan']);
const autoApprovedPermissions = new Set<string>();
let activeController: AbortController | null = null;

function addUsage(target: UsageStats, next: UsageStats): UsageStats {
  return {
    promptTokens: target.promptTokens + next.promptTokens,
    completionTokens: target.completionTokens + next.completionTokens,
    totalTokens: target.totalTokens + next.totalTokens,
    costUsd: target.costUsd + next.costUsd,
    latencyMs: target.latencyMs + next.latencyMs,
  };
}

function toApiMessages(messages: ChatMessage[]): Array<{
  role: string;
  content: string | null;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
}> {
  return messages.map((message) => {
    if (message.role === 'tool') {
      return {
        role: 'tool',
        content: message.content,
        tool_call_id: message.toolCallId ?? '',
      };
    }
    if (message.role === 'assistant' && message.toolCalls && message.toolCalls.length > 0) {
      return {
        role: 'assistant',
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: 'function' as const,
          function: { name: call.name, arguments: JSON.stringify(call.arguments) },
        })),
      };
    }
    return { role: message.role, content: message.content };
  });
}

function trimHistory(messages: ChatMessage[], contextLength: number): ChatMessage[] {
  const budget = Math.max(8_000, Math.floor((contextLength || 32_000) * 0.75));
  let total = 0;
  const kept: ChatMessage[] = [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message) continue;
    const cost = estimateTokens(message.content) + 24;
    if (kept.length >= 40 || (total + cost > budget && kept.length >= 4)) break;
    total += cost;
    kept.unshift(message);
  }

  // Never send a partial tool-call group: every assistant tool_call must have
  // its matching tool result, and every tool result must have its call.
  const toolIds = new Set(
    kept
      .filter((message) => message.role === 'tool' && message.toolCallId)
      .map((message) => message.toolCallId as string),
  );
  const cleaned = kept.filter((message) => {
    if (message.role === 'tool') {
      return kept.some(
        (candidate) =>
          candidate.role === 'assistant' &&
          (candidate.toolCalls ?? []).some((call) => call.id === message.toolCallId),
      );
    }
    if (message.role === 'assistant' && message.toolCalls && message.toolCalls.length > 0) {
      return message.toolCalls.every((call) => toolIds.has(call.id));
    }
    return true;
  });
  while (cleaned.length > 0 && cleaned[0]?.role === 'tool') cleaned.shift();
  return cleaned;
}

function resolveModelInfo(modelId: string): ModelInfo {
  const state = useSettingsStore.getState();
  const models = state.models[state.settings.providerId] ?? [];
  return (
    models.find((model) => model.id === modelId) ?? {
      id: modelId,
      name: modelId,
      contextLength: 32_000,
      providerId: state.settings.providerId,
      tags: [],
    }
  );
}

function summarizeArguments(args: Record<string, unknown>): string {
  const entries = Object.entries(args).slice(0, 4);
  return entries
    .map(([key, value]) => {
      const raw = typeof value === 'string' ? value : JSON.stringify(value);
      const short = raw.length > 90 ? `${raw.slice(0, 87)}…` : raw;
      return `${key}: ${short}`;
    })
    .join(' · ');
}

function createToolMessage(sessionId: string, toolCall: ToolCall, content: string): ChatMessage {
  return {
    id: uid('msg'),
    sessionId,
    role: 'tool',
    content,
    createdAt: Date.now(),
    toolCallId: toolCall.id,
  };
}

export function stopGeneration(): void {
  activeController?.abort();
  const state = useChatStore.getState();
  if (state.pendingApproval) state.resolveApproval('deny');
  state.finishStreaming();
}

async function executeTool(
  toolCall: ToolCall,
  spec: ToolSpec,
  sessionId: string,
  signal: AbortSignal,
): Promise<{ execution: ToolExecution; messageContent: string }> {
  const chat = useChatStore.getState();
  const settingsState = useSettingsStore.getState();
  const execution: ToolExecution = {
    id: uid('tool'),
    sessionId,
    toolCallId: toolCall.id,
    name: toolCall.name,
    argsText: JSON.stringify(toolCall.arguments, null, 2),
    output: '',
    status: 'running',
    durationMs: 0,
    createdAt: Date.now(),
  };
  chat.addToolExecution(execution);
  const startedAt = Date.now();
  try {
    const result = await spec.execute(toolCall.arguments, {
      sessionId,
      settings: settingsState.settings,
      signal,
      onProgress: (text) => {
        useChatStore.getState().patchToolExecution(execution.id, { output: text });
      },
    });
    const durationMs = Date.now() - startedAt;
    useChatStore.getState().patchToolExecution(execution.id, {
      status: 'success',
      output: result.output,
      durationMs,
    });
    if (result.proposed) {
      useChatStore.getState().setPendingDiff(result.proposed);
    }
    if (result.todos) {
      useChatStore.getState().setTodos(result.todos);
    }
    if (result.plan) {
      useChatStore.getState().setPlan(result.plan);
    }
    if (toolCall.name === 'save_checkpoint') {
      const label = typeof toolCall.arguments.label === 'string' ? toolCall.arguments.label : 'Checkpoint';
      const entries = await listWorkspace('', true, 400);
      const checkpoint: Checkpoint = {
        id: uid('chk'),
        sessionId,
        label,
        createdAt: Date.now(),
        snapshot: JSON.stringify({ files: entries.map((entry) => entry.path), createdAt: Date.now() }),
      };
      await insertCheckpoint(checkpoint);
    }
    return {
      execution: { ...execution, status: 'success', output: result.output, durationMs },
      messageContent: result.output,
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const message = error instanceof Error ? error.message : 'Tool failed.';
    useChatStore.getState().patchToolExecution(execution.id, {
      status: 'error',
      output: message,
      error: message,
      durationMs,
    });
    return {
      execution: { ...execution, status: 'error', output: message, error: message, durationMs },
      messageContent: `ERROR: ${message}`,
    };
  }
}

async function ensureSession(): Promise<string> {
  const chat = useChatStore.getState();
  if (chat.activeSessionId) return chat.activeSessionId;
  return chat.createSession();
}

async function runTurn(
  prompt: string,
  mode: AgentMode,
  appendUser: boolean,
  attachments: string[] = [],
): Promise<void> {
  const chat = useChatStore.getState();
  const settingsState = useSettingsStore.getState();
  const sessionId = await ensureSession();
  const settings = settingsState.settings;
  const config = settingsState.providers[settings.providerId];
  const modelId = settings.modelId;
  const modelInfo = resolveModelInfo(modelId);

  if (!config) {
    useChatStore.getState().setStreamError('Provider is not configured. Open Provider setup.');
    return;
  }
  if (!config.apiKey.trim() && config.id !== 'ollama' && config.id !== 'custom') {
    useChatStore.getState().setStreamError(
      `${config.name} needs an API key. Open Settings → Provider & model to add one.`,
    );
    return;
  }
  if (!modelId) {
    useChatStore.getState().setStreamError('Select a model before sending a message.');
    return;
  }

  // "Always allow" approvals are scoped to a single agent turn, never persisted.
  autoApprovedPermissions.clear();

  if (appendUser) {
    const userMessage: ChatMessage = {
      id: uid('msg'),
      sessionId,
      role: 'user',
      content: prompt,
      createdAt: Date.now(),
      modelId,
      attachments: attachments.length > 0 ? attachments : undefined,
    };
    useChatStore.getState().addMessage(userMessage);
    const activeSession = useChatStore.getState().sessions.find((session) => session.id === sessionId);
    if (activeSession && (activeSession.title === 'New session' || activeSession.title === 'Untitled')) {
      await useChatStore.getState().renameSession(sessionId, titleFromPrompt(prompt));
    }
  }

  const controller = new AbortController();
  activeController = controller;
  let turnUsage = emptyUsage();
  let rounds = 0;
  let streamed = '';
  let currentPartial = '';

  try {
    const [instructions, fileEntries, workspaceInfo] = await Promise.all([
      readProjectInstructions(),
      listWorkspace('', true, 120),
      getWorkspaceInfo(),
    ]);
    const attachmentContext =
      attachments.length > 0 ? await readAttachmentContext(attachments) : [];
    const attachmentSection =
      attachmentContext.length > 0
        ? `\n\n## Attached files\n${attachmentContext.join('\n\n').slice(0, 60_000)}`
        : '';
    const systemPrompt = buildSystemPrompt({
      mode,
      settings,
      workspaceInstructions: instructions,
      fileList: fileEntries
        .slice(0, 80)
        .map((entry) => `${entry.isDirectory ? 'dir ' : 'file'} ${entry.path}`),
      modelId,
    }) + attachmentSection;
    const fileSummary = `Workspace has ${workspaceInfo.files} files (${workspaceInfo.bytes} bytes).`;
    const systemMessageContent = `${systemPrompt}\n\n${fileSummary}`;
    const history = useChatStore.getState().messages;
    const trimmed = trimHistory(history, modelInfo.contextLength);
    const apiMessages: Array<{
      role: string;
      content: string | null;
      tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
      tool_call_id?: string;
    }> = [
      { role: 'system', content: systemMessageContent },
      ...toApiMessages(trimmed),
    ];

    let tools = undefined;
    if (mode === 'agent') tools = toolSchemas();
    else if (mode === 'ask') {
      tools = toolSchemas().filter((schema) => {
        const fn = schema.function as { name?: string } | undefined;
        return fn?.name ? READ_ONLY_TOOLS.has(fn.name) : false;
      });
    } else {
      tools = toolSchemas().filter((schema) => {
        const fn = schema.function as { name?: string } | undefined;
        return fn?.name ? PLAN_TOOLS.has(fn.name) : false;
      });
    }
    const maxToolRounds = EFFORT_TOOL_ROUNDS[settings.parameters.reasoningBudget];

    let currentResult = await runStreamingRound(apiMessages, tools, controller.signal);
    turnUsage = addUsage(turnUsage, currentResult.usage);
    streamed = currentResult.content;

    while (currentResult.toolCalls.length > 0 && rounds < maxToolRounds) {
      rounds += 1;
      const assistantMessage: ChatMessage = {
        id: uid('msg'),
        sessionId,
        role: 'assistant',
        content: currentResult.content,
        createdAt: Date.now(),
        modelId,
        toolCalls: currentResult.toolCalls,
        usage: currentResult.usage,
      };
      useChatStore.getState().addMessage(assistantMessage);

      const toolMessages: ChatMessage[] = [];
      for (const toolCall of currentResult.toolCalls) {
        if (controller.signal.aborted) break;
        const spec = TOOL_BY_NAME[toolCall.name];
        if (!spec) {
          const message = createToolMessage(
            sessionId,
            toolCall,
            `ERROR: Unknown tool "${toolCall.name}".`,
          );
          toolMessages.push(message);
          useChatStore.getState().addMessage(message);
          continue;
        }

        const decision = decidePermission(spec, useSettingsStore.getState().settings);
        let blockedReason: string | null = null;
        const allowedByMode =
          mode === 'agent' ||
          (mode === 'ask' && READ_ONLY_TOOLS.has(toolCall.name)) ||
          (mode === 'plan' && PLAN_TOOLS.has(toolCall.name));
        if (!allowedByMode) {
          blockedReason =
            mode === 'plan'
              ? 'Plan mode only allows read-only inspection and update_plan. Switch to Agent mode to execute changes.'
              : 'This tool is not available in Ask mode. Switch to Agent mode to modify the workspace.';
        } else if (decision.action === 'block') {
          blockedReason = decision.reason;
        } else if (decision.action === 'approval' && !autoApprovedPermissions.has(spec.permission)) {
          const approval = await useChatStore.getState().requestApproval({
            id: uid('appr'),
            sessionId,
            title: toolLabel(toolCall.name),
            description: `${decision.reason}\n${summarizeArguments(toolCall.arguments)}`,
            kind:
              spec.permission === 'command'
                ? 'command'
                : spec.permission === 'network'
                  ? 'network'
                  : 'write',
            command:
              toolCall.name === 'run_command' && typeof toolCall.arguments.command === 'string'
                ? toolCall.arguments.command
                : undefined,
            path: typeof toolCall.arguments.path === 'string' ? toolCall.arguments.path : undefined,
            destructive: toolCall.name === 'run_command' || toolCall.name === 'write_file',
          });
          if (approval === 'deny') {
            blockedReason = 'The user denied this tool call.';
          } else if (approval === 'always') {
            autoApprovedPermissions.add(spec.permission);
          }
        }

        if (blockedReason) {
          const denied: ToolExecution = {
            id: uid('tool'),
            sessionId,
            toolCallId: toolCall.id,
            name: toolCall.name,
            argsText: JSON.stringify(toolCall.arguments, null, 2),
            output: blockedReason,
            status: 'denied',
            durationMs: 0,
            createdAt: Date.now(),
          };
          useChatStore.getState().addToolExecution(denied);
          const message = createToolMessage(sessionId, toolCall, `DENIED: ${blockedReason}`);
          toolMessages.push(message);
          useChatStore.getState().addMessage(message);
          continue;
        }

        const { messageContent } = await executeTool(toolCall, spec, sessionId, controller.signal);
        const message = createToolMessage(sessionId, toolCall, messageContent);
        toolMessages.push(message);
        useChatStore.getState().addMessage(message);
      }

      if (controller.signal.aborted) break;

      const historyNow = useChatStore.getState().messages;
      const trimmedNow = trimHistory(historyNow, modelInfo.contextLength);
      const nextMessages: typeof apiMessages = [
        { role: 'system', content: `${systemPrompt}\n\n${fileSummary}` },
        ...toApiMessages(trimmedNow),
      ];
      currentResult = await runStreamingRound(nextMessages, tools, controller.signal);
      turnUsage = addUsage(turnUsage, currentResult.usage);
      streamed = currentResult.content;

      if (currentResult.toolCalls.length === 0) {
        const assistantMessage: ChatMessage = {
          id: uid('msg'),
          sessionId,
          role: 'assistant',
          content: currentResult.content,
          createdAt: Date.now(),
          modelId,
          usage: currentResult.usage,
        };
        useChatStore.getState().addMessage(assistantMessage);
        if (mode === 'plan') {
          const steps = parsePlanFromText(currentResult.content);
          if (steps.length > 0) {
            useChatStore.getState().setPlan({ title: 'Plan', steps, startedAt: Date.now() });
          }
        }
        break;
      }
    }

    if (currentResult.toolCalls.length === 0 && rounds === 0) {
      const assistantMessage: ChatMessage = {
        id: uid('msg'),
        sessionId,
        role: 'assistant',
        content: currentResult.content,
        createdAt: Date.now(),
        modelId,
        usage: currentResult.usage,
      };
      useChatStore.getState().addMessage(assistantMessage);
      if (mode === 'plan') {
        const steps = parsePlanFromText(currentResult.content);
        if (steps.length > 0) {
          useChatStore.getState().setPlan({ title: 'Plan', steps, startedAt: Date.now() });
        }
      }
    } else if (rounds >= maxToolRounds) {
      if (currentResult.content.trim()) {
        useChatStore.getState().addMessage({
          id: uid('msg'),
          sessionId,
          role: 'assistant',
          content: currentResult.content,
          createdAt: Date.now(),
          modelId,
          usage: currentResult.usage,
        });
      }
      useChatStore.getState().setStreamError(
        `Stopped after ${maxToolRounds} tool rounds at ${settings.parameters.reasoningBudget} effort. Raise effort or send a follow-up to continue.`,
      );
    }

    if (!streamed && currentResult.content === '' && currentResult.toolCalls.length === 0) {
      useChatStore.getState().setStreamError('The model returned an empty response.');
    }

    const session = useChatStore.getState().sessions.find((item) => item.id === sessionId);
    if (session) {
      const totalTokens = session.totalTokens + turnUsage.totalTokens;
      const totalCost = session.totalCost + turnUsage.costUsd;
      await updateSessionMeta(sessionId, { totalTokens, totalCost, updatedAt: Date.now() });
      await useChatStore.getState().refreshSessions();
    }
    const aggregate = useChatStore.getState().messages.reduce<UsageStats>(
      (acc, message) => (message.usage ? addUsage(acc, message.usage) : acc),
      emptyUsage(),
    );
    useChatStore.getState().setUsage(aggregate);
    useChatStore.getState().setContextUsed(aggregate.totalTokens);
  } catch (error) {
    if (isAbortError(error)) {
      if (currentPartial.trim()) {
        useChatStore.getState().addMessage({
          id: uid('msg'),
          sessionId,
          role: 'assistant',
          content: `${currentPartial}\n\n> Generation stopped.`,
          createdAt: Date.now(),
          modelId,
        });
      }
      useChatStore.getState().setStreamError(null);
    } else {
      useChatStore.getState().setStreamError(describeProviderError(error));
    }
  } finally {
    if (activeController === controller) activeController = null;
    useChatStore.getState().finishStreaming();
    useChatStore.getState().setStreamingText('');
  }

  async function runStreamingRound(
    messages: Array<{
      role: string;
      content: string | null;
      tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
      tool_call_id?: string;
    }>,
    toolList: Array<Record<string, unknown>> | undefined,
    signal: AbortSignal,
  ) {
    let localText = '';
    let lastFlush = 0;
    useChatStore.getState().beginStreaming();
    const result = await streamChatCompletion({
      config,
      model: modelId,
      messages,
      tools: toolList,
      parameters: useSettingsStore.getState().settings.parameters,
      pricing: modelInfo,
      signal,
      onDelta: (delta) => {
        localText += delta;
        currentPartial = localText;
        const now = Date.now();
        if (now - lastFlush > 32) {
          useChatStore.getState().setStreamingText(localText);
          lastFlush = now;
        }
      },
    });
    useChatStore.getState().finishStreaming();
    useChatStore.getState().setStreamingText('');
    currentPartial = '';
    return result;
  }
}

export async function startTurn(
  prompt: string,
  mode: AgentMode,
  attachments: string[] = [],
): Promise<void> {
  const trimmed = prompt.trim();
  if (!trimmed) return;
  if (activeController) return;
  await runTurn(trimmed, mode, true, attachments);
}

export async function regenerateLastTurn(mode: AgentMode = 'agent'): Promise<void> {
  if (activeController) return;
  const state = useChatStore.getState();
  const sessionId = state.activeSessionId;
  if (!sessionId) return;
  const lastUser = [...state.messages].reverse().find((message) => message.role === 'user');
  if (!lastUser) return;
  await deleteMessagesFrom(sessionId, lastUser.createdAt + 1);
  await state.selectSession(sessionId);
  await runTurn(lastUser.content, mode, false);
}

export async function editAndResubmit(messageId: string, content: string, mode: AgentMode): Promise<void> {
  if (activeController) return;
  const state = useChatStore.getState();
  const sessionId = state.activeSessionId;
  if (!sessionId) return;
  const target = state.messages.find((message) => message.id === messageId);
  if (!target) return;
  await deleteMessagesFrom(sessionId, target.createdAt);
  await useChatStore.getState().selectSession(sessionId);
  await startTurn(content, mode);
}

export function readAttachmentContext(paths: string[]): Promise<string[]> {
  return Promise.all(
    paths.map(async (path) => {
      try {
        const content = await readWorkspaceFile(path, 48_000);
        return `File: ${path}\n\`\`\`\n${content}\n\`\`\``;
      } catch (error) {
        return `File: ${path} (unreadable: ${error instanceof Error ? error.message : 'error'})`;
      }
    }),
  );
}
