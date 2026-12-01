import React, { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  ArrowRight,
  ChevronRight,
  SquareTerminal,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import { resolveExecutionBackend, type CommandResult } from '@/lib/terminal/backend';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Chip } from '@/components/ui/Chip';
import { formatDuration } from '@/utils/format';
import { uid } from '@/utils/id';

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

export default function TerminalScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const remoteUrl = useSettingsStore((state) => state.settings.executionBackendUrl);
  const tokenStored = useSettingsStore((state) => state.settings.executionBackendToken);
  const [command, setCommand] = useState('');
  const [entries, setEntries] = useState<TerminalEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const backend = resolveExecutionBackend(remoteUrl);
  const remote = Boolean(remoteUrl.trim());

  const run = async (value: string): Promise<void> => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setCommand('');
    const result = await backend.run(trimmed, {});
    if (result.clear) {
      setEntries([]);
    } else {
      setEntries((current) => [...current.slice(-40), { id: uid('term'), command: trimmed, result }]);
    }
    setBusy(false);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  return (
    <Screen padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="Terminal"
          subtitle={remote ? 'Remote isolated runner' : 'In-app sandbox shell'}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear terminal"
              onPress={() => setEntries([])}
              style={[styles.clearButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Trash2 color={colors.onMuted} size={16} />
            </Pressable>
          }
        />
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.backendPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {remote ? (
            <Wifi color={colors.secondary} size={12} />
          ) : (
            <WifiOff color={colors.warning} size={12} />
          )}
          <Text style={[styles.backendText, { color: colors.onSurface }]}>{backend.label}</Text>
          <Chip label={remote ? 'REMOTE' : 'SANDBOX'} tone={remote ? 'cyan' : 'warning'} />
        </View>
        <Text style={[styles.tokenState, { color: colors.outline }]}>
          {remote ? (tokenStored ? 'token stored' : 'no token') : 'no native shell'}
        </Text>
      </View>

      <ScrollView
        ref={scrollRef}
        style={[styles.terminal, { backgroundColor: colors.terminalBackground, borderColor: colors.border }]}
        contentContainerStyle={styles.terminalContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        <Text style={styles.banner}>
          <Text style={{ color: TERMINAL_PROMPT }}>Rajma Chawal</Text> · workspace terminal
        </Text>
        <Text style={[styles.bannerMuted, { color: TERMINAL_MUTED }]}>
          {remote
            ? `Commands are POSTed to ${remoteUrl}/execute. Your runner is responsible for isolation.`
            : 'The in-app shell supports help, pwd, ls, tree, cat, head, tail, wc, echo, date, whoami and clear. Shell operators are rejected.'}
        </Text>
        <Text style={[styles.bannerMuted, { color: TERMINAL_MUTED }]}>
          Type <Text style={{ color: TERMINAL_CYAN }}>help</Text> to get started. Arbitrary commands
          need a remote runner in Settings → Execution.
        </Text>
        <View style={styles.bannerDivider} />

        {entries.length === 0 ? (
          <Text style={[styles.bannerMuted, { color: TERMINAL_MUTED }]}>
            (no commands yet)
          </Text>
        ) : null}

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

        {busy ? <Text style={[styles.running, { color: TERMINAL_CYAN }]}>running…</Text> : null}
      </ScrollView>

      <View style={styles.quickRow}>
        {['help', 'ls', 'tree', 'date', 'whoami'].map((quick) => (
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

      {!remote ? (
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
      ) : null}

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
