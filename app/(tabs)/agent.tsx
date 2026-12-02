import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Command,
  Cpu,
  Download,
  GitBranch,
  GitCompare,
  ListTodo,
  Plus,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react-native';
import type { AgentMode, ChatMessage } from '@/types';
import { useTheme } from '@/hooks/useTheme';
import { useChatStore } from '@/stores/chatStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useWorkspaceInfo } from '@/hooks/useWorkspace';
import {
  startTurn,
  stopGeneration,
  regenerateLastTurn,
  editAndResubmit,
} from '@/lib/agent/engine';
import { PROVIDER_BY_ID } from '@/constants/providers';
import { formatCost, formatTokens } from '@/utils/format';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { MessageBubble, StreamingBubble } from '@/components/chat/MessageBubble';
import { Composer } from '@/components/chat/Composer';
import { ModelPickerSheet } from '@/components/chat/ModelPickerSheet';
import { ApprovalCard, DiffSummaryCard, ErrorCard, ToolCard } from '@/components/chat/ChatCards';
import { MenuButton } from '@/components/common/MenuButton';
import { useTranslation } from '@/lib/i18n';

const SUGGESTIONS = [
  {
    icon: Sparkles,
    titleKey: 'agent.auditTitle',
    bodyKey: 'agent.auditBody',
    prompt: 'Audit the current workspace for correctness, security and unfinished work. Cite files and line numbers.',
  },
  {
    icon: Wand2,
    titleKey: 'agent.buildTitle',
    bodyKey: 'agent.buildBody',
    prompt: 'Plan and implement a small, useful feature in this workspace. Ask before destructive changes.',
  },
  {
    icon: BookOpen,
    titleKey: 'agent.explainTitle',
    bodyKey: 'agent.explainBody',
    prompt: 'Read RAJMA.md and the most important source files. Explain the architecture, entry points and extension points.',
  },
  {
    icon: GitCompare,
    titleKey: 'agent.reviewTitle',
    bodyKey: 'agent.reviewBody',
    prompt: 'Review the main source file in this workspace and propose a focused improvement as a diff. Explain the tradeoffs.',
  },
];

function buildTranscript(messages: ChatMessage[], title: string): string {
  const lines = messages.map((message) => {
    const author =
      message.role === 'user'
        ? 'You'
        : message.role === 'assistant'
          ? 'Rajma Chawal'
          : message.role === 'tool'
            ? 'Tool'
            : 'System';
    return `### ${author}\n${message.content}`;
  });
  return `# ${title}\n\n${lines.join('\n\n')}`;
}

function ContextRing({ percent, size = 34 }: { percent: number; size?: number }): React.ReactElement {
  const { colors } = useTheme();
  const stroke = 2.6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <SvgCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.outlineVariant}
          strokeWidth={stroke}
          fill="none"
        />
        <SvgCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.primary}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={circumference - (clamped / 100) * circumference}
          strokeLinecap="round"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <Text style={{ color: colors.onSurface, fontSize: 8, fontFamily: 'JetBrainsMono_600SemiBold' }}>
        {Math.round(clamped)}
      </Text>
    </View>
  );
}

export default function AgentScreen(): React.ReactElement {
  const { colors, fonts, radius } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const settings = useSettingsStore((state) => state.settings);
  const models = useSettingsStore((state) => state.models);
  const providerConfig = useSettingsStore((state) => state.providers[state.settings.providerId]);
  const {
    messages,
    toolExecutions,
    todos,
    plan,
    streaming,
    streamingText,
    streamError,
    usage,
    activeSessionId,
    sessions,
    pendingApproval,
    pendingDiff,
    createSession,
    setStreamError,
  } = useChatStore();
  const workspaceInfo = useWorkspaceInfo();
  const provider = PROVIDER_BY_ID[settings.providerId];
  const activeSession = sessions.find((session) => session.id === activeSessionId);
  const modelInfo = (models[settings.providerId] ?? []).find((model) => model.id === settings.modelId);
  const contextLength = modelInfo?.contextLength || 32_000;
  const lastUsage = [...messages].reverse().find((message) => message.role === 'assistant' && message.usage)?.usage;
  const contextPercent =
    contextLength > 0 ? Math.min(100, ((lastUsage?.promptTokens ?? 0) / contextLength) * 100) : 0;
  const planDone = plan ? plan.steps.filter((step) => step.status === 'done').length : 0;
  const planRunning = plan?.steps.find((step) => step.status === 'running');
  const planProgress = plan && plan.steps.length > 0 ? planDone / plan.steps.length : 0;
  const [modelSheet, setModelSheet] = useState(false);
  const [contextSheet, setContextSheet] = useState(false);

  const needsSetup =
    provider.requiresKey && !providerConfig?.apiKey.trim() && settings.providerId !== 'custom';

  useEffect(() => {
    const timer = setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: false });
    }, 60);
    return () => clearTimeout(timer);
  }, [messages.length, streamingText.length, pendingDiff, pendingApproval]);

  const handleSend = useCallback(
    async (text: string, mode: AgentMode, attachments: string[]) => {
      setStreamError(null);
      await startTurn(text, mode, attachments);
    },
    [setStreamError],
  );

  const exportSession = useCallback(async () => {
    if (messages.length === 0) return;
    const transcript = buildTranscript(messages, activeSession?.title ?? 'Rajma Chawal session');
    try {
      await Share.share({ title: activeSession?.title ?? 'Rajma Chawal session', message: transcript });
    } catch {
      // Sharing can be cancelled by the OS; no user-visible error needed.
    }
  }, [activeSession?.title, messages]);

  const handleCommand = useCallback(
    (command: string) => {
      if (command === 'new') {
        void createSession();
      } else if (command === 'export') {
        void exportSession();
      }
    },
    [createSession, exportSession],
  );

  const handleSuggestion = async (prompt: string): Promise<void> => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (needsSetup) {
      router.push('/setup/credentials');
      return;
    }
    await startTurn(prompt, 'agent');
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <MenuButton />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Workspace details"
            onPress={() => router.push('/(tabs)/workspace')}
            style={[styles.workspacePill, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <RajmaLogo size={26} />
            <View style={styles.workspaceText}>
              <Text numberOfLines={1} style={[styles.workspaceName, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
                {workspaceInfo.data?.displayName ?? 'Rajma workspace'}
              </Text>
              <View style={styles.branchRow}>
                <GitBranch color={colors.outline} size={9} />
                <Text style={[styles.branchText, { color: colors.outline, fontFamily: fonts.mono }]}>
                  local sandbox
                </Text>
              </View>
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose model"
            onPress={() => setModelSheet(true)}
            style={[styles.modelPill, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Cpu color={colors.primary} size={13} />
            <Text numberOfLines={1} style={[styles.modelText, { color: colors.onSurface, fontFamily: fonts.monoMedium }]}>
              {modelInfo?.name ?? settings.modelId ?? 'Model'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Context usage"
            onPress={() => setContextSheet(true)}
            style={[styles.ringButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <ContextRing percent={contextPercent} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open command palette"
            onPress={() => router.push('/command-palette')}
            style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Command color={colors.primary} size={16} />
          </Pressable>
        </View>

        <View style={styles.statusLine}>
          <Text numberOfLines={1} style={[styles.statusEngine, { color: colors.outline, fontFamily: fonts.mono }]}>
            {provider.short.toUpperCase()} · {formatTokens(usage.totalTokens)} TOK · {formatCost(usage.costUsd)}
          </Text>
          <View style={styles.statusActions}>
            <ExportWorkspaceButton compact />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New session"
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                void createSession();
              }}
              style={styles.statusButton}
            >
              <Plus color={colors.onMuted} size={15} />
            </Pressable>
          </View>
        </View>

        {plan && plan.steps.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open plan"
            onPress={() => router.push('/plan')}
            style={[styles.planStrip, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={[styles.planIcon, { backgroundColor: colors.accentSoft, borderRadius: radius.sm }]}>
              <ListTodo color={colors.primary} size={15} />
            </View>
            <View style={styles.planText}>
              <View style={styles.planTitleRow}>
                <Text style={[styles.planTitle, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
                  {plan.title}
                </Text>
                <Text style={[styles.planMeta, { color: colors.outline, fontFamily: fonts.mono }]}>
                  {planDone}/{plan.steps.length} done
                </Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.outlineVariant }]}>
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: colors.primary, width: `${Math.round(planProgress * 100)}%` },
                  ]}
                />
              </View>
              <Text numberOfLines={1} style={[styles.planStep, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                {planRunning ? `Now: ${planRunning.title}` : planDone === plan.steps.length ? 'All steps complete' : 'Waiting for the next step'}
              </Text>
            </View>
            <ChevronRight color={colors.outline} size={16} />
          </Pressable>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingBottom: 18 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => {
            if (streaming || messages.length > 0) {
              listRef.current?.scrollToEnd({ animated: false });
            }
          }}
          renderItem={({ item, index }) => (
            <MessageBubble
              message={item}
              executions={toolExecutions}
              isLastAssistant={
                item.role === 'assistant' &&
                !messages.slice(index + 1).some((message) => message.role === 'assistant')
              }
              onRegenerate={item.role === 'assistant' ? () => void regenerateLastTurn() : undefined}
              onEditResubmit={
                item.role === 'user'
                  ? (messageId, content) => {
                      void editAndResubmit(messageId, content, 'agent');
                    }
                  : undefined
              }
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={[styles.heroLogo, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                <RajmaLogo size={72} showBackground={false} />
              </View>
              <Text style={[styles.heroTitle, { color: colors.onSurface, fontFamily: fonts.bold }]}>
                {t('agent.heroTitle')}
              </Text>
              <Text style={[styles.heroBody, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                {t('agent.heroBody')}
              </Text>
              {todos.length > 0 ? (
                <View style={styles.todoStrip}>
                  {todos.slice(0, 3).map((todo) => (
                    <View
                      key={todo.id}
                      style={[
                        styles.todoChip,
                        {
                          backgroundColor: todo.status === 'done' ? colors.greenSoft : colors.surface,
                          borderColor: todo.status === 'done' ? colors.tertiary : colors.border,
                          borderRadius: radius.full,
                        },
                      ]}
                    >
                      {todo.status === 'done' ? <CheckCircle2 color={colors.tertiary} size={10} /> : null}
                      <Text numberOfLines={1} style={[styles.todoText, { color: colors.onMuted, fontFamily: fonts.medium }]}>
                        {todo.text}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={styles.suggestions}>
                {SUGGESTIONS.slice(0, 3).map((suggestion) => {
                  const Icon = suggestion.icon;
                  return (
                    <Pressable
                      key={suggestion.titleKey}
                      accessibilityRole="button"
                      onPress={() => void handleSuggestion(suggestion.prompt)}
                      style={({ pressed }) => [
                        styles.suggestion,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          opacity: pressed ? 0.86 : 1,
                        },
                      ]}
                    >
                      <View style={[styles.suggestionIcon, { backgroundColor: colors.accentSoft, borderRadius: radius.sm }]}>
                        <Icon color={colors.primary} size={15} />
                      </View>
                      <View style={styles.suggestionText}>
                        <Text style={[styles.suggestionTitle, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
                          {t(suggestion.titleKey)}
                        </Text>
                        <Text style={[styles.suggestionBody, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                          {t(suggestion.bodyKey)}
                        </Text>
                      </View>
                      <ArrowUpRight color={colors.outline} size={14} />
                    </Pressable>
                  );
                })}
              </View>
              {needsSetup ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/setup/credentials')}
                  style={[styles.setupBanner, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}
                >
                  <Text style={[styles.setupText, { color: colors.destructive, fontFamily: fonts.medium }]}>
                    {provider.name} has no API key. Tap to finish setup.
                  </Text>
                </Pressable>
              ) : null}
            </View>
          }
          ListFooterComponent={
            <View style={styles.footerList}>
              {streaming ? <StreamingBubble content={streamingText} /> : null}
              {streamError ? <ErrorCard message={streamError} onRetry={() => void regenerateLastTurn()} /> : null}
              {pendingDiff ? <DiffSummaryCard /> : null}
              {pendingApproval ? <ApprovalCard /> : null}
              {toolExecutions.length > 0 && messages.length === 0 ? (
                <View style={styles.orphanTools}>
                  {toolExecutions.map((execution) => (
                    <ToolCard key={execution.id} execution={execution} />
                  ))}
                </View>
              ) : null}
            </View>
          }
        />

        <Composer
          onSend={handleSend}
          onStop={stopGeneration}
          streaming={streaming}
          disabled={Boolean(pendingApproval)}
          onCommand={handleCommand}
        />
      </KeyboardAvoidingView>

      <ModelPickerSheet visible={modelSheet} onClose={() => setModelSheet(false)} />

      <Modal visible={contextSheet} transparent animationType="fade" onRequestClose={() => setContextSheet(false)}>
        <Pressable style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]} onPress={() => setContextSheet(false)}>
          <Pressable
            onPress={() => undefined}
            style={[styles.contextCard, { backgroundColor: colors.surfaceLow, borderColor: colors.border }]}
          >
            <View style={styles.contextHeader}>
              <Text style={[styles.contextTitle, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
                Context
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close context" onPress={() => setContextSheet(false)}>
                <X color={colors.onMuted} size={18} />
              </Pressable>
            </View>
            <View style={styles.contextRingRow}>
              <ContextRing percent={contextPercent} size={64} />
              <View style={styles.contextRingText}>
                <Text style={[styles.contextBig, { color: colors.onSurface, fontFamily: fonts.monoSemibold }]}>
                  {formatTokens(lastUsage?.promptTokens ?? 0)} / {formatTokens(contextLength)}
                </Text>
                <Text style={[styles.contextSmall, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                  Prompt tokens used in the latest round
                </Text>
              </View>
            </View>
            {[
              ['Model', modelInfo?.name ?? settings.modelId],
              ['Provider', provider.name],
              ['Effort', settings.parameters.reasoningBudget],
              ['Total tokens', formatTokens(usage.totalTokens)],
              ['Estimated cost', formatCost(usage.costUsd)],
              ['Tool rounds', `${toolExecutions.length} calls this session`],
            ].map(([label, value]) => (
              <View key={label} style={[styles.contextRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.contextLabel, { color: colors.outline, fontFamily: fonts.regular }]}>{label}</Text>
                <Text numberOfLines={1} style={[styles.contextValue, { color: colors.onSurface, fontFamily: fonts.mono }]}>
                  {value}
                </Text>
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setContextSheet(false);
                void createSession();
              }}
              style={[styles.contextAction, { backgroundColor: colors.primary, borderRadius: radius.md }]}
            >
              <Text style={[styles.contextActionText, { color: colors.onPrimary, fontFamily: fonts.semibold }]}>
                Start a clean session
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  workspacePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 5,
    minHeight: 42,
  },
  workspaceText: { flex: 1, gap: 1 },
  workspaceName: { fontSize: 11 },
  branchRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  branchText: { fontSize: 8 },
  modelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 7,
    height: 42,
    maxWidth: 112,
  },
  modelText: { fontSize: 9, flexShrink: 1 },
  ringButton: {
    width: 42,
    height: 42,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 38,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  statusEngine: { fontSize: 8.5, flex: 1, letterSpacing: 0.3 },
  statusActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusButton: { width: 28, height: 26, alignItems: 'center', justifyContent: 'center' },
  planStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginHorizontal: 12,
    marginBottom: 6,
    borderWidth: 1,
    borderRadius: 14,
    padding: 9,
  },
  planIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  planText: { flex: 1, gap: 3 },
  planTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  planTitle: { fontSize: 12.5 },
  planMeta: { fontSize: 8.5 },
  progressTrack: { height: 3, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 3, borderRadius: 2 },
  planStep: { fontSize: 9.5 },
  listContent: { paddingHorizontal: 12, paddingTop: 8, flexGrow: 1 },
  empty: { paddingTop: 18, gap: 9, alignItems: 'center', paddingBottom: 16 },
  heroLogo: {
    width: 98,
    height: 98,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  heroTitle: { fontSize: 25, letterSpacing: -0.5 },
  heroBody: {
    fontSize: 12.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 330,
    marginBottom: 4,
  },
  todoStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'center' },
  todoChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3, maxWidth: '90%' },
  todoText: { fontSize: 9.5 },
  suggestions: { width: '100%', gap: 7, marginTop: 8 },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
  },
  suggestionIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  suggestionText: { flex: 1, gap: 1 },
  suggestionTitle: { fontSize: 12.5 },
  suggestionBody: { fontSize: 10.5, lineHeight: 15 },
  setupBanner: { borderWidth: 1, borderRadius: 12, padding: 10, width: '100%', marginTop: 4 },
  setupText: { fontSize: 11, textAlign: 'center' },
  footerList: { gap: 10, marginTop: 4 },
  orphanTools: { gap: 8 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 18 },
  contextCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 8 },
  contextHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contextTitle: { fontSize: 18 },
  contextRingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  contextRingText: { flex: 1, gap: 3 },
  contextBig: { fontSize: 15 },
  contextSmall: { fontSize: 10.5, lineHeight: 15 },
  contextRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, paddingVertical: 7 },
  contextLabel: { fontSize: 11 },
  contextValue: { fontSize: 10.5, flexShrink: 1, textAlign: 'right' },
  contextAction: { height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  contextActionText: { fontSize: 13.5 },
});

/**
 * Downloads the workspace as a ZIP through the Android share sheet.
 * Kept as a button so the user can grab their code without leaving the chat.
 */
export function ExportWorkspaceButton({ compact = false }: { compact?: boolean }): React.ReactElement {
  const { colors } = useTheme();
  const [exporting, setExporting] = useState(false);

  const exportToZip = async (): Promise<void> => {
    setExporting(true);
    try {
      const { downloadWorkspaceZip } = await import('@/lib/export/github');
      const result = await downloadWorkspaceZip();
      Alert.alert(
        'Workspace exported',
        result.skipped.length > 0
          ? `${result.files} file(s) packaged. ${result.skipped.length} binary file(s) were skipped.`
          : `${result.files} file(s) packaged.`,
      );
    } catch (error) {
      Alert.alert(
        'Export failed',
        error instanceof Error ? error.message : 'Could not package the workspace.',
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Export workspace as ZIP"
      onPress={() => void exportToZip()}
      disabled={exporting}
      style={[
        compact ? styles.statusButton : {
          width: 40,
          height: 44,
          borderRadius: 12,
          borderWidth: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <Download color={exporting ? colors.outline : colors.primary} size={compact ? 15 : 18} />
    </Pressable>
  );
}
