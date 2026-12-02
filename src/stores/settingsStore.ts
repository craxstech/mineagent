import { create } from 'zustand';
import * as FileSystem from 'expo-file-system/legacy';
import type {
  McpServerConfig,
  ModelInfo,
  ModelParameters,
  NexusSettings,
  PermissionSettings,
  ProviderConfig,
  ProviderId,
  ProviderStatus,
} from '@/types';
import { PROVIDERS, PROVIDER_BY_ID } from '@/constants/providers';
import { clearAllData, loadSettings, saveSetting } from '@/lib/storage/db';
import { getWorkspaceRoot } from '@/lib/storage/workspace';
import {
  deleteSecret,
  executionSecretKey,
  loadSecret,
  mcpSecretKey,
  providerSecretKey,
  saveSecret,
} from '@/lib/storage/secure';

const SETTINGS_KEY = 'nexus.settings';
const PROVIDERS_KEY = 'nexus.providers';
const STATUS_KEY = 'nexus.providerStatus';

export const DEFAULT_SETTINGS: NexusSettings = {
  theme: 'dark',
  providerId: 'nvidia',
  modelId: 'deepseek-ai/deepseek-r1',
  parameters: {
    temperature: 0.2,
    maxTokens: 8192,
    topP: 0.95,
    reasoningBudget: 'medium',
    approvalGate: true,
    autoCompact: true,
  },
  permissions: {
    readFiles: true,
    fileWrites: true,
    commands: true,
    network: true,
    autoApproveReads: true,
  },
  textSize: 'default',
  fontChoice: 'plex',
  language: 'en',
  workspaceUri: null,
  executionBackendUrl: '',
  executionBackendToken: '',
  enabledSkills: ['code-review'],
  mcpServers: [],
  onboarded: false,
};

function defaultProviders(): Record<ProviderId, ProviderConfig> {
  return PROVIDERS.reduce<Record<ProviderId, ProviderConfig>>((acc, provider) => {
    acc[provider.id] = {
      id: provider.id,
      name: provider.name,
      baseUrl: provider.defaultBaseUrl,
      apiKey: '',
      enabled: true,
    };
    return acc;
  }, {} as Record<ProviderId, ProviderConfig>);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function mergeSettings(base: NexusSettings, raw: Record<string, unknown>): NexusSettings {
  const parameters = asRecord(raw.parameters);
  const permissions = asRecord(raw.permissions);
  const theme = raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : base.theme;
  const textSize =
    raw.textSize === 'small' ||
    raw.textSize === 'default' ||
    raw.textSize === 'large' ||
    raw.textSize === 'xlarge'
      ? raw.textSize
      : base.textSize;
  const fontChoice =
    raw.fontChoice === 'plex' || raw.fontChoice === 'system' || raw.fontChoice === 'mono'
      ? raw.fontChoice
      : base.fontChoice;
  const language =
    typeof raw.language === 'string' &&
    ['en', 'hi', 'es', 'fr', 'de', 'pt', 'ja', 'zh', 'ar'].includes(raw.language)
      ? (raw.language as NexusSettings['language'])
      : base.language;
  const providerId = typeof raw.providerId === 'string' && raw.providerId in PROVIDER_BY_ID
    ? (raw.providerId as ProviderId)
    : base.providerId;
  const mcpRaw = Array.isArray(raw.mcpServers) ? raw.mcpServers : [];
  const mcpServers: McpServerConfig[] = mcpRaw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      id: String(item.id ?? ''),
      name: String(item.name ?? 'MCP server'),
      url: String(item.url ?? ''),
      enabled: Boolean(item.enabled),
    }))
    .filter((item) => item.id && item.url);
  const settings: NexusSettings = {
    ...base,
    theme,
    textSize,
    fontChoice,
    language,
    providerId,
    modelId: typeof raw.modelId === 'string' ? raw.modelId : base.modelId,
    parameters: {
      ...base.parameters,
      ...(parameters
        ? {
            temperature: typeof parameters.temperature === 'number' ? parameters.temperature : base.parameters.temperature,
            maxTokens: typeof parameters.maxTokens === 'number' ? parameters.maxTokens : base.parameters.maxTokens,
            topP: typeof parameters.topP === 'number' ? parameters.topP : base.parameters.topP,
            reasoningBudget:
              parameters.reasoningBudget === 'low' ||
              parameters.reasoningBudget === 'medium' ||
              parameters.reasoningBudget === 'high'
                ? parameters.reasoningBudget
                : base.parameters.reasoningBudget,
            approvalGate:
              typeof parameters.approvalGate === 'boolean' ? parameters.approvalGate : base.parameters.approvalGate,
            autoCompact:
              typeof parameters.autoCompact === 'boolean' ? parameters.autoCompact : base.parameters.autoCompact,
          }
        : {}),
    },
    permissions: {
      ...base.permissions,
      ...(permissions
        ? {
            readFiles: typeof permissions.readFiles === 'boolean' ? permissions.readFiles : base.permissions.readFiles,
            fileWrites:
              typeof permissions.fileWrites === 'boolean' ? permissions.fileWrites : base.permissions.fileWrites,
            commands: typeof permissions.commands === 'boolean' ? permissions.commands : base.permissions.commands,
            network: typeof permissions.network === 'boolean' ? permissions.network : base.permissions.network,
            autoApproveReads:
              typeof permissions.autoApproveReads === 'boolean'
                ? permissions.autoApproveReads
                : base.permissions.autoApproveReads,
          }
        : {}),
    },
    workspaceUri: typeof raw.workspaceUri === 'string' ? raw.workspaceUri : null,
    executionBackendUrl: typeof raw.executionBackendUrl === 'string' ? raw.executionBackendUrl : '',
    enabledSkills: Array.isArray(raw.enabledSkills)
      ? raw.enabledSkills.filter((value): value is string => typeof value === 'string')
      : base.enabledSkills,
    mcpServers,
    onboarded: typeof raw.onboarded === 'boolean' ? raw.onboarded : base.onboarded,
    executionBackendToken: '',
  };
  return settings;
}

interface SettingsState {
  hydrated: boolean;
  settings: NexusSettings;
  providers: Record<ProviderId, ProviderConfig>;
  providerStatus: Partial<Record<ProviderId, ProviderStatus>>;
  models: Partial<Record<ProviderId, ModelInfo[]>>;
  hydrate: () => Promise<void>;
  persistSettings: () => Promise<void>;
  persistProviders: () => Promise<void>;
  updateSettings: (patch: Partial<NexusSettings>) => void;
  updateParameters: (patch: Partial<ModelParameters>) => void;
  updatePermissions: (patch: Partial<PermissionSettings>) => void;
  setProviderConfig: (id: ProviderId, patch: Partial<ProviderConfig>) => void;
  saveProviderKey: (id: ProviderId, key: string) => Promise<void>;
  setProviderStatus: (id: ProviderId, status: ProviderStatus) => void;
  clearProviderStatus: (id: ProviderId) => void;
  setModels: (id: ProviderId, models: ModelInfo[]) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setMcpServers: (servers: McpServerConfig[]) => void;
  saveMcpKey: (serverId: string, key: string) => Promise<void>;
  removeMcpServer: (serverId: string) => Promise<void>;
  saveExecutionToken: (token: string) => Promise<void>;
  resetAll: () => Promise<void>;
}

async function persistJson(key: string, value: unknown): Promise<void> {
  await saveSetting(key, JSON.stringify(value));
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  hydrated: false,
  settings: DEFAULT_SETTINGS,
  providers: defaultProviders(),
  providerStatus: {},
  models: {},

  hydrate: async () => {
    try {
      const stored = await loadSettings();
      let settings = DEFAULT_SETTINGS;
      if (stored[SETTINGS_KEY]) {
        try {
          const parsed = JSON.parse(stored[SETTINGS_KEY]) as unknown;
          const record = asRecord(parsed);
          if (record) settings = mergeSettings(DEFAULT_SETTINGS, record);
        } catch {
          settings = DEFAULT_SETTINGS;
        }
      }
      const providers = defaultProviders();
      if (stored[PROVIDERS_KEY]) {
        try {
          const parsed = JSON.parse(stored[PROVIDERS_KEY]) as unknown;
          const record = asRecord(parsed);
          if (record) {
            for (const provider of PROVIDERS) {
              const entry = asRecord(record[provider.id]);
              if (!entry) continue;
              providers[provider.id] = {
                id: provider.id,
                name: typeof entry.name === 'string' ? entry.name : provider.name,
                baseUrl: typeof entry.baseUrl === 'string' ? entry.baseUrl : provider.defaultBaseUrl,
                apiKey: '',
                enabled: typeof entry.enabled === 'boolean' ? entry.enabled : true,
              };
            }
          }
        } catch {
          // keep defaults
        }
      }
      for (const provider of PROVIDERS) {
        const key = await loadSecret(providerSecretKey(provider.id));
        if (key) providers[provider.id] = { ...providers[provider.id], apiKey: key };
      }
      let providerStatus: Partial<Record<ProviderId, ProviderStatus>> = {};
      if (stored[STATUS_KEY]) {
        try {
          const parsed = JSON.parse(stored[STATUS_KEY]) as unknown;
          const record = asRecord(parsed);
          if (record) {
            for (const provider of PROVIDERS) {
              const entry = asRecord(record[provider.id]);
              if (entry && typeof entry.ok === 'boolean') {
                providerStatus[provider.id] = {
                  ok: entry.ok,
                  checkedAt: typeof entry.checkedAt === 'number' ? entry.checkedAt : 0,
                  latencyMs: typeof entry.latencyMs === 'number' ? entry.latencyMs : 0,
                  modelCount: typeof entry.modelCount === 'number' ? entry.modelCount : 0,
                  message: typeof entry.message === 'string' ? entry.message : '',
                };
              }
            }
          }
        } catch {
          providerStatus = {};
        }
      }
      const token = await loadSecret(executionSecretKey);
      set({
        hydrated: true,
        settings: { ...settings, executionBackendToken: token },
        providers,
        providerStatus,
      });
    } catch {
      set({ hydrated: true });
    }
  },

  persistSettings: async () => {
    const settings = { ...get().settings, executionBackendToken: '' };
    await persistJson(SETTINGS_KEY, settings);
  },

  persistProviders: async () => {
    const providers = get().providers;
    const safe = Object.values(providers).reduce<Record<string, Omit<ProviderConfig, 'apiKey'>>>(
      (acc, provider) => {
        acc[provider.id] = {
          id: provider.id,
          name: provider.name,
          baseUrl: provider.baseUrl,
          enabled: provider.enabled,
        };
        return acc;
      },
      {},
    );
    await persistJson(PROVIDERS_KEY, safe);
  },

  updateSettings: (patch) => {
    set((state) => ({ settings: { ...state.settings, ...patch } }));
    void get().persistSettings();
  },

  updateParameters: (patch) => {
    set((state) => ({
      settings: { ...state.settings, parameters: { ...state.settings.parameters, ...patch } },
    }));
    void get().persistSettings();
  },

  updatePermissions: (patch) => {
    set((state) => ({
      settings: { ...state.settings, permissions: { ...state.settings.permissions, ...patch } },
    }));
    void get().persistSettings();
  },

  setProviderConfig: (id, patch) => {
    set((state) => ({
      providers: { ...state.providers, [id]: { ...state.providers[id], ...patch } },
    }));
    void get().persistProviders();
  },

  saveProviderKey: async (id, key) => {
    await saveSecret(providerSecretKey(id), key);
    set((state) => ({
      providers: { ...state.providers, [id]: { ...state.providers[id], apiKey: key.trim() } },
      providerStatus: { ...state.providerStatus, [id]: undefined },
    }));
    await persistJson(STATUS_KEY, get().providerStatus);
  },

  setProviderStatus: (id, status) => {
    set((state) => ({ providerStatus: { ...state.providerStatus, [id]: status } }));
    void persistJson(STATUS_KEY, get().providerStatus);
  },

  clearProviderStatus: (id) => {
    set((state) => ({ providerStatus: { ...state.providerStatus, [id]: undefined } }));
    void persistJson(STATUS_KEY, get().providerStatus);
  },

  setModels: (id, models) => {
    set((state) => ({ models: { ...state.models, [id]: models } }));
  },

  setTheme: (theme) => {
    set((state) => ({ settings: { ...state.settings, theme } }));
    void get().persistSettings();
  },

  setMcpServers: (servers) => {
    set((state) => ({ settings: { ...state.settings, mcpServers: servers } }));
    void get().persistSettings();
  },

  saveMcpKey: async (serverId, key) => {
    await saveSecret(mcpSecretKey(serverId), key);
  },

  removeMcpServer: async (serverId) => {
    await deleteSecret(mcpSecretKey(serverId));
    const servers = get().settings.mcpServers.filter((server) => server.id !== serverId);
    set((state) => ({ settings: { ...state.settings, mcpServers: servers } }));
    await get().persistSettings();
  },

  saveExecutionToken: async (token) => {
    await saveSecret(executionSecretKey, token);
    set((state) => ({ settings: { ...state.settings, executionBackendToken: token.trim() } }));
  },

  resetAll: async () => {
    await clearAllData();
    try {
      await FileSystem.deleteAsync(getWorkspaceRoot(), { idempotent: true });
    } catch {
      // The workspace may not exist yet; resetting settings still succeeds.
    }
    for (const provider of PROVIDERS) {
      await deleteSecret(providerSecretKey(provider.id));
    }
    await deleteSecret(executionSecretKey);
    for (const server of get().settings.mcpServers) {
      await deleteSecret(mcpSecretKey(server.id));
    }
    set({
      settings: DEFAULT_SETTINGS,
      providers: defaultProviders(),
      providerStatus: {},
      models: {},
      hydrated: true,
    });
  },
}));
