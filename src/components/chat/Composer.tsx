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
import * as Haptics from 'expo-haptics';
import {
  ArrowUp,
  AtSign,
  FilePlus2,
  Paperclip,
  Search,
  Square,
  X,
} from 'lucide-react-native';
import type { AgentMode } from '@/types';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { listWorkspace, type WorkspaceEntry } from '@/lib/storage/workspace';
import { Chip } from '@/components/ui/Chip';
import { clamp } from '@/utils/format';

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
  { command: '/terminal', label: 'Terminal', description: 'Open the sandbox terminal', route: '/workspace/terminal' },
  { command: '/palette', label: 'Command palette', description: 'Jump to any screen or action', route: '/command-palette' },
  { command: '/permissions', label: 'Permissions', description: 'Review tool permissions', route: '/tools/permissions' },
  { command: '/settings', label: 'Settings', description: 'Provider, model and theme', route: '/(tabs)/settings' },
  { command: '/export', label: 'Export session', description: 'Share this conversation as Markdown', action: 'export' },
  { command: '/clear', label: 'Clear input', description: 'Clear the composer', action: 'clear' },
  { command: '/stop', label: 'Stop generation', description: 'Cancel the current response', action: 'stop' },
];

const MODE_OPTIONS: Array<{ value: AgentMode; label: string }> = [
  { value: 'ask', label: 'Ask' },
  { value: 'agent', label: 'Agent' },
  { value: 'plan', label: 'Plan' },
];

export function Composer({ onSend, onStop, streaming, disabled = false, onCommand }: ComposerProps): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const [text, setText] = useState('');
  const [mode, setMode] = useState<AgentMode>('agent');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [inputHeight, setInputHeight] = useState(44);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerMode, setPickerMode] = useState<'attach' | 'mention'>('attach');
  const [files, setFiles] = useState<WorkspaceEntry[]>([]);
  const [fileQuery, setFileQuery] = useState('');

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

  return (
    <View style={[styles.container, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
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
              <Text style={[styles.slashCommand, { color: colors.primary }]}>{entry.command}</Text>
              <Text style={[styles.slashLabel, { color: colors.onSurface }]}>{entry.label}</Text>
              <Text numberOfLines={1} style={[styles.slashDescription, { color: colors.outline }]}>
                {entry.description}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {attachments.length > 0 ? (
        <View style={styles.attachmentRow}>
          {attachments.map((attachment) => (
            <View key={attachment} style={[styles.attachmentChip, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}>
              <Text numberOfLines={1} style={[styles.attachmentText, { color: colors.onMuted }]}>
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
          placeholder="Describe a feature, refactor, or ask Rajma Chawal…"
          placeholderTextColor={colors.outline}
          multiline
          onContentSizeChange={(event) => {
            setInputHeight(clamp(event.nativeEvent.contentSize.height + 12, 44, 132));
          }}
          style={[
            styles.input,
            { color: colors.onSurface, height: inputHeight },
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
                  onPress={() => setMode(option.value)}
                  style={[
                    styles.modeChip,
                    { backgroundColor: active ? colors.primary : 'transparent' },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.onPrimary : colors.onMuted,
                      fontFamily: active ? fonts.semibold : fonts.medium,
                      fontSize: 11,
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
              accessibilityLabel="Mention a workspace file"
              onPress={() => void openPicker('mention')}
              style={styles.iconButton}
            >
              <AtSign color={colors.onMuted} size={17} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Attach files"
              onPress={() => void openPicker('attach')}
              style={styles.iconButton}
            >
              <Paperclip color={colors.onMuted} size={17} />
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
                <Square color={colors.onPrimary} size={15} fill={colors.onPrimary} />
              ) : (
                <ArrowUp color={colors.onPrimary} size={18} strokeWidth={2.4} />
              )}
            </Pressable>
          </View>
        </View>
      </View>
      <Text style={[styles.hint, { color: colors.outline }]}>
        Rajma Chawal can make mistakes. Review diffs before applying.
      </Text>

      <Modal visible={pickerVisible} transparent animationType="fade" onRequestClose={() => setPickerVisible(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setPickerVisible(false)}>
          <Pressable
            style={[styles.pickerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => undefined}
          >
            <View style={styles.pickerHeader}>
              <Text style={[styles.pickerTitle, { color: colors.onSurface }]}>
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
                style={[styles.searchInput, { color: colors.onSurface }]}
              />
            </View>
            <FlatList
              data={filteredFiles}
              keyExtractor={(item) => item.path}
              style={styles.fileList}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={[styles.emptyText, { color: colors.onMuted }]}>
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
                  <FilePlus2 color={colors.secondary} size={14} />
                  <Text numberOfLines={1} style={[styles.filePath, { color: colors.onSurface }]}>
                    {item.path}
                  </Text>
                  <Text style={[styles.fileSize, { color: colors.outline }]}>{item.size}B</Text>
                </Pressable>
              )}
            />
            <Text style={[styles.pickerHint, { color: colors.outline }]}>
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
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: 6,
  },
  slashMenu: {
    borderRadius: radius.md,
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
  slashCommand: { fontFamily: fonts.monoSemibold, fontSize: 11, width: 74 },
  slashLabel: { fontFamily: fonts.medium, fontSize: 12 },
  slashDescription: { fontFamily: fonts.regular, fontSize: 10, flex: 1 },
  attachmentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  attachmentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '80%',
  },
  attachmentText: { fontFamily: fonts.mono, fontSize: 10, flexShrink: 1 },
  composerCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 6,
    gap: 4,
  },
  input: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  modes: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  modeChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, minHeight: 32, justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontFamily: fonts.regular, fontSize: 9.5, textAlign: 'center', paddingTop: 2 },
  backdrop: { flex: 1, justifyContent: 'flex-end', padding: 16 },
  pickerCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: 10,
    maxHeight: '72%',
  },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 38,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 13, paddingVertical: 6 },
  fileList: { maxHeight: 320 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.sm },
  filePath: { fontFamily: fonts.mono, fontSize: 11, flex: 1 },
  fileSize: { fontFamily: fonts.mono, fontSize: 9 },
  emptyText: { fontFamily: fonts.regular, fontSize: 12, textAlign: 'center', paddingVertical: 24 },
  pickerHint: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 14 },
});
