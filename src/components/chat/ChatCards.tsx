import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  FilePenLine,
  FileText,
  FolderTree,
  GitCompare,
  Globe,
  ListTodo,
  PencilLine,
  Search,
  ShieldAlert,
  Terminal,
  X,
  XCircle,
} from 'lucide-react-native';
import type { PlanState, ToolExecution } from '@/types';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { formatDuration, formatRelativeTime } from '@/utils/format';
import { toolDescription, toolLabel } from '@/constants/tools';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { useChatStore, type PendingDiff } from '@/stores/chatStore';

const TOOL_ICONS: Record<string, React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>> = {
  list_files: FolderTree,
  read_file: FileText,
  search_files: Search,
  write_file: FilePenLine,
  edit_file: PencilLine,
  propose_diff: GitCompare,
  fetch_url: Globe,
  run_command: Terminal,
  todo_write: ListTodo,
  save_checkpoint: Bookmark,
};

export function ToolCard({ execution }: { execution: ToolExecution }): React.ReactElement {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const Icon = TOOL_ICONS[execution.name] ?? Terminal;
  const statusColor =
    execution.status === 'success'
      ? colors.tertiary
      : execution.status === 'error'
        ? colors.destructive
        : execution.status === 'denied'
          ? colors.warning
          : colors.primary;
  const StatusIcon =
    execution.status === 'success'
      ? CheckCircle2
      : execution.status === 'error'
        ? XCircle
        : execution.status === 'denied'
          ? ShieldAlert
          : null;

  const copy = async (): Promise<void> => {
    await Clipboard.setStringAsync(execution.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${toolLabel(execution.name)} details`}
        onPress={() => setExpanded((value) => !value)}
        style={styles.toolHeader}
      >
        <View style={[styles.toolIcon, { backgroundColor: colors.cyanSoft }]}>
          <Icon color={colors.secondary} size={16} strokeWidth={2} />
        </View>
        <View style={styles.toolTitleColumn}>
          <Text style={[styles.toolTitle, { color: colors.onSurface }]}>
            {toolLabel(execution.name)}
          </Text>
          <Text numberOfLines={1} style={[styles.toolSubtitle, { color: colors.onMuted }]}>
            {toolDescription(execution.name)} · {formatRelativeTime(execution.createdAt)}
          </Text>
        </View>
        <View style={styles.toolMeta}>
          {execution.durationMs > 0 ? (
            <Text style={[styles.duration, { color: colors.onMuted }]}>
              {formatDuration(execution.durationMs)}
            </Text>
          ) : execution.status === 'running' ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : null}
          {StatusIcon ? <StatusIcon color={statusColor} size={16} /> : null}
          {expanded ? (
            <ChevronUp color={colors.onMuted} size={16} />
          ) : (
            <ChevronDown color={colors.onMuted} size={16} />
          )}
        </View>
      </Pressable>
      {expanded ? (
        <View style={[styles.toolBody, { borderTopColor: colors.border }]}>
          <Text style={[styles.blockLabel, { color: colors.outline }]}>ARGUMENTS</Text>
          <View style={[styles.codeBlock, { backgroundColor: colors.codeBackground, borderColor: colors.border }]}>
            <Text selectable style={[styles.codeText, { color: colors.onMuted }]}>
              {execution.argsText || '{}'}
            </Text>
          </View>
          <View style={styles.outputHeader}>
            <Text style={[styles.blockLabel, { color: colors.outline }]}>OUTPUT</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Copy tool output" onPress={() => void copy()} style={styles.copyRow}>
              {copied ? <Check color={colors.tertiary} size={12} /> : <Copy color={colors.onMuted} size={12} />}
              <Text style={[styles.copyText, { color: copied ? colors.tertiary : colors.onMuted }]}>
                {copied ? 'Copied' : 'Copy'}
              </Text>
            </Pressable>
          </View>
          <View
            style={[
              styles.codeBlock,
              {
                backgroundColor: colors.codeBackground,
                borderColor: execution.status === 'error' ? colors.destructive : colors.border,
              },
            ]}
          >
            <Text selectable style={[styles.codeText, { color: execution.status === 'error' ? colors.destructive : colors.onSurface }]}>
              {execution.output || (execution.status === 'running' ? 'Running…' : '(no output)')}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function ApprovalCard(): React.ReactElement | null {
  const { colors } = useTheme();
  const approval = useChatStore((state) => state.pendingApproval);
  const resolveApproval = useChatStore((state) => state.resolveApproval);
  if (!approval) return null;

  return (
    <View style={[styles.card, styles.approvalCard, { backgroundColor: colors.surface, borderColor: colors.destructive }]}>
      <View style={styles.approvalHeader}>
        <View style={[styles.approvalIcon, { backgroundColor: colors.redSoft }]}>
          <ShieldAlert color={colors.destructive} size={18} />
        </View>
        <Text style={[styles.approvalTitle, { color: colors.onSurface }]}>Permission Required</Text>
        <Chip label={approval.destructive ? 'DESTRUCTIVE' : 'REVIEW'} tone="danger" />
      </View>
      <Text style={[styles.approvalDescription, { color: colors.onMuted }]}>{approval.description}</Text>
      {approval.command ? (
        <View style={[styles.commandBlock, { backgroundColor: colors.codeBackground, borderColor: colors.border }]}>
          <Text style={[styles.blockLabel, { color: colors.outline }]}>COMMAND</Text>
          <Text selectable style={[styles.codeText, { color: colors.onSurface }]}>
            {approval.command}
          </Text>
          {approval.path ? (
            <Text style={[styles.codeText, { color: colors.onMuted }]}>path: {approval.path}</Text>
          ) : null}
        </View>
      ) : approval.path ? (
        <Text style={[styles.pathText, { color: colors.secondary }]}>{approval.path}</Text>
      ) : null}
      <View style={styles.approvalActions}>
        <Button
          label="Allow once"
          onPress={() => resolveApproval('allow')}
          variant="primary"
          size="sm"
          style={styles.flexButton}
        />
        <Button
          label="Allow this turn"
          onPress={() => resolveApproval('always')}
          variant="secondary"
          size="sm"
          style={styles.flexButton}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => resolveApproval('deny')}
        style={styles.denyButton}
      >
        <X color={colors.destructive} size={14} />
        <Text style={[styles.denyText, { color: colors.destructive }]}>Deny & continue</Text>
      </Pressable>
    </View>
  );
}

export function PlanCard({ plan }: { plan: PlanState }): React.ReactElement {
  const { colors } = useTheme();
  const [now, setNow] = useState(Date.now());
  const hasRunning = plan.steps.some((step) => step.status === 'running');

  useEffect(() => {
    if (!hasRunning) return undefined;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [hasRunning]);

  const done = plan.steps.filter((step) => step.status === 'done').length;
  const progress = plan.steps.length > 0 ? done / plan.steps.length : 0;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.planHeader}>
        <View style={[styles.planIcon, { backgroundColor: colors.accentSoft }]}>
          <ListTodo color={colors.primary} size={18} />
        </View>
        <Text style={[styles.planTitle, { color: colors.onSurface }]}>
          Plan · {plan.steps.length} steps
        </Text>
        <Text style={[styles.planElapsed, { color: colors.onMuted }]}>
          elapsed {formatDuration(Math.max(0, now - plan.startedAt))}
        </Text>
      </View>
      <View style={[styles.progressTrack, { backgroundColor: colors.surfaceHighest }]}>
        <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: colors.tertiary }]} />
      </View>
      <View style={styles.planSteps}>
        {plan.steps.map((step) => (
          <View key={step.id} style={styles.planStep}>
            {step.status === 'done' ? (
              <CheckCircle2 color={colors.tertiary} size={16} />
            ) : step.status === 'running' ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : step.status === 'failed' ? (
              <XCircle color={colors.destructive} size={16} />
            ) : (
              <Circle color={colors.outline} size={16} />
            )}
            <Text
              numberOfLines={2}
              style={[
                styles.planStepTitle,
                { color: step.status === 'pending' ? colors.onMuted : colors.onSurface },
              ]}
            >
              {step.title}
            </Text>
            {step.status === 'running' ? (
              <Chip label="RUNNING" tone="accent" />
            ) : step.status === 'done' ? (
              <Check color={colors.tertiary} size={14} />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

export function DiffSummaryCard(): React.ReactElement | null {
  const { colors } = useTheme();
  const router = useRouter();
  const pending = useChatStore((state) => state.pendingDiff);
  if (!pending) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.primaryContainer }]}>
      <View style={styles.diffHeader}>
        <View style={[styles.planIcon, { backgroundColor: colors.accentSoft }]}>
          <GitCompare color={colors.primary} size={18} />
        </View>
        <Text style={[styles.planTitle, { color: colors.onSurface }]}>Diff Proposed</Text>
        <Chip label="READY" tone="accent" />
      </View>
      <View style={styles.diffFileRow}>
        <Text style={[styles.diffPath, { color: colors.onSurface }]}>{pending.path}</Text>
        <Text style={[styles.diffStats, { color: colors.tertiary }]}>+{pending.diff.additions}</Text>
        <Text style={[styles.diffStats, { color: colors.destructive }]}>-{pending.diff.deletions}</Text>
      </View>
      <Button
        label="Review & Apply Diff"
        onPress={() => router.push('/workspace/diff')}
        variant="secondary"
        size="sm"
        icon={<GitCompare color={colors.onSurface} size={14} />}
        fullWidth
      />
    </View>
  );
}

export function ErrorCard({ message, onRetry }: { message: string; onRetry?: () => void }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, styles.errorCard, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}>
      <View style={styles.errorHeader}>
        <XCircle color={colors.destructive} size={16} />
        <Text style={[styles.errorTitle, { color: colors.destructive }]}>Request failed</Text>
      </View>
      <Text selectable style={[styles.errorBody, { color: colors.onSurface }]}>
        {message}
      </Text>
      {onRetry ? (
        <Button label="Retry" onPress={onRetry} variant="secondary" size="sm" style={styles.retryButton} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    gap: 10,
  },
  toolHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toolIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolTitleColumn: { flex: 1, gap: 2 },
  toolTitle: { fontFamily: fonts.medium, fontSize: 13 },
  toolSubtitle: { fontFamily: fonts.regular, fontSize: 11 },
  toolMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  duration: { fontFamily: fonts.mono, fontSize: 10 },
  toolBody: { borderTopWidth: 1, paddingTop: 10, gap: 6 },
  blockLabel: { fontFamily: fonts.monoMedium, fontSize: 9, letterSpacing: 0.7 },
  codeBlock: { borderRadius: radius.sm, borderWidth: 1, padding: 10 },
  codeText: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16 },
  outputHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 2 },
  copyText: { fontFamily: fonts.monoMedium, fontSize: 9 },
  approvalCard: { borderWidth: 1 },
  approvalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  approvalIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approvalTitle: { fontFamily: fonts.semibold, fontSize: 15, flex: 1 },
  approvalDescription: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  commandBlock: { borderRadius: radius.sm, borderWidth: 1, padding: 10, gap: 4 },
  pathText: { fontFamily: fonts.mono, fontSize: 12 },
  approvalActions: { flexDirection: 'row', gap: 8 },
  flexButton: { flex: 1 },
  denyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    minHeight: 40,
  },
  denyText: { fontFamily: fonts.medium, fontSize: 12 },
  planHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planTitle: { fontFamily: fonts.semibold, fontSize: 14, flex: 1 },
  planElapsed: { fontFamily: fonts.mono, fontSize: 10 },
  progressTrack: { height: 5, borderRadius: 5, overflow: 'hidden' },
  progressFill: { height: 5, borderRadius: 5 },
  planSteps: { gap: 9 },
  planStep: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planStepTitle: { fontFamily: fonts.regular, fontSize: 12, flex: 1 },
  diffHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  diffFileRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  diffPath: { fontFamily: fonts.mono, fontSize: 12, flex: 1 },
  diffStats: { fontFamily: fonts.monoSemibold, fontSize: 11 },
  errorCard: { borderWidth: 1 },
  errorHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errorTitle: { fontFamily: fonts.semibold, fontSize: 13 },
  errorBody: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  retryButton: { alignSelf: 'flex-start' },
});

