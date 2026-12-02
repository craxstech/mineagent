import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  ArrowUp,
  AtSign,
  Flame,
  Paperclip,
  Search,
  Square,
  X,
} from 'lucide-react-native';
import type { AgentMode, EffortLevel } from '@/types';
import { useTheme } from '@/hooks/useTheme';
import { useSettingsStore } from '@/stores/settingsStore';
import { listWorkspace, type WorkspaceEntry } from '@/lib/storage/workspace';
import { clamp } from '@/utils/format';
import { useTranslation } from '@/lib/i18n';

interface ComposerProps {
  onSend: (text: string, mode: AgentMode, attachments: string[]) => void | Promise<void>;
  onStop: () => void;
  streaming: boolean;
  disabled?: boolean;
  onCommand?: (command: string) => void;
}

interface SlashCommand {
  command: string;
  label: string;
  description: string;
  route?: string;
  action?: 'new' | 'export' | 'stop' | 'clear';
}

const SLASH_COMMANDS: SlashCommand[] = [
  { command: '/new', label: 'New session', description: 'Start a fresh conversation', action: 'new' },
  { command: '/sessions', label: 'Sessions', description: 'Browse saved sessions', route: '/(tabs)/sessions' },
  { command: '/workspace', label: 'Workspace', description: 'Browse project files', route: '/(tabs)/workspace' },
  { command: '/diff', label: 'Diff Inspector', description: 'Review proposed changes', route: '/workspace/diff' },
  { command: '/terminal', label: 'Terminal', description: 'Open the Linux / sandbox shell', route: '/workspace/terminal' },
  { command: '/palette', label: 'Command palette', description: 'Jump to any screen or action', route: '/command-palette' },
  { command: '/permissions', label: 'Permissions', description: 'Review tool permissions', route: '/tools/permissions' },
  { command: '/settings', label: 'Settings', description: 'Provider, model, text and language', route: '/(tabs)/settings' },
  { command: '/export', label: 'Export session', description: 'Share this conversation as Markdown', action: 'export' },
  { command: '/clear', label: 'Clear input', description: 'Clear the composer', action: 'clear' },
  { command: '/stop', label: 'Stop generation', description: 'Cancel the current response', action: 'stop' },
];

const MODE_OPTIONS: Array<{ value: AgentMode; label: string }> = [
  { value: 'ask', label: 'Ask' },
  { value: 'agent', label: 'Agent' },
  { value: 'plan', label: 'Plan' },
];

const EFFORT_OPTIONS: Array<{ value: EffortLevel; label: string; hint: string }> = [
  { value: 'low', label: 'Low', hint: 'Fast, fewer tool rounds' },
  { value: 'medium', label: 'Med', hint: 'Balanced tool budget' },
  { value: 'high', label: 'High', hint: 'Deep planning and more rounds' },
];

export function Composer({ onSend, onStop, streaming, disabled = false, onCommand }: ComposerProps): React.ReactElement {
  const { colors, fonts, radius } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const settings = useSettingsStore((state) => state.settings);
  const updateParameters = useSettingsStore((state) => state.updateParameters);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<AgentMode>('agent');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [inputHeight, setInputHeight] = useState(44);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerMode, setPickerMode] = useState<'attach' | 'mention'>('attach');
  const [files, setFiles] = useState<WorkspaceEntry[]>([]);
  const [fileQuery, setFileQuery] = useState('');
  const [effortOpen, setEffortOpen] = useState(false);

  const effort = settings.parameters.reasoningBudget;
  const effortLabel = EFFORT_OPTIONS.find((option) => option.value === effort)?.label ?? 'Med';

  const slashMatches = useMemo(() => {
    if (!text.startsWith('/') || text.includes('\n')) return [];
    const query = text.toLowerCase();
    return SLASH_COMMANDS.filter(
      (entry) => entry.command.startsWith(query) || entry.label.toLowerCase().includes(query.slice(1)),
    ).slice(0, 6);
  }, [text]);

  const openPicker = async (kind: 'attach' | 'mention'): Promise<void> => {
    setPickerMode(kind);
    setFileQuery('');
    setPickerVisible(true);
    try {
      const entries = await listWorkspace('', true, 200);
      setFiles(entries.filter((entry) => !entry.isDirectory).slice(0, 120));
    } catch {
      setFiles([]);
    }
  };

  const filteredFiles = useMemo(() => {
    const query = fileQuery.toLowerCase();
    if (!query) return files;
    return files.filter((file) => file.path.toLowerCase().includes(query));
  }, [fileQuery, files]);

  const runSlash = (entry: SlashCommand): void => {
    setText('');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (entry.route) {
      router.push(entry.route as never);
      return;
    }
    if (entry.action === 'new') {
      onCommand?.('new');
      return;
    }
    if (entry.action === 'export') {
      onCommand?.('export');
      return;
    }
    if (entry.action === 'stop') {
      onStop();
      return;
    }
    if (entry.action === 'clear') {
      setText('');
    }
  };

  const submit = async (): Promise<void> => {
    const trimmed = text.trim();
    if (streaming) return;
    if (trimmed.startsWith('/') && !trimmed.includes(' ')) {
      const command = SLASH_COMMANDS.find((entry) => entry.command === trimmed);
      if (command) {
        runSlash(command);
        return;
      }
    }
    if (!trimmed) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const usedAttachments = attachments;
    setText('');
    setAttachments([]);
    setInputHeight(44);
    await onSend(trimmed, mode, usedAttachments);
  };

  const cycleEffort = (): void => {
    const index = EFFORT_OPTIONS.findIndex((option) => option.value === effort);
    const next = EFFORT_OPTIONS[(index + 1) % EFFORT_OPTIONS.length]?.value ?? 'medium';
    void Haptics.selectionAsync();
    updateParameters({ reasoningBudget: next });
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {slashMatches.length > 0 ? (
        <View style={[styles.slashMenu, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}>
          {slashMatches.map((entry) => (
            <Pressable
              key={entry.command}
              accessibilityRole="button"
              onPress={() => runSlash(entry)}
              style={({ pressed }) => [
                styles.slashRow,
                { backgroundColor: pressed ? colors.surfaceHighest : 'transparent' },
              ]}
            >
              <Text style={[styles.slashCommand, { color: colors.primary, fontFamily: fonts.monoSemibold }]}>
                {entry.command}
              </Text>
              <Text style={[styles.slashLabel, { color: colors.onSurface, fontFamily: fonts.medium }]}>
                {entry.label}
              </Text>
              <Text numberOfLines={1} style={[styles.slashDescription, { color: colors.outline, fontFamily: fonts.regular }]}>
                {entry.description}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {attachments.length > 0 ? (
        <View style={styles.attachmentRow}>
          {attachments.map((attachment) => (
            <View
              key={attachment}
              style={[styles.attachmentChip, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}
            >
              <Text numberOfLines={1} style={[styles.attachmentText, { color: colors.onMuted, fontFamily: fonts.mono }]}>
                {attachment}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${attachment}`}
                onPress={() => setAttachments((current) => current.filter((item) => item !== attachment))}
              >
                <X color={colors.outline} size={12} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <View style={[styles.composerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('agent.placeholder')}
          placeholderTextColor={colors.outline}
          multiline
          textAlignVertical="top"
          onContentSizeChange={(event) => {
            setInputHeight(clamp(event.nativeEvent.contentSize.height + 10, 44, 136));
          }}
          style={[
            styles.input,
            { color: colors.onSurface, height: inputHeight, fontFamily: fonts.regular },
          ]}
        />
        <View style={styles.footer}>
          <View style={styles.modes}>
            {MODE_OPTIONS.map((option) => {
              const active = option.value === mode;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setMode(option.value);
                  }}
                  style={[
                    styles.modeChip,
                    { backgroundColor: active ? colors.primary : 'transparent', borderRadius: radius.full },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.onPrimary : colors.onMuted,
                      fontFamily: active ? fonts.semibold : fonts.medium,
                      fontSize: 10.5,
                    }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Reasoning effort: ${effortLabel}`}
              onPress={() => setEffortOpen(true)}
              style={[styles.effort, { backgroundColor: colors.surfaceHigh, borderColor: colors.border, borderRadius: radius.full }]}
            >
              <Flame color={colors.primary} size={12} />
              <Text style={[styles.effortText, { color: colors.onMuted, fontFamily: fonts.monoMedium }]}>
                {effortLabel}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mention a workspace file"
              onPress={() => void openPicker('mention')}
              style={styles.iconButton}
            >
              <AtSign color={colors.onMuted} size={16} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Attach files"
              onPress={() => void openPicker('attach')}
              style={styles.iconButton}
            >
              <Paperclip color={colors.onMuted} size={16} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={streaming ? 'Stop generation' : 'Send message'}
              accessibilityState={{ disabled: disabled || (!streaming && !text.trim()) }}
              disabled={disabled || (!streaming && !text.trim())}
              onPress={() => {
                if (streaming) onStop();
                else void submit();
              }}
              style={[
                styles.sendButton,
                {
                  backgroundColor: streaming ? colors.destructive : colors.primary,
                  opacity: disabled || (!streaming && !text.trim()) ? 0.4 : 1,
                },
              ]}
            >
              {streaming ? (
                <Square color={colors.onPrimary} size={14} fill={colors.onPrimary} />
              ) : (
                <ArrowUp color={colors.onPrimary} size={17} strokeWidth={2.5} />
              )}
            </Pressable>
          </View>
        </View>
      </View>

      <Modal visible={effortOpen} transparent animationType="fade" onRequestClose={() => setEffortOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setEffortOpen(false)}>
          <Pressable
            onPress={() => undefined}
            style={[styles.effortCard, { backgroundColor: colors.surfaceLow, borderColor: colors.border }]}
          >
            <Text style={[styles.effortTitle, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
              Reasoning effort
            </Text>
            <Text style={[styles.effortBody, { color: colors.onMuted, fontFamily: fonts.regular }]}>
              Effort sets the tool-round budget and is forwarded to providers that support reasoning_effort.
            </Text>
            {EFFORT_OPTIONS.map((option) => {
              const active = option.value === effort;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    updateParameters({ reasoningBudget: option.value });
                    setEffortOpen(false);
                  }}
                  style={[
                    styles.effortRow,
                    {
                      backgroundColor: active ? colors.accentSoft : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <View style={styles.effortRowText}>
                    <Text style={[styles.effortRowLabel, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
                      {option.label}
                    </Text>
                    <Text style={[styles.effortRowHint, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                      {option.hint}
                    </Text>
                  </View>
                  {active ? <Flame color={colors.primary} size={16} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={pickerVisible} transparent animationType="fade" onRequestClose={() => setPickerVisible(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setPickerVisible(false)}>
          <Pressable
            style={[styles.pickerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => undefined}
          >
            <View style={styles.pickerHeader}>
              <Text style={[styles.pickerTitle, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
                {pickerMode === 'mention' ? 'Mention a file' : 'Attach a file'}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setPickerVisible(false)}>
                <X color={colors.onMuted} size={18} />
              </Pressable>
            </View>
            <View style={[styles.searchRow, { backgroundColor: colors.surfaceLow, borderColor: colors.border }]}>
              <Search color={colors.outline} size={14} />
              <TextInput
                value={fileQuery}
                onChangeText={setFileQuery}
                placeholder="Filter workspace files"
                placeholderTextColor={colors.outline}
                style={[styles.searchInput, { color: colors.onSurface, fontFamily: fonts.regular }]}
              />
            </View>
            <FlatList
              data={filteredFiles}
              keyExtractor={(item) => item.path}
              style={styles.fileList}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={[styles.emptyText, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                  No files yet. Import a project from the Workspace tab.
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (pickerMode === 'attach') {
                      setAttachments((current) =>
                        current.includes(item.path) || current.length >= 5 ? current : [...current, item.path],
                      );
                    } else {
                      setText((current) => `${current}${current.endsWith(' ') || current.length === 0 ? '' : ' '}@${item.path} `);
                    }
                    setPickerVisible(false);
                  }}
                  style={({ pressed }) => [
                    styles.fileRow,
                    { backgroundColor: pressed ? colors.surfaceHigh : 'transparent' },
                  ]}
                >
                  <Text numberOfLines={1} style={[styles.filePath, { color: colors.onSurface, fontFamily: fonts.mono }]}>
                    {item.path}
                  </Text>
                  <Text style={[styles.fileSize, { color: colors.outline, fontFamily: fonts.mono }]}>{item.size}B</Text>
                </Pressable>
              )}
            />
            <Text style={[styles.pickerHint, { color: colors.outline, fontFamily: fonts.regular }]}>
              Attachments are read into the prompt; agent tools stay sandboxed to the workspace.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 6,
  },
  slashMenu: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 2,
  },
  slashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  slashCommand: { fontSize: 11, width: 72 },
  slashLabel: { fontSize: 12 },
  slashDescription: { fontSize: 10, flex: 1 },
  attachmentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  attachmentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '80%',
  },
  attachmentText: { fontSize: 10, flexShrink: 1 },
  composerCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingTop: 2,
    paddingBottom: 6,
    gap: 2,
  },
  input: {
    fontSize: 14.5,
    lineHeight: 21,
    paddingTop: 8,
    paddingBottom: 2,
  },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  modes: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  modeChip: { paddingHorizontal: 9, paddingVertical: 5, minHeight: 30, justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  effort: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 7,
    height: 30,
    marginRight: 2,
  },
  effortText: { fontSize: 9.5 },
  iconButton: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { flex: 1, justifyContent: 'flex-end', padding: 14 },
  effortCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 8 },
  effortTitle: { fontSize: 18 },
  effortBody: { fontSize: 11.5, lineHeight: 17, marginBottom: 2 },
  effortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    padding: 10,
  },
  effortRowText: { flex: 1, gap: 1 },
  effortRowLabel: { fontSize: 13 },
  effortRowHint: { fontSize: 10.5 },
  pickerCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    maxHeight: '72%',
  },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerTitle: { fontSize: 15 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 38,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 6 },
  fileList: { maxHeight: 320 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 8 },
  filePath: { fontSize: 11, flex: 1 },
  fileSize: { fontSize: 9 },
  emptyText: { fontSize: 12, textAlign: 'center', paddingVertical: 24 },
  pickerHint: { fontSize: 10, lineHeight: 14 },
});
