export type ThemeMode = 'dark' | 'light';
export type AgentMode = 'ask' | 'agent' | 'plan';
export type EffortLevel = 'low' | 'medium' | 'high';
export type TextSizeChoice = 'small' | 'default' | 'large' | 'xlarge';
export type FontChoice = 'plex' | 'system' | 'mono';
export type LanguageCode = 'en' | 'hi' | 'es' | 'fr' | 'de' | 'pt' | 'ja' | 'zh' | 'ar';

export type ProviderId =
  | 'nvidia'
  | 'openai'
  | 'openrouter'
  | 'groq'
  | 'together'
  | 'fireworks'
  | 'ollama'
  | 'custom';

export interface ProviderDefinition {
  id: ProviderId;
  name: string;
  short: string;
  description: string;
  defaultBaseUrl: string;
  docsUrl: string;
  requiresKey: boolean;
  badge?: string;
}

export interface ProviderConfig {
  id: ProviderId;
  name: string;
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
}

export interface ModelInfo {
  id: string;
  name: string;
  contextLength: number;
  inputPrice?: number;
  outputPrice?: number;
  tags: string[];
  providerId: ProviderId;
  description?: string;
}

export interface ModelParameters {
  temperature: number;
  maxTokens: number;
  topP: number;
  reasoningBudget: 'low' | 'medium' | 'high';
  approvalGate: boolean;
  autoCompact: boolean;
}

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  createdAt: number;
  modelId?: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  attachments?: string[];
  usage?: UsageStats;
}

export interface UsageStats {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
}

export type ToolStatus = 'pending' | 'running' | 'success' | 'error' | 'denied';

export interface ToolExecution {
  id: string;
  sessionId: string;
  toolCallId: string;
  name: string;
  argsText: string;
  output: string;
  error?: string;
  status: ToolStatus;
  durationMs: number;
  createdAt: number;
}

export interface ApprovalRequest {
  id: string;
  title: string;
  description: string;
  kind: 'write' | 'command' | 'network' | 'destructive';
  command?: string;
  path?: string;
  destructive?: boolean;
  sessionId: string;
}

export interface PlanStep {
  id: string;
  title: string;
  status: 'pending' | 'running' | 'done' | 'failed';
  durationMs?: number;
}

export interface PlanState {
  title: string;
  steps: PlanStep[];
  startedAt: number;
}

export interface SessionRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
  providerId: ProviderId;
  modelId: string;
  totalTokens: number;
  totalCost: number;
}

export interface TodoItem {
  id: string;
  sessionId: string;
  text: string;
  status: 'pending' | 'running' | 'done' | 'cancelled';
}

export interface Checkpoint {
  id: string;
  sessionId: string;
  label: string;
  createdAt: number;
  snapshot: string;
}

export interface WorkspaceInfo {
  uri: string;
  name: string;
  displayName: string;
  files: number;
  bytes: number;
}

export interface PermissionSettings {
  readFiles: boolean;
  fileWrites: boolean;
  commands: boolean;
  network: boolean;
  autoApproveReads: boolean;
}

export interface McpServerConfig {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  apiKey?: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  instructions: string;
  builtIn: boolean;
}

export interface NexusSettings {
  theme: ThemeMode;
  providerId: ProviderId;
  modelId: string;
  parameters: ModelParameters;
  permissions: PermissionSettings;
  textSize: TextSizeChoice;
  fontChoice: FontChoice;
  language: LanguageCode;
  workspaceUri: string | null;
  executionBackendUrl: string;
  executionBackendToken: string;
  enabledSkills: string[];
  mcpServers: McpServerConfig[];
  onboarded: boolean;
}

export interface ProviderStatus {
  ok: boolean;
  checkedAt: number;
  latencyMs: number;
  modelCount: number;
  message: string;
}

export interface SSEChunk {
  id?: string;
  model?: string;
  choices?: Array<{
    index?: number;
    delta?: {
      role?: string;
      content?: string;
      tool_calls?: Array<{
        index: number;
        id?: string;
        type?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: { message?: string };
}

export interface ChatCompletionRequest {
  model: string;
  messages: Array<{
    role: string;
    content: string | null;
    tool_calls?: Array<{
      id: string;
      type: 'function';
      function: { name: string; arguments: string };
    }>;
    tool_call_id?: string;
    name?: string;
  }>;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  reasoning_effort?: EffortLevel;
  tools?: Array<Record<string, unknown>>;
}

export interface ProviderTestResult {
  ok: boolean;
  latencyMs: number;
  modelCount: number;
  message: string;
}
