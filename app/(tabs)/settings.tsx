import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Eraser,
  Gauge,
  GitBranch,
  HardDrive,
  KeyRound,
  Languages,
  Moon,
  Plug,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Type,
  XCircle,
} from 'lucide-react-native';
import { useSettingsStore } from '@/stores/settingsStore';
import { useChatStore } from '@/stores/chatStore';
import { testConnection } from '@/lib/provider/client';
import { PROVIDER_BY_ID } from '@/constants/providers';
import { useTheme } from '@/hooks/useTheme';
import {
  FONT_OPTIONS,
  TEXT_SIZE_OPTIONS,
  fonts,
  radius,
  spacing,
} from '@/constants/theme';
import { LANGUAGES } from '@/lib/i18n';
import {
  cleanWorkspaceArtifacts,
  clearAppCache,
  getCacheSize,
} from '@/lib/storage/maintenance';
import { Screen } from '@/components/ui/Screen';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { Input } from '@/components/ui/Input';
import { StatusDot } from '@/components/ui/StatusDot';
import { ProviderGlyph } from '@/components/setup/ProviderGlyph';
import { formatBytes, formatRelativeTime } from '@/utils/format';

export default function SettingsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const settings = useSettingsStore((state) => state.settings);
  const providers = useSettingsStore((state) => state.providers);
  const providerStatus = useSettingsStore((state) => state.providerStatus);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const updateParameters = useSettingsStore((state) => state.updateParameters);
  const updatePermissions = useSettingsStore((state) => state.updatePermissions);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const setProviderStatus = useSettingsStore((state) => state.setProviderStatus);
  const saveExecutionToken = useSettingsStore((state) => state.saveExecutionToken);
  const resetAll = useSettingsStore((state) => state.resetAll);
  const resetChatState = useChatStore((state) => state.resetChatState);
  const sessions = useChatStore((state) => state.sessions);

  const provider = PROVIDER_BY_ID[settings.providerId];
  const config = providers[settings.providerId];
  const status = providerStatus[settings.providerId];
  const [testing, setTesting] = useState(false);
  const [backendUrl, setBackendUrl] = useState(settings.executionBackendUrl);
  const [backendToken, setBackendToken] = useState('');
  const [savingBackend, setSavingBackend] = useState(false);
  const [githubRepo, setGithubRepo] = useState('');
  const [githubPat, setGithubPat] = useState('');
  const [githubPatStored, setGithubPatStored] = useState(false);
  const [savingGithub, setSavingGithub] = useState(false);
  const [testingGithub, setTestingGithub] = useState(false);
  const [githubStatus, setGithubStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [cacheSize, setCacheSize] = useState(0);
  const [clearingCache, setClearingCache] = useState(false);
  const [cleaningWorkspace, setCleaningWorkspace] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    void getCacheSize().then(setCacheSize).catch(() => setCacheSize(0));
  }, []);

  const clearCache = async (): Promise<void> => {
    setClearingCache(true);
    try {
      const freed = await clearAppCache();
      setCacheSize(await getCacheSize());
      Alert.alert('Cache cleared', `${formatBytes(freed)} of temporary files were removed.`);
    } catch (error) {
      Alert.alert('Could not clear cache', error instanceof Error ? error.message : 'Unknown error.');
    } finally {
      setClearingCache(false);
    }
  };

  const cleanWorkspace = (): void => {
    Alert.alert(
      'Clean build artifacts?',
      'This deletes node_modules, .git, .expo, build, dist, android, ios and similar generated folders from the imported workspace. Source files stay. Re-import the project if you need those folders back.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clean',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setCleaningWorkspace(true);
              try {
                const result = await cleanWorkspaceArtifacts();
                await queryClient.invalidateQueries({ queryKey: ['workspace'] });
                Alert.alert(
                  'Workspace cleaned',
                  result.removed.length > 0
                    ? `${formatBytes(result.bytes)} freed by removing ${result.removed.join(', ')}.`
                    : 'No build folders were found in the workspace.',
                );
              } catch (error) {
                Alert.alert(
                  'Cleanup failed',
                  error instanceof Error ? error.message : 'Unknown error.',
                );
              } finally {
                setCleaningWorkspace(false);
              }
            })();
          },
        },
      ],
    );
  };

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { getGitHubConfig } = await import('@/lib/export/github');
      const config = await getGitHubConfig();
      if (!alive) return;
      setGithubRepo(config.repo);
      setGithubPatStored(Boolean(config.pat));
    })();
    return () => {
      alive = false;
    };
  }, []);

  const testGitHubConnection = async (): Promise<{ ok: boolean; message: string }> => {
    const { parseRepoUrl, getGitHubConfig } = await import('@/lib/export/github');
    const effectiveRepo = githubRepo.trim() || (await getGitHubConfig()).repo;
    const config = parseRepoUrl(effectiveRepo);
    if (!config) {
      return { ok: false, message: 'Repository must look like owner/repo.' };
    }
    const pat = githubPat.trim() || (await getGitHubConfig()).pat;
    if (!pat) {
      return { ok: false, message: 'Add a personal access token first.' };
    }
    const repoResponse = await fetch(
      `https://api.github.com/repos/${config.owner}/${config.repo}`,
      {
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      },
    );
    if (!repoResponse.ok) {
      const body = (await repoResponse.json().catch(() => null)) as { message?: string } | null;
      return {
        ok: false,
        message: repoResponse.status === 401
          ? 'Token rejected (401). Check that it is still valid.'
          : repoResponse.status === 404
            ? 'Repo not found, or the token cannot read it (404).'
            : `${body?.message ?? `HTTP ${repoResponse.status}`}`,
      };
    }
    const branchResponse = await fetch(
      `https://api.github.com/repos/${config.owner}/${config.repo}/branches/${encodeURIComponent(config.branch)}`,
      {
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      },
    );
    if (!branchResponse.ok) {
      const body = (await branchResponse.json().catch(() => null)) as { message?: string } | null;
      return {
        ok: false,
        message: `Token works, but branch "${config.branch}" is missing (${body?.message ?? branchResponse.status}). Push would fail.`,
      };
    }
    return { ok: true, message: `Connected · ${config.owner}/${config.repo}@${config.branch} writable check pending` };
  };

  const saveGitHub = async (): Promise<void> => {
    if (githubRepo.trim() && !/^[\w.-]+\/[\w.-]+/.test(githubRepo.trim())) {
      Alert.alert('Invalid repository', 'Use owner/repo, or a full https://github.com/owner/repo URL.');
      return;
    }
    setSavingGithub(true);
    try {
      const { saveGitHubConfig } = await import('@/lib/export/github');
      await saveGitHubConfig(githubPat, githubRepo);
      setGithubPat('');
      setGithubPatStored(Boolean(githubPat.trim()));
      setGithubStatus({
        ok: true,
        message: 'Saved. The token is only stored on this device.',
      });
    } catch (error) {
      setGithubStatus({
        ok: false,
        message: error instanceof Error ? error.message : 'Could not save GitHub settings.',
      });
    } finally {
      setSavingGithub(false);
    }
  };

  const runGitHubTest = async (): Promise<void> => {
    setTestingGithub(true);
    setGithubStatus(null);
    try {
      setGithubStatus(await testGitHubConnection());
    } catch (error) {
      setGithubStatus({
        ok: false,
        message: error instanceof Error ? error.message : 'Test request failed.',
      });
    } finally {
      setTestingGithub(false);
    }
  };

  const runTest = async (): Promise<void> => {
    setTesting(true);
    const result = await testConnection(config);
    setProviderStatus(settings.providerId, {
      ok: result.ok,
      checkedAt: Date.now(),
      latencyMs: result.latencyMs,
      modelCount: result.modelCount,
      message: result.message,
    });
    setTesting(false);
  };

  const saveBackend = async (): Promise<void> => {
    if (backendUrl.trim() && !/^https?:\/\//i.test(backendUrl.trim())) {
      Alert.alert('Invalid runner URL', 'Use an http(s) URL for the isolated execution runner.');
      return;
    }
    setSavingBackend(true);
    updateSettings({ executionBackendUrl: backendUrl.trim() });
    if (backendToken.trim()) await saveExecutionToken(backendToken.trim());
    setBackendToken('');
    setSavingBackend(false);
    Alert.alert(
      'Execution settings saved',
      backendUrl.trim()
        ? 'Agent commands will be sent to your remote runner. Make sure it is isolated from your host filesystem.'
        : 'No remote runner configured. The in-app sandbox shell supports a limited safe command set.',
    );
  };

  const confirmReset = (): void => {
    Alert.alert(
      'Erase all app data?',
      'This deletes every session, message, tool log, todo, checkpoint, setting, stored API key and the imported workspace. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Erase everything',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await resetAll();
              resetChatState();
              router.replace('/onboarding');
            })();
          },
        },
      ],
    );
  };

  const permissionCount = Object.values(settings.permissions).filter(Boolean).length;
  const sizeIndex = Math.max(
    0,
    TEXT_SIZE_OPTIONS.findIndex((option) => option.value === settings.textSize),
  );
  const currentSize = TEXT_SIZE_OPTIONS[sizeIndex] ?? TEXT_SIZE_OPTIONS[1];
  const changeTextSize = (delta: number): void => {
    const next = TEXT_SIZE_OPTIONS[Math.min(TEXT_SIZE_OPTIONS.length - 1, Math.max(0, sizeIndex + delta))];
    if (next) updateSettings({ textSize: next.value });
  };
  const language = LANGUAGES.find((entry) => entry.code === settings.language) ?? LANGUAGES[0];

  return (
    <Screen scroll edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colors.onSurface }]}>Settings</Text>
          <Text style={[styles.subtitle, { color: colors.onMuted }]}>
            Local-first configuration · API keys encrypted
          </Text>
        </View>
        <RajmaLogo size={38} />
      </View>

      <Card style={styles.profileCard} elevated>
        <View style={styles.profileRow}>
          <RajmaLogo size={48} />
          <View style={styles.profileText}>
            <Text style={[styles.profileName, { color: colors.onSurface }]}>Rajma Chawal</Text>
            <Text style={[styles.profileMeta, { color: colors.onMuted }]}>
              Rajma Chawal · v1.0.0 · Android
            </Text>
          </View>
          <Chip label="LOCAL-FIRST" tone="cyan" />
        </View>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>PROVIDER & MODEL</Text>
      <Card style={styles.providerCard}>
        <View style={styles.providerRow}>
          <ProviderGlyph id={settings.providerId} boxSize={40} size={19} />
          <View style={styles.providerText}>
            <Text style={[styles.providerName, { color: colors.onSurface }]}>{provider.name}</Text>
            <Text numberOfLines={1} style={[styles.providerModel, { color: colors.onMuted }]}>
              {settings.modelId || 'No model selected'}
            </Text>
          </View>
          <StatusDot
            tone={status ? (status.ok ? 'success' : 'danger') : config.apiKey ? 'accent' : 'muted'}
            label={status ? (status.ok ? 'ONLINE' : 'FAILED') : config.apiKey ? 'KEY SET' : 'SETUP'}
          />
        </View>
        <Text selectable numberOfLines={1} style={[styles.endpoint, { color: colors.outline }]}>
          {config.baseUrl}
        </Text>
        {status ? (
          <View style={styles.statusRow}>
            {status.ok ? (
              <CheckCircle2 color={colors.tertiary} size={13} />
            ) : (
              <XCircle color={colors.destructive} size={13} />
            )}
            <Text style={[styles.statusText, { color: status.ok ? colors.tertiary : colors.destructive }]}>
              {status.message} · {formatRelativeTime(status.checkedAt)}
            </Text>
          </View>
        ) : null}
        <View style={styles.inlineActions}>
          <Button
            label="Manage provider"
            onPress={() => router.push('/setup/provider')}
            variant="secondary"
            size="sm"
            style={styles.flexButton}
            icon={<SlidersHorizontal color={colors.onSurface} size={14} />}
          />
          <Button
            label="Test"
            onPress={() => void runTest()}
            loading={testing}
            variant="outline"
            size="sm"
            style={styles.testButton}
            icon={<RefreshCw color={colors.primary} size={13} />}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/setup/models')}
          style={styles.linkRow}
        >
          <Gauge color={colors.onMuted} size={14} />
          <Text style={[styles.linkText, { color: colors.onMuted }]}>Change active model</Text>
          <ChevronRight color={colors.outline} size={14} />
        </Pressable>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>APPEARANCE</Text>
      <Card style={styles.stack}>
        <View style={styles.appearanceRow}>
          {settings.theme === 'dark' ? (
            <Moon color={colors.primary} size={16} />
          ) : (
            <Sun color={colors.warning} size={16} />
          )}
          <Text style={[styles.rowLabel, { color: colors.onSurface }]}>Theme</Text>
          <Segmented
            compact
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            value={settings.theme}
            onChange={setTheme}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <View style={styles.appearanceRow}>
          <Type color={colors.primary} size={16} />
          <Text style={[styles.rowLabel, { color: colors.onSurface }]}>Text size</Text>
          <View style={styles.stepper}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease text size"
              accessibilityState={{ disabled: sizeIndex === 0 }}
              disabled={sizeIndex === 0}
              onPress={() => changeTextSize(-1)}
              style={[
                styles.stepButton,
                {
                  backgroundColor: colors.surfaceHigh,
                  borderColor: colors.border,
                  opacity: sizeIndex === 0 ? 0.4 : 1,
                },
              ]}
            >
              <Text style={[styles.stepText, { color: colors.onSurface }]}>−</Text>
            </Pressable>
            <Text style={[styles.stepValue, { color: colors.onMuted }]}>{currentSize?.label}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase text size"
              accessibilityState={{ disabled: sizeIndex === TEXT_SIZE_OPTIONS.length - 1 }}
              disabled={sizeIndex === TEXT_SIZE_OPTIONS.length - 1}
              onPress={() => changeTextSize(1)}
              style={[
                styles.stepButton,
                {
                  backgroundColor: colors.surfaceHigh,
                  borderColor: colors.border,
                  opacity: sizeIndex === TEXT_SIZE_OPTIONS.length - 1 ? 0.4 : 1,
                },
              ]}
            >
              <Text style={[styles.stepText, { color: colors.onSurface }]}>+</Text>
            </Pressable>
          </View>
        </View>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <View style={styles.appearanceRow}>
          <Text style={[styles.rowLabel, { color: colors.onSurface, flex: 1 }]}>Font</Text>
          <Segmented
            compact
            options={[
              { value: 'plex', label: 'Plex' },
              { value: 'system', label: 'System' },
              { value: 'mono', label: 'Mono' },
            ]}
            value={settings.fontChoice}
            onChange={(value) => updateSettings({ fontChoice: value })}
          />
        </View>
        <Text style={[styles.hint, { color: colors.onMuted }]}>
          {FONT_OPTIONS.find((option) => option.value === settings.fontChoice)?.description}
        </Text>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change app language"
          onPress={() => setLanguageOpen(true)}
          style={styles.appearanceRow}
        >
          <Languages color={colors.primary} size={16} />
          <Text style={[styles.rowLabel, { color: colors.onSurface, flex: 1 }]}>Language</Text>
          <Text style={[styles.stepValue, { color: colors.onMuted }]}>{language?.native}</Text>
          <ChevronRight color={colors.outline} size={14} />
        </Pressable>
        <Text style={[styles.hint, { color: colors.onMuted }]}>
          Language applies to the navigation, agent home and composer. Code and tool output
          stay in their original language.
        </Text>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>AGENT SAFETY</Text>
      <Card style={styles.stack}>
        <ToggleRow
          label="Approval gate"
          description="Pause before file writes, shell commands and network tools."
          value={settings.parameters.approvalGate}
          onValueChange={(value) => updateParameters({ approvalGate: value })}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <ToggleRow
          label="Auto-approve workspace reads"
          description="Read-only listing, reading and search run without prompts."
          value={settings.permissions.autoApproveReads}
          onValueChange={(value) => updatePermissions({ autoApproveReads: value })}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/tools/permissions')}
          style={styles.linkRow}
        >
          <ShieldCheck color={colors.tertiary} size={14} />
          <Text style={[styles.linkText, { color: colors.onMuted }]}>
            Permissions · {permissionCount}/5 enabled
          </Text>
          <ChevronRight color={colors.outline} size={14} />
        </Pressable>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>EXECUTION</Text>
      <Card style={styles.stack}>
        <View style={styles.inlineTitle}>
          <Server color={colors.secondary} size={15} />
          <Text style={[styles.rowLabel, { color: colors.onSurface }]}>Remote isolated runner</Text>
        </View>
        <Text style={[styles.hint, { color: colors.onMuted }]}>
          The in-app shell only runs a safe read-only command set. Configure an isolated runner to
          execute arbitrary commands such as npm, git or tests. The runner must expose
          <Text style={{ fontFamily: fonts.mono }}> POST /execute</Text> returning
          <Text style={{ fontFamily: fonts.mono }}> stdout, stderr, exitCode</Text>.
        </Text>
        <Input
          label="Runner URL"
          value={backendUrl}
          onChangeText={setBackendUrl}
          placeholder="https://runner.example.com"
          keyboardType="url"
          hint="Leave empty to use the in-app sandbox."
        />
        <Input
          label="Runner token"
          value={backendToken}
          onChangeText={setBackendToken}
          placeholder={settings.executionBackendToken ? 'Saved token · enter to replace' : 'Optional bearer token'}
          secureTextEntry
          hint="Stored in SecureStore, never persisted in settings or logs."
          right={<KeyRound color={colors.outline} size={14} />}
        />
        <Button
          label="Save execution settings"
          onPress={() => void saveBackend()}
          loading={savingBackend}
          variant="secondary"
          size="sm"
          fullWidth
        />
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>INTEGRATIONS</Text>
      <Card style={styles.stack}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/tools/mcp')}
          style={styles.navRow}
        >
          <Plug color={colors.primary} size={15} />
          <View style={styles.navText}>
            <Text style={[styles.navTitle, { color: colors.onSurface }]}>MCP tools</Text>
            <Text style={[styles.navMeta, { color: colors.onMuted }]}>
              {settings.mcpServers.length} configured servers
            </Text>
          </View>
          <ChevronRight color={colors.outline} size={15} />
        </Pressable>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(tabs)/skills')}
          style={styles.navRow}
        >
          <ShieldCheck color={colors.tertiary} size={15} />
          <View style={styles.navText}>
            <Text style={[styles.navTitle, { color: colors.onSurface }]}>Skills</Text>
            <Text style={[styles.navMeta, { color: colors.onMuted }]}>
              {settings.enabledSkills.length} enabled prompt modules
            </Text>
          </View>
          <ChevronRight color={colors.outline} size={15} />
        </Pressable>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>GITHUB</Text>
      <Card style={styles.stack}>
        <View style={styles.inlineTitle}>
          <GitBranch color={colors.primary} size={15} />
          <Text style={[styles.rowLabel, { color: colors.onSurface }]}>Repository push</Text>
        </View>
        <Text style={[styles.hint, { color: colors.onMuted }]}>
          Let the agent push the workspace to GitHub. Create a token at{' '}
          <Text style={{ fontFamily: fonts.mono }}>github.com/settings/tokens</Text> with{' '}
          <Text style={{ fontFamily: fonts.mono }}>repo</Text> scope (classic) or{' '}
          <Text style={{ fontFamily: fonts.mono }}>Contents: write</Text> (fine-grained). The token is
          stored in SecureStore and is never written to SQLite, logs, or the workspace.
        </Text>
        <Input
          label="Repository"
          value={githubRepo}
          onChangeText={setGithubRepo}
          placeholder="owner/repo"
          autoCapitalize="none"
          autoCorrect={false}
          hint="Also accepts https://github.com/owner/repo or .../tree/branch."
        />
        <Input
          label="Personal access token"
          value={githubPat}
          onChangeText={setGithubPat}
          placeholder={githubPatStored ? 'Saved token · enter to replace' : 'ghp_…'}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          hint="Needs read+write access to the repository contents."
          right={<KeyRound color={colors.outline} size={14} />}
        />
        <View style={styles.inlineActions}>
          <Button
            label="Save GitHub settings"
            onPress={() => void saveGitHub()}
            loading={savingGithub}
            variant="secondary"
            size="sm"
            style={styles.flexButton}
          />
          <Button
            label="Test"
            onPress={() => void runGitHubTest()}
            loading={testingGithub}
            variant="outline"
            size="sm"
            style={styles.testButton}
            icon={<RefreshCw color={colors.primary} size={13} />}
          />
        </View>
        {githubStatus ? (
          <View style={styles.statusRow}>
            {githubStatus.ok ? (
              <CheckCircle2 color={colors.tertiary} size={13} />
            ) : (
              <XCircle color={colors.destructive} size={13} />
            )}
            <Text
              selectable
              style={[
                styles.statusText,
                { color: githubStatus.ok ? colors.tertiary : colors.destructive },
              ]}
            >
              {githubStatus.message}
            </Text>
          </View>
        ) : null}
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>DATA & LIMITATIONS</Text>
      <Card style={styles.stack}>
        <View style={styles.dataRow}>
          <Text style={[styles.rowLabel, { color: colors.onSurface }]}>Local sessions</Text>
          <Text style={[styles.dataValue, { color: colors.onMuted }]}>{sessions.length}</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <View style={styles.dataRow}>
          <View style={styles.inlineTitle}>
            <HardDrive color={colors.secondary} size={15} />
            <Text style={[styles.rowLabel, { color: colors.onSurface }]}>Temporary cache</Text>
          </View>
          <Text style={[styles.dataValue, { color: colors.onMuted }]}>{formatBytes(cacheSize)}</Text>
        </View>
        <View style={styles.inlineActions}>
          <Button
            label="Clear cache"
            onPress={() => void clearCache()}
            loading={clearingCache}
            variant="outline"
            size="sm"
            style={styles.flexButton}
            icon={<Eraser color={colors.primary} size={13} />}
          />
          <Button
            label="Clean build artifacts"
            onPress={cleanWorkspace}
            loading={cleaningWorkspace}
            variant="outline"
            size="sm"
            style={styles.flexButton}
            icon={<Trash2 color={colors.primary} size={13} />}
          />
        </View>
        <Text style={[styles.hint, { color: colors.onMuted }]}>
          node_modules, .git, .expo, build, dist, android and ios are excluded from the workspace
          listing. Cleaning them frees device space without touching source files. The APK itself
          is compressed by the release build; runtime cleanup cannot shrink the installed binary.
        </Text>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Text style={[styles.hint, { color: colors.onMuted }]}>
          Sessions, messages, tool logs, todos, checkpoints and session file ownership live in an
          on-device SQLite database. API keys and runner tokens use SecureStore. There is no cloud
          sync in this build.
        </Text>
        <Button
          label="Erase all app data"
          onPress={confirmReset}
          variant="danger"
          size="sm"
          fullWidth
          icon={<Trash2 color={colors.destructive} size={14} />}
        />
      </Card>

      <View style={styles.about}>
        <Text style={[styles.aboutTitle, { color: colors.onMuted }]}>Honest limitations</Text>
        <Text style={[styles.aboutText, { color: colors.outline }]}>
          • The app cannot run arbitrary native commands on Android without a remote runner.{'\n'}
          • MCP servers can be configured, but this build does not yet proxy MCP tool calls.{'\n'}
          • Model catalogs, prices and capabilities are provider-dependent and may change.{'\n'}
          • Agent output can be wrong; review every diff before applying.
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            void Linking.openURL('https://github.com/rajmachawal/rajma-chawal-android').catch(() => undefined)
          }
        >
          <Text style={[styles.aboutLink, { color: colors.primary }]}>Project documentation →</Text>
        </Pressable>
        <Text style={[styles.version, { color: colors.outline }]}>
          Rajma Chawal · 1.0.0 · Expo SDK 58 · React Native 0.88
        </Text>
      </View>

      <Modal
        visible={languageOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLanguageOpen(false)}
      >
        <Pressable
          style={[styles.languageBackdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setLanguageOpen(false)}
        >
          <Pressable
            onPress={() => undefined}
            style={[styles.languageCard, { backgroundColor: colors.surfaceLow, borderColor: colors.border }]}
          >
            <Text style={[styles.languageTitle, { color: colors.onSurface }]}>App language</Text>
            {LANGUAGES.map((entry) => {
              const active = entry.code === settings.language;
              return (
                <Pressable
                  key={entry.code}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    updateSettings({ language: entry.code });
                    setLanguageOpen(false);
                  }}
                  style={[
                    styles.languageRow,
                    {
                      backgroundColor: active ? colors.accentSoft : 'transparent',
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.languageNative, { color: colors.onSurface }]}>{entry.native}</Text>
                  <Text style={[styles.languageLabel, { color: colors.outline }]}>{entry.label}</Text>
                  {active ? <Check color={colors.primary} size={16} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  titleBlock: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bold, fontSize: 25, letterSpacing: -0.4 },
  subtitle: { fontFamily: fonts.regular, fontSize: 11 },
  profileCard: { marginBottom: spacing.lg },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileText: { flex: 1, gap: 2 },
  profileName: { fontFamily: fonts.semibold, fontSize: 17 },
  profileMeta: { fontFamily: fonts.mono, fontSize: 9.5 },
  sectionLabel: {
    fontFamily: fonts.monoSemibold,
    fontSize: 9,
    letterSpacing: 1.1,
    marginTop: 6,
    marginBottom: 8,
  },
  providerCard: { gap: 9, marginBottom: spacing.md },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  providerText: { flex: 1, gap: 2 },
  providerName: { fontFamily: fonts.semibold, fontSize: 14 },
  providerModel: { fontFamily: fonts.mono, fontSize: 10 },
  endpoint: { fontFamily: fonts.mono, fontSize: 9.5 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusText: { fontFamily: fonts.mono, fontSize: 9, flex: 1 },
  inlineActions: { flexDirection: 'row', gap: 8 },
  flexButton: { flex: 1 },
  testButton: { minWidth: 92 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    minHeight: 36,
  },
  linkText: { fontFamily: fonts.medium, fontSize: 11.5, flex: 1 },
  appearanceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontFamily: fonts.monoSemibold, fontSize: 15, lineHeight: 18 },
  stepValue: { fontFamily: fonts.mono, fontSize: 10, minWidth: 64, textAlign: 'center' },
  rowLabel: { fontFamily: fonts.medium, fontSize: 13 },
  stack: { gap: 10, marginBottom: spacing.md },
  divider: { height: 1 },
  inlineTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hint: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 40 },
  navText: { flex: 1, gap: 2 },
  navTitle: { fontFamily: fonts.medium, fontSize: 12.5 },
  navMeta: { fontFamily: fonts.regular, fontSize: 10 },
  dataRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dataValue: { fontFamily: fonts.monoSemibold, fontSize: 12 },
  about: { paddingVertical: spacing.lg, paddingBottom: spacing.xxl, gap: 8 },
  aboutTitle: { fontFamily: fonts.semibold, fontSize: 12 },
  aboutText: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 16 },
  aboutLink: { fontFamily: fonts.medium, fontSize: 11 },
  version: { fontFamily: fonts.mono, fontSize: 8.5, marginTop: 4 },
  languageBackdrop: { flex: 1, justifyContent: 'center', padding: 20 },
  languageCard: { borderWidth: 1, borderRadius: radius.lg, padding: 14, gap: 6 },
  languageTitle: { fontFamily: fonts.semibold, fontSize: 18, marginBottom: 6 },
  languageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  languageNative: { fontFamily: fonts.medium, fontSize: 13, flex: 1 },
  languageLabel: { fontFamily: fonts.mono, fontSize: 9.5 },
});
