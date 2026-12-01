import { create } from 'zustand';
import type {
  ApprovalRequest,
  ChatMessage,
  PlanState,
  SessionRecord,
  TodoItem,
  ToolExecution,
  UsageStats,
} from '@/types';
import type { FileDiff } from '@/utils/diff';
import {
  deleteSessionCascade,
  insertMessage,
  insertSession,
  listMessages,
  listSessions,
  listTodos,
  listToolExecutions,
  replaceTodos,
  updateMessageContent,
  updateSessionMeta,
  upsertToolExecution,
} from '@/lib/storage/db';
import { useSettingsStore } from '@/stores/settingsStore';
import { uid } from '@/utils/id';

export type ApprovalDecision = 'allow' | 'always' | 'deny';

export interface PendingDiff {
  path: string;
  content: string;
  diff: FileDiff;
  before: string;
  summary?: string;
}

function planFromTodos(todos: TodoItem[]): PlanState | null {
  if (todos.length === 0) return null;
  return {
    title: 'Plan',
    startedAt: Date.now(),
    steps: todos.map((todo) => ({
      id: todo.id,
      title: todo.text,
      status:
        todo.status === 'running'
          ? 'running'
          : todo.status === 'done'
            ? 'done'
            : todo.status === 'cancelled'
              ? 'failed'
              : 'pending',
    })),
  };
}

function aggregateUsage(messages: ChatMessage[]): UsageStats {
  return messages.reduce<UsageStats>(
    (acc, message) => {
      if (!message.usage) return acc;
      return {
        promptTokens: acc.promptTokens + message.usage.promptTokens,
        completionTokens: acc.completionTokens + message.usage.completionTokens,
        totalTokens: acc.totalTokens + message.usage.totalTokens,
        costUsd: acc.costUsd + message.usage.costUsd,
        latencyMs: acc.latencyMs + message.usage.latencyMs,
      };
    },
    { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0, latencyMs: 0 },
  );
}

interface ChatState {
  sessions: SessionRecord[];
  activeSessionId: string | null;
  messages: ChatMessage[];
  toolExecutions: ToolExecution[];
  todos: TodoItem[];
  plan: PlanState | null;
  pendingDiff: PendingDiff | null;
  pendingApproval: ApprovalRequest | null;
  approvalResolver: ((decision: ApprovalDecision) => void) | null;
  streaming: boolean;
  streamingText: string;
  streamError: string | null;
  usage: UsageStats;
  contextUsed: number;
  sessionsLoaded: boolean;

  hydrateSessions: () => Promise<void>;
  refreshSessions: () => Promise<void>;
  createSession: (title?: string) => Promise<string>;
  selectSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  renameSession: (id: string, title: string) => Promise<void>;
  togglePin: (id: string) => Promise<void>;
  addMessage: (message: ChatMessage) => void;
  patchMessage: (id: string, content: string, usage?: UsageStats) => void;
  addToolExecution: (execution: ToolExecution) => void;
  patchToolExecution: (id: string, patch: Partial<ToolExecution>) => void;
  setTodos: (items: TodoItem[]) => void;
  setPlan: (plan: PlanState | null) => void;
  setPendingDiff: (diff: PendingDiff | null) => void;
  requestApproval: (request: ApprovalRequest) => Promise<ApprovalDecision>;
  resolveApproval: (decision: ApprovalDecision) => void;
  beginStreaming: () => void;
  appendStream: (delta: string) => void;
  setStreamingText: (text: string) => void;
  finishStreaming: () => void;
  setStreamError: (error: string | null) => void;
  setUsage: (usage: UsageStats) => void;
  setContextUsed: (tokens: number) => void;
  clearActiveSession: () => void;
  removeTodo: (id: string) => void;
  resetChatState: () => void;
}

function sortSessions(sessions: SessionRecord[]): SessionRecord[] {
  return [...sessions].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export const useChatStore = create<ChatState>((set, get) => ({
  sessions: [],
  activeSessionId: null,
  messages: [],
  toolExecutions: [],
  todos: [],
  plan: null,
  pendingDiff: null,
  pendingApproval: null,
  approvalResolver: null,
  streaming: false,
  streamingText: '',
  streamError: null,
  usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0, latencyMs: 0 },
  contextUsed: 0,
  sessionsLoaded: false,

  hydrateSessions: async () => {
    const sessions = await listSessions();
    set({ sessions, sessionsLoaded: true });
    const activeId = get().activeSessionId;
    if (!activeId && sessions[0]) {
      await get().selectSession(sessions[0].id);
    }
  },

  refreshSessions: async () => {
    const sessions = await listSessions();
    set({ sessions: sortSessions(sessions) });
  },

  createSession: async (title) => {
    const settingsState = useSettingsStore.getState();
    const now = Date.now();
    const session: SessionRecord = {
      id: uid('ses'),
      title: title?.trim() || 'New session',
      createdAt: now,
      updatedAt: now,
      pinned: false,
      providerId: settingsState.settings.providerId,
      modelId: settingsState.settings.modelId,
      totalTokens: 0,
      totalCost: 0,
    };
    await insertSession(session);
    set((state) => ({
      sessions: sortSessions([session, ...state.sessions]),
      activeSessionId: session.id,
      messages: [],
      toolExecutions: [],
      todos: [],
      plan: null,
      pendingDiff: null,
      pendingApproval: null,
      streaming: false,
      streamingText: '',
      streamError: null,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0, latencyMs: 0 },
      contextUsed: 0,
    }));
    return session.id;
  },

  selectSession: async (id) => {
    const [messages, toolExecutions, todos] = await Promise.all([
      listMessages(id),
      listToolExecutions(id),
      listTodos(id),
    ]);
    set({
      activeSessionId: id,
      messages,
      toolExecutions,
      todos,
      plan: planFromTodos(todos),
      pendingApproval: null,
      streaming: false,
      streamingText: '',
      streamError: null,
      usage: aggregateUsage(messages),
      contextUsed: aggregateUsage(messages).totalTokens,
      pendingDiff: null,
    });
  },

  deleteSession: async (id) => {
    await deleteSessionCascade(id);
    const state = get();
    const remaining = state.sessions.filter((session) => session.id !== id);
    set({ sessions: remaining });
    if (state.activeSessionId === id) {
      set({
        activeSessionId: null,
        messages: [],
        toolExecutions: [],
        todos: [],
        plan: null,
        pendingDiff: null,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0, latencyMs: 0 },
        contextUsed: 0,
      });
      if (remaining[0]) await get().selectSession(remaining[0].id);
    }
  },

  renameSession: async (id, title) => {
    await updateSessionMeta(id, { title });
    set((state) => ({
      sessions: state.sessions.map((session) => (session.id === id ? { ...session, title } : session)),
    }));
  },

  togglePin: async (id) => {
    const session = get().sessions.find((item) => item.id === id);
    if (!session) return;
    await updateSessionMeta(id, { pinned: !session.pinned });
    set((state) => ({
      sessions: sortSessions(
        state.sessions.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item)),
      ),
    }));
  },

  addMessage: (message) => {
    set((state) => ({ messages: [...state.messages, message] }));
    void insertMessage(message);
    const sessionId = get().activeSessionId;
    if (sessionId) {
      void updateSessionMeta(sessionId, { updatedAt: Date.now() });
      set((state) => ({
        sessions: sortSessions(
          state.sessions.map((session) =>
            session.id === sessionId ? { ...session, updatedAt: Date.now() } : session,
          ),
        ),
      }));
    }
  },

  patchMessage: (id, content, usage) => {
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id
          ? { ...message, content, usage: usage ?? message.usage }
          : message,
      ),
    }));
    void updateMessageContent(id, content, usage);
  },

  addToolExecution: (execution) => {
    set((state) => ({ toolExecutions: [...state.toolExecutions, execution] }));
    void upsertToolExecution(execution);
  },

  patchToolExecution: (id, patch) => {
    set((state) => ({
      toolExecutions: state.toolExecutions.map((execution) =>
        execution.id === id ? { ...execution, ...patch } : execution,
      ),
    }));
    const updated = get().toolExecutions.find((execution) => execution.id === id);
    if (updated) void upsertToolExecution(updated);
  },

  setTodos: (items) => {
    set({ todos: items, plan: planFromTodos(items) });
    const sessionId = get().activeSessionId;
    if (sessionId) void replaceTodos(sessionId, items);
  },

  removeTodo: (id) => {
    const items = get().todos.filter((todo) => todo.id !== id);
    get().setTodos(items);
  },

  setPlan: (plan) => set({ plan }),

  setPendingDiff: (diff) => set({ pendingDiff: diff }),

  requestApproval: (request) =>
    new Promise<ApprovalDecision>((resolve) => {
      const existing = get().approvalResolver;
      if (existing) existing('deny');
      set({ pendingApproval: request, approvalResolver: resolve });
    }),

  resolveApproval: (decision) => {
    const resolver = get().approvalResolver;
    set({ pendingApproval: null, approvalResolver: null });
    if (resolver) resolver(decision);
  },

  beginStreaming: () =>
    set({ streaming: true, streamingText: '', streamError: null }),

  appendStream: (delta) =>
    set((state) => ({ streamingText: state.streamingText + delta })),

  setStreamingText: (text) => set({ streamingText: text }),

  finishStreaming: () => set({ streaming: false }),

  setStreamError: (error) => set({ streamError: error, streaming: false }),

  setUsage: (usage) => set({ usage }),

  setContextUsed: (tokens) => set({ contextUsed: tokens }),

  clearActiveSession: () => {
    set({
      activeSessionId: null,
      messages: [],
      toolExecutions: [],
      todos: [],
      plan: null,
      pendingDiff: null,
      pendingApproval: null,
      streamError: null,
      streamingText: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0, latencyMs: 0 },
      contextUsed: 0,
    });
  },

  resetChatState: () => {
    set({
      sessions: [],
      activeSessionId: null,
      messages: [],
      toolExecutions: [],
      todos: [],
      plan: null,
      pendingDiff: null,
      pendingApproval: null,
      approvalResolver: null,
      streaming: false,
      streamingText: '',
      streamError: null,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0, latencyMs: 0 },
      contextUsed: 0,
      sessionsLoaded: false,
    });
  },
}));
