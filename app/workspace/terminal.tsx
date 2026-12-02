import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Cloud,
  Download,
  Globe,
  GitBranch,
  HardDrive,
  RefreshCw,
  SquareTerminal,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import { resolveExecutionBackend, resolveBundledBackend, type CommandResult } from '@/lib/terminal/backend';
import {
  getBundledLinuxSize,
  getBundledLinuxState,
  initBundledLinux,
  isBundledLinuxAvailable,
} from '@/lib/terminal/bundled-linux';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Chip } from '@/components/ui/Chip';
import { Button } from '@/components/ui/Button';
import { formatBytes, formatDuration } from '@/utils/format';
import { uid } from '@/utils/id';
import { listWorkspace } from '@/lib/storage/workspace';
import { downloadWorkspaceZip, pushToGitHub } from '@/lib/export/github';

interface TerminalEntry {
  id: string;
  command: string;
  result: CommandResult;
}

const TERMINAL_TEXT = '#dbe6ea';
const TERMINAL_MUTED = '#7c8d95';
const TERMINAL_GREEN = '#4be177';
const TERMINAL_RED = '#ff8b8b';
const TERMINAL_CYAN = '#47fce1';
const TERMINAL_PROMPT = '#cabeff';

type BackendMode = 'sandbox' | 'bundled' | 'remote';

export default function TerminalScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const remoteUrl = useSettingsStore((state) => state.settings.executionBackendUrl);
  const tokenStored = useSettingsStore((state) => state.settings.executionBackendToken);
  const [command, setCommand] = useState('');
  const [entries, setEntries] = useState<TerminalEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [backendMode, setBackendMode] = useState<BackendMode>('sandbox');
  const [bundledLoading, setBundledLoading] = useState(false);
  const [bundledSize, setBundledSize] = useState<{ proot: number; rootfs: number } | null>(null);
  const [pushStage, setPushStage] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Check bundled Linux availability on mount
  useEffect(() => {
    const check = async () => {
      const available = await isBundledLinuxAvailable();
      if (available) {
        setBackendMode('bundled');
        const size = await getBundledLinuxSize();
        setBundledSize(size);
      }
    };
    check();
  }, []);

  const remote = useMemo(() => Boolean(remoteUrl.trim()), [remoteUrl]);

  // Determine which backend to use
  const effectiveBackend = useMemo(() => {
    if (remote && backendMode === 'remote') {
      return { name: 'remote', url: remoteUrl, label: 'Remote runner' };
    }
    if (backendMode === 'bundled') {
      return { name: 'bundled', label: 'Bundled Linux' };
    }
    return { name: 'sandbox', label: 'In-app sandbox' };
  }, [remote, remoteUrl, backendMode]);

  const run = async (value: string): Promise<void> => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setCommand('');

    let result: CommandResult;

    if (backendMode === 'bundled') {
      const bundledBackend = await resolveBundledBackend();
      result = await bundledBackend.run(trimmed, {});
    } else {
      const backend = resolveExecutionBackend(remoteUrl);
      result = await backend.run(trimmed, {});
    }

    if (result.clear) {
      setEntries([]);
    } else {
      setEntries((current) => [...current.slice(-40), { id: uid('term'), command: trimmed, result }]);
    }
    setBusy(false);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const initBundled = async (): Promise<void> => {
    setBundledLoading(true);
    try {
      const success = await initBundledLinux();
      const state = await getBundledLinuxState();
      setBundledSize(await getBundledLinuxSize());
      if (success) {
        setBackendMode('bundled');
        Alert.alert(
          'Bundled Linux ready',
          'Alpine and proot are extracted on this device. Commands run inside proot with the workspace mounted at /workspace; pip/npm/git packages are not included in the image.',
        );
      } else {
        Alert.alert(
          'Bundled Linux unavailable',
          state.reason ??
            'The native shell host could not prepare the bundled image. The in-app sandbox and remote runner still work.',
        );
      }
    } catch (e) {
      Alert.alert(
        'Init failed',
        e instanceof Error ? e.message : 'Could not initialize bundled Linux.',
      );
    }
    setBundledLoading(false);
  };

  const handleExport = async (): Promise<void> => {
    setBusy(true);
    try {
      const result = await downloadWorkspaceZip();
      const skipped = result.skipped.length;
      Alert.alert(
        'Workspace exported',
        skipped > 0
          ? `${result.files} file(s) packaged as ZIP. ${skipped} binary file(s) were skipped because the workspace reader is text-only.`
          : `${result.files} file(s) packaged as ZIP.`,
      );
    } catch (e) {
      Alert.alert(
        'Export failed',
        e instanceof Error ? e.message : 'Could not export workspace.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePushGitHub = async (): Promise<void> => {
    const { getGitHubConfig, pushToGitHub } = await import('@/lib/export/github');
    const config = await getGitHubConfig();

    if (!config.repo) {
      Alert.alert(
        'GitHub not configured',
        'Add a repository (owner/repo) in Settings → GitHub, then save.',
      );
      router.push('/(tabs)/settings');
      return;
    }
    if (!config.pat) {
      Alert.alert(
        'GitHub not configured',
        'Add a personal access token with repo write scope in Settings → GitHub, then save.',
      );
      router.push('/(tabs)/settings');
      return;
    }

    setBusy(true);
    setPushStage('Preparing push');
    try {
      const result = await pushToGitHub('Push from Rajma Chawal terminal', {
        onProgress: (progress) => {
          if (progress.stage === 'blobs') {
            setPushStage(`Uploading files ${progress.done}/${progress.total}`);
          } else if (progress.stage === 'tree') {
            setPushStage('Building commit tree');
          } else if (progress.stage === 'commit') {
            setPushStage('Creating commit');
          } else if (progress.stage === 'ref') {
            setPushStage('Updating branch');
          }
        },
      });
      Alert.alert(result.success ? 'Pushed' : 'Push failed', result.message);
    } catch (e) {
      Alert.alert(
        'Push failed',
        e instanceof Error ? e.message : 'Check the token and repository, then try again.',
      );
    } finally {
      setPushStage(null);
      setBusy(false);
    }
  };

  const handleTerminalSelect = (): void => {
    const modes: BackendMode[] = ['sandbox', 'bundled', 'remote'];
    const idx = modes.indexOf(backendMode);
    const nextMode = modes[(idx + 1) % modes.length];
    setBackendMode(nextMode);
  };

  const remoteLabel = remote && backendMode === 'remote';

  return (
    <Screen padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="Terminal"
          subtitle={effectiveBackend.label}
          right={
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear terminal"
                onPress={() => setEntries([])}
                style={[styles.clearButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Trash2 color={colors.onMuted} size={16} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Export workspace"
                onPress={handleExport}
                style={[styles.clearButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Download color={colors.primary} size={16} />
              </Pressable>
            </View>
          }
        />
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.backendPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {remoteLabel ? (
            <Wifi color={colors.secondary} size={12} />
          ) : backendMode === 'bundled' ? (
            <HardDrive color={colors.secondary} size={12} />
          ) : (
            <WifiOff color={colors.warning} size={12} />
          )}
          <Text style={[styles.backendText, { color: colors.onSurface }]}>{effectiveBackend.label}</Text>
          {remoteLabel && (
            <Chip label="REMOTE" tone="cyan" />
          )}
          {backendMode === 'bundled' && (
            <Chip label="BUNDLED" tone="success" />
          )}
          {backendMode === 'sandbox' && !remoteUrl.trim() && !remoteLabel && (
            <Chip label="SANDBOX" tone="warning" />
          )}
        </View>
        <Text style={[styles.tokenState, { color: colors.outline }]}>
          {remoteLabel ? (tokenStored ? 'token stored' : 'no token') 
            : bundledSize ? `Linux: ${formatBytes(bundledSize.rootfs + bundledSize.proot)}` 
            : 'bundled: init'}
        </Text>
      </View>

      <View style={styles.backendSelector}>
        <Pressable
          accessibilityRole="button"
          onPress={handleTerminalSelect}
          style={[styles.selectorButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.selectorText, { color: colors.onSurface }]}>{effectiveBackend.label}</Text>
          <ChevronDown color={colors.outline} size={14} />
        </Pressable>
        {backendMode === 'bundled' && (
          <Pressable
            accessibilityRole="button"
            onPress={handlePushGitHub}
            style={[styles.gitButton, { backgroundColor: colors.accentSoft, borderColor: colors.primaryContainer }]}
          >
            <GitBranch color={colors.primary} size={14} />
            <Text style={[styles.selectorText, { color: colors.onMuted }]}>Push to GitHub</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        style={[styles.terminal, { backgroundColor: colors.terminalBackground, borderColor: colors.border }]}
        contentContainerStyle={styles.terminalContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        <Text style={styles.banner}>
          <Text style={{ color: TERMINAL_PROMPT }}>Rajma Chawal</Text> · {effectiveBackend.label}
        </Text>
        <Text style={[styles.bannerMuted, { color: TERMINAL_MUTED }]}>
          {remoteLabel
            ? `Commands are POSTed to ${remoteUrl}/execute. Your runner is responsible for isolation.`
            : backendMode === 'bundled'
            ? 'Alpine/proot runs through the RajmaShell native host with the workspace mounted at /workspace. The image ships busybox-style tools, not npm, git or node.'
            : 'Sandbox shell: ls, tree, cat, head, tail, wc, grep, find, du, sort, uniq, mkdir, touch, cp, mv, rm, clean, pipes and > redirects. npm, git and node need Bundled Linux or a remote runner.'}
        </Text>
        <Text style={[styles.bannerMuted, { color: TERMINAL_MUTED }]}>
          Type <Text style={{ color: TERMINAL_CYAN }}>help</Text> for command help.
        </Text>
        <View style={styles.bannerDivider} />

        {entries.length === 0 ? (
          <Text style={[styles.bannerMuted, { color: TERMINAL_MUTED }]}>
            (no commands yet)
          </Text>
        ) : null}

        {/* Render entries would go here - but we need to handle the backend property properly */}
        {entries.map((entry) => (
          <View key={entry.id} style={styles.entry}>
            <View style={styles.commandRow}>
              <Text style={styles.prompt}>rajma@workspace</Text>
              <Text style={[styles.promptPath, { color: TERMINAL_MUTED }]}>~</Text>
              <Text style={styles.promptSymbol}>$</Text>
              <Text selectable style={styles.commandText}>
                {entry.command}
              </Text>
            </View>
            {entry.result.stdout ? (
              <Text selectable style={styles.stdout}>
                {entry.result.stdout}
              </Text>
            ) : null}
            {entry.result.stderr ? (
              <Text selectable style={[styles.stderr, { color: TERMINAL_RED }]}>
                {entry.result.stderr}
              </Text>
            ) : null}
            <Text style={[styles.exitMeta, { color: entry.result.exitCode === 0 ? TERMINAL_GREEN : TERMINAL_RED }]}>
              exit {entry.result.exitCode} · {formatDuration(entry.result.durationMs)} · {entry.result.backend}
            </Text>
          </View>
        ))}

        {busy ? (
        <View style={styles.runningRow}>
          <ActivityIndicator size="small" color={TERMINAL_CYAN} />
          <Text style={[styles.running, { color: TERMINAL_CYAN }]}>
            {pushStage ?? 'running…'}
          </Text>
        </View>
      ) : null}
      </ScrollView>

      <View style={styles.quickRow}>
        {['help', 'ls', 'pwd', 'cat package.json', 'date', 'whoami'].map((quick) => (
          <Pressable
            key={quick}
            accessibilityRole="button"
            onPress={() => void run(quick)}
            style={[styles.quickChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.quickText, { color: colors.onMuted }]}>{quick}</Text>
          </Pressable>
        ))}
      </View>

      {!remote && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(tabs)/settings')}
          style={[styles.remoteHint, { backgroundColor: colors.accentSoft, borderColor: colors.primaryContainer }]}
        >
          <SquareTerminal color={colors.primary} size={14} />
          <Text style={[styles.remoteText, { color: colors.onMuted }]}>
            Need npm, git or tests? Configure an isolated remote runner.
          </Text>
          <ChevronRight color={colors.primary} size={14} />
        </Pressable>
      )}

      {backendMode !== 'bundled' && (
        <View style={styles.initRow}>
          <Button
            label="Init bundled Linux"
            onPress={initBundled}
            loading={bundledLoading}
            size="sm"
            icon={<HardDrive color={colors.onPrimary} size={14} />}
          />
        </View>
      )}

      <View style={[styles.inputRow, { backgroundColor: colors.terminalBackground, borderColor: colors.border }]}>
        <Text style={styles.inputPrompt}>$</Text>
        <TextInput
          value={command}
          onChangeText={setCommand}
          onSubmitEditing={() => void run(command)}
          placeholder="Type a command…"
          placeholderTextColor={TERMINAL_MUTED}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          editable={!busy}
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Run command"
          onPress={() => void run(command)}
          disabled={!command.trim() || busy}
          style={[
            styles.runButton,
            { backgroundColor: colors.primary, opacity: !command.trim() || busy ? 0.4 : 1 },
          ]}
        >
          <ArrowRight color={colors.onPrimary} size={16} />
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  clearButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: 8,
  },
  backendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  backendText: { fontFamily: fonts.medium, fontSize: 10 },
  tokenState: { fontFamily: fonts.mono, fontSize: 8.5 },
  backendSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  selectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  gitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  selectorText: { fontFamily: fonts.mono, fontSize: 9 },
  initRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  terminal: {
    flex: 1,
    marginHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  terminalContent: { padding: 12, paddingBottom: 24, gap: 5 },
  banner: { fontFamily: fonts.monoSemibold, fontSize: 11, color: TERMINAL_TEXT },
  bannerMuted: { fontFamily: fonts.mono, fontSize: 9.5, lineHeight: 15 },
  bannerDivider: { height: 1, backgroundColor: '#1b242b', marginVertical: 8 },
  entry: { gap: 4, marginBottom: 4 },
  commandRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  prompt: { fontFamily: fonts.monoSemibold, fontSize: 10, color: TERMINAL_PROMPT },
  promptPath: { fontFamily: fonts.mono, fontSize: 10 },
  promptSymbol: { fontFamily: fonts.monoSemibold, fontSize: 10, color: TERMINAL_GREEN },
  commandText: { fontFamily: fonts.mono, fontSize: 10.5, color: TERMINAL_TEXT, flexShrink: 1 },
  stdout: { fontFamily: fonts.mono, fontSize: 9.5, lineHeight: 15, color: TERMINAL_TEXT },
  stderr: { fontFamily: fonts.mono, fontSize: 9.5, lineHeight: 15 },
  exitMeta: { fontFamily: fonts.mono, fontSize: 8 },
  running: { fontFamily: fonts.mono, fontSize: 9.5 },
  runningRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quickRow: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexWrap: 'wrap',
  },
  quickChip: {
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  quickText: { fontFamily: fonts.mono, fontSize: 9 },
  remoteHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: 9,
  },
  remoteText: { flex: 1, fontFamily: fonts.regular, fontSize: 9.5, lineHeight: 14 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingLeft: 10,
    paddingRight: 5,
    height: 46,
  },
  inputPrompt: { fontFamily: fonts.monoSemibold, fontSize: 12, color: TERMINAL_GREEN },
  input: { flex: 1, fontFamily: fonts.mono, fontSize: 11, color: TERMINAL_TEXT, paddingVertical: 6 },
  runButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});