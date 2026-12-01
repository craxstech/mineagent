import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  ArrowUpRight,
  BookOpen,
  Command,
  FileDown,
  GitCompare,
  ListTodo,
  Plus,
  Settings,
  Sparkles,
  Wand2,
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
import { formatCost, formatPercent, formatTokens } from '@/utils/format';
import { fonts, radius, spacing } from '@/constants/theme';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { StatusDot } from '@/components/ui/StatusDot';
import { Chip } from '@/components/ui/Chip';
import { MessageBubble, StreamingBubble } from '@/components/chat/MessageBubble';
import { Composer } from '@/components/chat/Composer';
import {
  ApprovalCard,
  DiffSummaryCard,
  ErrorCard,
  PlanCard,
} from '@/components/chat/ChatCards';
import { ToolCard } from '@/components/chat/ChatCards';

const SUGGESTIONS = [
  {
    icon: Sparkles,
    title: 'Audit my workspace',
    body: 'Find risky patterns, broken imports and unfinished work in the imported files.',
    prompt: 'Audit the current workspace for correctness, security and unfinished work. Cite files and line numbers.',
  },
  {
    icon: Wand2,
    title: 'Build a feature',
    body: 'Describe a feature and let the agent plan, edit and verify it.',
    prompt: 'Plan and implement a small, useful feature in this workspace. Ask before destructive changes.',
  },
  {
    icon: BookOpen,
    title: 'Explain this project',
    body: 'Read RAJMA.md and the file tree, then explain the architecture.',
    prompt: 'Read RAJMA.md and the most important source files. Explain the architecture, entry points and extension points.',
  },
  {
    icon: GitCompare,
    title: 'Review a change',
    body: 'Inspect a file and propose a safer implementation as a reviewable diff.',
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

export default function AgentScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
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
  const contextPercent = formatPercent(lastUsage?.promptTokens ?? 0, contextLength);
  const planDone = plan ? plan.steps.filter((step) => step.status === 'done').length : 0;
  const planRunning = plan?.steps.find((step) => step.status === 'running');

  const needsSetup =
    provider.requiresKey && !providerConfig.apiKey.trim() && settings.providerId !== 'custom';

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
      <View style={styles.header}>
        <View style={[styles.workspacePill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <RajmaLogo size={22} />
          <View style={styles.workspaceText}>
            <Text numberOfLines={1} style={[styles.workspaceName, { color: colors.onSurface }]}>
              {workspaceInfo.data?.displayName ?? 'Rajma workspace'}
            </Text>
            <Text style={[styles.workspaceMeta, { color: colors.outline }]}>
              {workspaceInfo.data?.files ?? 0} files
            </Text>
          </View>
          <StatusDot tone={streaming ? 'accent' : 'success'} label={streaming ? 'BUSY' : 'LIVE'} />
        </View>

        <View style={styles.headerActions}>
          <View style={[styles.contextPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.contextValue, { color: colors.onSurface }]}>
              {formatTokens(usage.totalTokens)}
            </Text>
            <Text style={[styles.contextLabel, { color: colors.outline }]}>tok</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New session"
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              void createSession();
            }}
            style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Plus color={colors.onSurface} size={18} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            onPress={() => router.push('/(tabs)/settings')}
            style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Settings color={colors.primary} size={17} />
          </Pressable>
        </View>
      </View>

      <View style={[styles.statusBar, { borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open command palette"
          onPress={() => router.push('/command-palette')}
          style={[styles.paletteButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Command color={colors.primary} size={13} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change model"
          onPress={() => router.push('/setup/models')}
          style={styles.modelButton}
        >
          <Text style={[styles.modelName, { color: colors.onSurface }]}>
            {modelInfo?.name ?? (settings.modelId || 'No model')}
          </Text>
          <Chip label={provider.short} tone="outline" />
        </Pressable>
        <View style={styles.statusItems}>
          {plan && plan.steps.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open plan"
              onPress={() => router.push('/plan')}
              style={styles.planStatus}
            >
              <ListTodo color={colors.primary} size={13} />
              <Text style={[styles.statusText, { color: colors.primary }]}>
                {planRunning ? `Step ${planDone + 1}/${plan.steps.length}` : `${planDone}/${plan.steps.length} done`}
              </Text>
            </Pressable>
          ) : null}
          <Text style={[styles.statusText, { color: colors.outline }]}>
            {contextPercent} ctx
          </Text>
          <Text style={[styles.statusText, { color: colors.outline }]}>
            {formatCost(usage.costUsd)}
          </Text>
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          if (streaming || messages.length > 0) {
            listRef.current?.scrollToEnd({ animated: false });
          }
        }}
        ListHeaderComponent={
          plan && plan.steps.length > 0 ? (
            <View style={styles.planWrap}>
              <PlanCard plan={plan} />
            </View>
          ) : undefined
        }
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
              <RajmaLogo size={76} showBackground={false} />
            </View>
            <Text style={[styles.heroTitle, { color: colors.onSurface }]}>What should we build?</Text>
            <Text style={[styles.heroBody, { color: colors.onMuted }]}>
              Rajma Chawal reads your imported workspace, proposes reviewable diffs and asks before it
              writes. Start with an audit or describe a feature.
            </Text>
            {todos.length > 0 ? (
              <View style={styles.todoStrip}>
                {todos.slice(0, 4).map((todo) => (
                  <Chip
                    key={todo.id}
                    label={todo.text}
                    tone={todo.status === 'done' ? 'success' : todo.status === 'running' ? 'accent' : 'default'}
                  />
                ))}
              </View>
            ) : null}
            <View style={styles.suggestions}>
              {SUGGESTIONS.map((suggestion) => {
                const Icon = suggestion.icon;
                return (
                  <Pressable
                    key={suggestion.title}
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
                    <View style={[styles.suggestionIcon, { backgroundColor: colors.accentSoft }]}>
                      <Icon color={colors.primary} size={16} />
                    </View>
                    <View style={styles.suggestionText}>
                      <Text style={[styles.suggestionTitle, { color: colors.onSurface }]}>
                        {suggestion.title}
                      </Text>
                      <Text style={[styles.suggestionBody, { color: colors.onMuted }]}>
                        {suggestion.body}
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
                <Text style={[styles.setupText, { color: colors.destructive }]}>
                  {provider.name} has no API key. Tap to finish setup.
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={styles.footerList}>
            {streaming ? <StreamingBubble content={streamingText} /> : null}
            {streamError ? (
              <ErrorCard message={streamError} onRetry={() => void regenerateLastTurn()} />
            ) : null}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingTop: 6,
    paddingBottom: 8,
  },
  workspacePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 8,
    paddingVertical: 6,
    minHeight: 44,
  },
  workspaceText: { flex: 1, gap: 1 },
  workspaceName: { fontFamily: fonts.semibold, fontSize: 11.5 },
  workspaceMeta: { fontFamily: fonts.mono, fontSize: 8.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  contextPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 8,
    height: 44,
    justifyContent: 'center',
  },
  contextValue: { fontFamily: fonts.monoSemibold, fontSize: 11 },
  contextLabel: { fontFamily: fonts.mono, fontSize: 8.5 },
  iconButton: {
    width: 40,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    paddingHorizontal: spacing.md,
    paddingBottom: 7,
    gap: 8,
  },
  modelButton: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  paletteButton: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modelName: { fontFamily: fonts.monoSemibold, fontSize: 10, flexShrink: 1 },
  statusItems: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  planStatus: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontFamily: fonts.mono, fontSize: 9 },
  listContent: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl, flexGrow: 1 },
  planWrap: { marginTop: spacing.md, marginBottom: spacing.md },
  empty: { paddingTop: spacing.xl, gap: 10, alignItems: 'center', paddingBottom: spacing.lg },
  heroLogo: {
    width: 112,
    height: 112,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  heroTitle: { fontFamily: fonts.bold, fontSize: 24, letterSpacing: -0.4 },
  heroBody: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 330,
    marginBottom: 6,
  },
  todoStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'center' },
  suggestions: { width: '100%', gap: 8, marginTop: 10 },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  suggestionIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionText: { flex: 1, gap: 2 },
  suggestionTitle: { fontFamily: fonts.semibold, fontSize: 12.5 },
  suggestionBody: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 15 },
  setupBanner: { borderWidth: 1, borderRadius: radius.md, padding: 10, width: '100%', marginTop: 4 },
  setupText: { fontFamily: fonts.medium, fontSize: 11, textAlign: 'center' },
  footerList: { gap: 10, marginTop: 4 },
  orphanTools: { gap: 8 },
});

export function ExportWorkspaceButton(): React.ReactElement {
  const router = useRouter();
  const { colors } = useTheme();
  const [exporting, setExporting] = React.useState(false);

  const exportToZip = async (): Promise<void> => {
    setExporting(true);
    try {
      const JSZip = (await import('jszip')).default;
      const { listWorkspace, readWorkspaceFile } = await import('@/lib/storage/workspace');
      
      const entries = await listWorkspace('', true, 2000);
      const zip = new JSZip();
      
      for (const entry of entries.filter((e) => !e.isDirectory && typeof e.path === 'string')) {
        const ext = entry.path.split('.').pop()?.toLowerCase() ?? '';
        const isText = !['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'zip', 'apk', 'aab', 'so', 'dll', 'exe', 'bin', 'class', 'keystore', 'jks', 'ttf', 'otf', 'woff', 'woff2'].includes(ext);
        if (!isText) continue;
        try {
          const content = await readWorkspaceFile(entry.path);
          zip.file(entry.path, content);
        } catch {
          // Skip unreadable files
        }
      }
      
      const blob = await zip.generateAsync({ type: 'blob' });
      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        const file = new File([blob], 'rajma-chawal-workspace.zip', { type: 'application/zip' });
        try {
          await navigator.share({ files: [file], title: 'Rajma Chawal Workspace' });
        } catch {
          // Share may not work on all platforms
        }
      }
    } catch (e) {
      console.error('Export failed', e);
    }
    setExporting(false);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Export workspace as ZIP"
      onPress={exportToZip}
      disabled={exporting}
      style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <FileDown color={colors.primary} size={18} />
    </Pressable>
  );
}
