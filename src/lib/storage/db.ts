import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type {
  ChatMessage,
  Checkpoint,
  SessionRecord,
  TodoItem,
  ToolCall,
  ToolExecution,
  ToolStatus,
  UsageStats,
} from '@/types';

const DATABASE_NAME = 'rajma-chawal.db';
let databasePromise: Promise<SQLiteDatabase> | null = null;

interface SessionRow {
  id: string;
  title: string;
  created_at: number;
  updated_at: number;
  pinned: number;
  provider_id: string;
  model_id: string;
  total_tokens: number;
  total_cost: number;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: string;
  content: string;
  created_at: number;
  model_id: string | null;
  tool_calls_json: string | null;
  tool_call_id: string | null;
  attachments_json: string | null;
  usage_json: string | null;
}

interface ToolRow {
  id: string;
  session_id: string;
  tool_call_id: string;
  name: string;
  args_text: string;
  output: string;
  error: string | null;
  status: string;
  duration_ms: number;
  created_at: number;
}

interface TodoRow {
  id: string;
  session_id: string;
  text: string;
  status: string;
}

interface CheckpointRow {
  id: string;
  session_id: string;
  label: string;
  created_at: number;
  snapshot: string;
}

async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      provider_id TEXT NOT NULL DEFAULT 'nvidia',
      model_id TEXT NOT NULL DEFAULT '',
      total_tokens INTEGER NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      model_id TEXT,
      tool_calls_json TEXT,
      tool_call_id TEXT,
      attachments_json TEXT,
      usage_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_messages_session ON messages (session_id, created_at);

    CREATE TABLE IF NOT EXISTS tool_executions (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      tool_call_id TEXT NOT NULL,
      name TEXT NOT NULL,
      args_text TEXT NOT NULL,
      output TEXT NOT NULL DEFAULT '',
      error TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tools_session ON tool_executions (session_id, created_at);

    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS checkpoints (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      label TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      snapshot TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS session_files (
      session_id TEXT NOT NULL,
      path TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'write',
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (session_id, path)
    );
    CREATE INDEX IF NOT EXISTS idx_session_files_session ON session_files (session_id, updated_at);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
}

export async function getDatabase(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabaseAsync(DATABASE_NAME).then(async (db) => {
      await migrate(db);
      return db;
    });
  }
  return databasePromise;
}

function mapSession(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    pinned: row.pinned === 1,
    providerId: row.provider_id as SessionRecord['providerId'],
    modelId: row.model_id,
    totalTokens: row.total_tokens,
    totalCost: row.total_cost,
  };
}

function mapMessage(row: MessageRow): ChatMessage {
  let toolCalls: ToolCall[] | undefined;
  if (row.tool_calls_json) {
    try {
      const parsed: unknown = JSON.parse(row.tool_calls_json);
      if (Array.isArray(parsed)) toolCalls = parsed as ToolCall[];
    } catch {
      toolCalls = undefined;
    }
  }
  let attachments: string[] | undefined;
  if (row.attachments_json) {
    try {
      const parsed: unknown = JSON.parse(row.attachments_json);
      if (Array.isArray(parsed)) attachments = parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      attachments = undefined;
    }
  }
  let usage: UsageStats | undefined;
  if (row.usage_json) {
    try {
      const parsed: unknown = JSON.parse(row.usage_json);
      if (parsed && typeof parsed === 'object') usage = parsed as UsageStats;
    } catch {
      usage = undefined;
    }
  }
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role as ChatMessage['role'],
    content: row.content,
    createdAt: row.created_at,
    modelId: row.model_id ?? undefined,
    toolCalls,
    toolCallId: row.tool_call_id ?? undefined,
    attachments,
    usage,
  };
}

export async function listSessions(): Promise<SessionRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SessionRow>(
    'SELECT * FROM sessions ORDER BY pinned DESC, updated_at DESC',
  );
  return rows.map(mapSession);
}

export async function insertSession(session: SessionRecord): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO sessions
      (id, title, created_at, updated_at, pinned, provider_id, model_id, total_tokens, total_cost)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      session.id,
      session.title,
      session.createdAt,
      session.updatedAt,
      session.pinned ? 1 : 0,
      session.providerId,
      session.modelId,
      session.totalTokens,
      session.totalCost,
    ],
  );
}

export async function updateSessionMeta(
  id: string,
  patch: { title?: string; pinned?: boolean; updatedAt?: number; totalTokens?: number; totalCost?: number },
): Promise<void> {
  const db = await getDatabase();
  const fields: string[] = [];
  const values: Array<string | number> = [];
  if (patch.title !== undefined) {
    fields.push('title = ?');
    values.push(patch.title);
  }
  if (patch.pinned !== undefined) {
    fields.push('pinned = ?');
    values.push(patch.pinned ? 1 : 0);
  }
  if (patch.updatedAt !== undefined) {
    fields.push('updated_at = ?');
    values.push(patch.updatedAt);
  }
  if (patch.totalTokens !== undefined) {
    fields.push('total_tokens = ?');
    values.push(patch.totalTokens);
  }
  if (patch.totalCost !== undefined) {
    fields.push('total_cost = ?');
    values.push(patch.totalCost);
  }
  if (fields.length === 0) return;
  values.push(id);
  await db.runAsync(`UPDATE sessions SET ${fields.join(', ')} WHERE id = ?`, values);
}

export async function deleteSessionCascade(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM messages WHERE session_id = ?', [id]);
    await db.runAsync('DELETE FROM tool_executions WHERE session_id = ?', [id]);
    await db.runAsync('DELETE FROM todos WHERE session_id = ?', [id]);
    await db.runAsync('DELETE FROM checkpoints WHERE session_id = ?', [id]);
    await db.runAsync('DELETE FROM session_files WHERE session_id = ?', [id]);
    await db.runAsync('DELETE FROM sessions WHERE id = ?', [id]);
  });
}

export interface SessionFileRecord {
  sessionId: string;
  path: string;
  source: string;
  updatedAt: number;
}

export async function recordSessionFile(
  sessionId: string,
  path: string,
  source: 'write' | 'edit' | 'create' | 'delete' | 'propose' = 'write',
): Promise<void> {
  if (!sessionId || !path) return;
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO session_files (session_id, path, source, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(session_id, path) DO UPDATE SET source = excluded.source, updated_at = excluded.updated_at`,
    [sessionId, path, source, Date.now()],
  );
}

export async function listSessionFiles(sessionId: string): Promise<SessionFileRecord[]> {
  if (!sessionId) return [];
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    session_id: string;
    path: string;
    source: string;
    updated_at: number;
  }>('SELECT * FROM session_files WHERE session_id = ? ORDER BY updated_at DESC', [sessionId]);
  return rows.map((row) => ({
    sessionId: row.session_id,
    path: row.path,
    source: row.source,
    updatedAt: row.updated_at,
  }));
}

export async function listMessages(sessionId: string): Promise<ChatMessage[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<MessageRow>(
    'SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC, rowid ASC',
    [sessionId],
  );
  return rows.map(mapMessage);
}

export async function insertMessage(message: ChatMessage): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO messages
      (id, session_id, role, content, created_at, model_id, tool_calls_json, tool_call_id, attachments_json, usage_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      message.id,
      message.sessionId,
      message.role,
      message.content,
      message.createdAt,
      message.modelId ?? null,
      message.toolCalls ? JSON.stringify(message.toolCalls) : null,
      message.toolCallId ?? null,
      message.attachments ? JSON.stringify(message.attachments) : null,
      message.usage ? JSON.stringify(message.usage) : null,
    ],
  );
}

export async function updateMessageContent(
  id: string,
  content: string,
  usage?: UsageStats,
): Promise<void> {
  const db = await getDatabase();
  if (usage) {
    await db.runAsync('UPDATE messages SET content = ?, usage_json = ? WHERE id = ?', [
      content,
      JSON.stringify(usage),
      id,
    ]);
  } else {
    await db.runAsync('UPDATE messages SET content = ? WHERE id = ?', [content, id]);
  }
}

export async function deleteMessagesFrom(sessionId: string, createdAt: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM messages WHERE session_id = ? AND created_at >= ?', [
    sessionId,
    createdAt,
  ]);
}

function mapTool(row: ToolRow): ToolExecution {
  return {
    id: row.id,
    sessionId: row.session_id,
    toolCallId: row.tool_call_id,
    name: row.name,
    argsText: row.args_text,
    output: row.output,
    error: row.error ?? undefined,
    status: row.status as ToolStatus,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
  };
}

export async function listToolExecutions(sessionId: string): Promise<ToolExecution[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ToolRow>(
    'SELECT * FROM tool_executions WHERE session_id = ? ORDER BY created_at ASC, rowid ASC',
    [sessionId],
  );
  return rows.map(mapTool);
}

export async function upsertToolExecution(execution: ToolExecution): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO tool_executions
      (id, session_id, tool_call_id, name, args_text, output, error, status, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      execution.id,
      execution.sessionId,
      execution.toolCallId,
      execution.name,
      execution.argsText,
      execution.output,
      execution.error ?? null,
      execution.status,
      execution.durationMs,
      execution.createdAt,
    ],
  );
}

export async function replaceTodos(sessionId: string, items: TodoItem[]): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM todos WHERE session_id = ?', [sessionId]);
    for (const item of items) {
      await db.runAsync('INSERT INTO todos (id, session_id, text, status) VALUES (?, ?, ?, ?)', [
        item.id,
        item.sessionId,
        item.text,
        item.status,
      ]);
    }
  });
}

export async function listTodos(sessionId: string): Promise<TodoItem[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TodoRow>('SELECT * FROM todos WHERE session_id = ?', [sessionId]);
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    text: row.text,
    status: row.status as TodoItem['status'],
  }));
}

export async function insertCheckpoint(checkpoint: Checkpoint): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO checkpoints (id, session_id, label, created_at, snapshot) VALUES (?, ?, ?, ?, ?)',
    [checkpoint.id, checkpoint.sessionId, checkpoint.label, checkpoint.createdAt, checkpoint.snapshot],
  );
}

export async function listCheckpoints(sessionId: string): Promise<Checkpoint[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<CheckpointRow>(
    'SELECT * FROM checkpoints WHERE session_id = ? ORDER BY created_at DESC',
    [sessionId],
  );
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    label: row.label,
    createdAt: row.created_at,
    snapshot: row.snapshot,
  }));
}

export async function saveSetting(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
}

export async function loadSettings(): Promise<Record<string, string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  return rows.reduce<Record<string, string>>((acc, row) => {
    acc[row.key] = row.value;
    return acc;
  }, {});
}

export async function clearAllData(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(`
    DELETE FROM messages;
    DELETE FROM tool_executions;
    DELETE FROM todos;
    DELETE FROM checkpoints;
    DELETE FROM session_files;
    DELETE FROM sessions;
    DELETE FROM settings;
  `);
}
