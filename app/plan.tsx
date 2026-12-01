import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCopy,
  ListTodo,
  MessageSquare,
  XCircle,
} from 'lucide-react-native';
import type { PlanStep } from '@/types';
import { useChatStore } from '@/stores/chatStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatDuration } from '@/utils/format';

function stepTone(status: PlanStep['status']): 'success' | 'accent' | 'danger' | 'outline' {
  if (status === 'done') return 'success';
  if (status === 'running') return 'accent';
  if (status === 'failed') return 'danger';
  return 'outline';
}

function stepLabel(status: PlanStep['status']): string {
  if (status === 'done') return 'DONE';
  if (status === 'running') return 'RUNNING';
  if (status === 'failed') return 'FAILED';
  return 'QUEUED';
}

export default function PlanScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const plan = useChatStore((state) => state.plan);
  const todos = useChatStore((state) => state.todos);
  const setTodos = useChatStore((state) => state.setTodos);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());

  const hasRunning = Boolean(plan?.steps.some((step) => step.status === 'running'));
  useEffect(() => {
    if (!hasRunning) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasRunning]);

  const done = plan?.steps.filter((step) => step.status === 'done').length ?? 0;
  const total = plan?.steps.length ?? 0;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  const copyPlan = async (): Promise<void> => {
    if (!plan) return;
    const lines = plan.steps.map(
      (step, index) =>
        `${index + 1}. [${step.status === 'done' ? 'x' : step.status === 'running' ? '~' : ' '}] ${step.title}`,
    );
    await Clipboard.setStringAsync(`# ${plan.title}\n\n${lines.join('\n')}`);
    setCopied(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setCopied(false), 1500);
  };

  const markStep = (step: PlanStep): void => {
    const nextStatus = step.status === 'done' ? 'pending' : 'done';
    const mapped = todos.map((todo) =>
      todo.id === step.id
        ? { ...todo, status: (nextStatus === 'done' ? 'done' : 'pending') as typeof todo.status }
        : todo,
    );
    setTodos(mapped);
  };

  return (
    <Screen scroll padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="Plan"
          subtitle={plan ? `${done}/${total} steps complete` : 'No active plan'}
          onBack={() => router.back()}
          right={<Chip label={hasRunning ? 'EXECUTING' : total > 0 ? 'LOCAL' : 'EMPTY'} tone={hasRunning ? 'accent' : 'outline'} />}
        />
      </View>

      <View style={styles.content}>
        {!plan || plan.steps.length === 0 ? (
          <EmptyState
            icon={<ListTodo color={colors.primary} size={28} />}
            title="No plan yet"
            body="Ask the agent to plan a task. In Plan mode the agent can still create a task list with todo_write, which appears here. The plan is a checklist, not an automated executor."
            actionLabel="Back to agent"
            onAction={() => router.replace('/(tabs)/agent')}
          />
        ) : (
          <>
            <Card style={styles.summaryCard} elevated>
              <View style={styles.summaryHeader}>
                <View style={[styles.summaryIcon, { backgroundColor: colors.accentSoft }]}>
                  <ListTodo color={colors.primary} size={19} />
                </View>
                <View style={styles.summaryText}>
                  <Text style={[styles.summaryTitle, { color: colors.onSurface }]}>{plan.title}</Text>
                  <Text style={[styles.summaryMeta, { color: colors.onMuted }]}>
                    elapsed {formatDuration(Math.max(0, now - plan.startedAt))} · {percent}% complete
                  </Text>
                </View>
                <Text style={[styles.percent, { color: colors.tertiary }]}>{percent}%</Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceHighest }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${percent}%`, backgroundColor: colors.tertiary },
                  ]}
                />
              </View>
              <View style={styles.statsRow}>
                <View style={styles.stat}>
                  <Text style={[styles.statValue, { color: colors.onSurface }]}>{total}</Text>
                  <Text style={[styles.statLabel, { color: colors.outline }]}>steps</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={[styles.statValue, { color: colors.tertiary }]}>{done}</Text>
                  <Text style={[styles.statLabel, { color: colors.outline }]}>done</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={[styles.statValue, { color: colors.primary }]}>
                    {plan.steps.filter((step) => step.status === 'running').length}
                  </Text>
                  <Text style={[styles.statLabel, { color: colors.outline }]}>running</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={[styles.statValue, { color: colors.onMuted }]}>
                    {plan.steps.filter((step) => step.status === 'pending').length}
                  </Text>
                  <Text style={[styles.statLabel, { color: colors.outline }]}>queued</Text>
                </View>
              </View>
            </Card>

            <Text style={[styles.sectionLabel, { color: colors.outline }]}>STEPS</Text>
            <View style={styles.steps}>
              {plan.steps.map((step, index) => {
                const color =
                  step.status === 'done'
                    ? colors.tertiary
                    : step.status === 'running'
                      ? colors.primary
                      : step.status === 'failed'
                        ? colors.destructive
                        : colors.outline;
                return (
                  <Pressable
                    key={step.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark ${step.title} ${step.status === 'done' ? 'not done' : 'done'}`}
                    onPress={() => markStep(step)}
                    style={({ pressed }) => [
                      styles.stepCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor: step.status === 'running' ? colors.primaryContainer : colors.border,
                        opacity: pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.stepIndex, { borderColor: color }]}>
                      {step.status === 'done' ? (
                        <Check color={colors.tertiary} size={13} strokeWidth={3} />
                      ) : step.status === 'failed' ? (
                        <XCircle color={colors.destructive} size={13} />
                      ) : step.status === 'running' ? (
                        <CheckCircle2 color={colors.primary} size={13} />
                      ) : (
                        <Circle color={colors.outline} size={12} />
                      )}
                    </View>
                    <View style={styles.stepText}>
                      <Text style={[styles.stepTitle, { color: colors.onSurface }]}>{step.title}</Text>
                      <Text style={[styles.stepMeta, { color: colors.outline }]}>
                        Step {index + 1} of {total}
                        {step.durationMs ? ` · ${formatDuration(step.durationMs)}` : ''}
                      </Text>
                    </View>
                    <Chip label={stepLabel(step.status)} tone={stepTone(step.status)} />
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.notice, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <MessageSquare color={colors.secondary} size={15} />
              <Text style={[styles.noticeText, { color: colors.onMuted }]}>
                This checklist mirrors the agent&apos;s todo_write calls. Tapping a step only updates the
                local checklist; it does not run tools. Ask the agent in chat to execute the next step.
              </Text>
            </View>

            <View style={styles.actions}>
              <Button
                label={copied ? 'Copied' : 'Copy plan'}
                onPress={() => void copyPlan()}
                variant="secondary"
                size="md"
                style={styles.flexButton}
                icon={
                  copied ? (
                    <Check color={colors.tertiary} size={15} />
                  ) : (
                    <ClipboardCopy color={colors.onSurface} size={15} />
                  )
                }
              />
              <Button
                label="Back to chat"
                onPress={() => router.back()}
                size="md"
                style={styles.flexButton}
                icon={<ArrowLeft color={colors.onPrimary} size={15} />}
              />
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  content: { paddingHorizontal: spacing.md, gap: 10, paddingBottom: 36 },
  summaryCard: { gap: 10 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: { flex: 1, gap: 2 },
  summaryTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  summaryMeta: { fontFamily: fonts.mono, fontSize: 9.5 },
  percent: { fontFamily: fonts.monoSemibold, fontSize: 17 },
  progressTrack: { height: 6, borderRadius: 6, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 6 },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, gap: 1 },
  statValue: { fontFamily: fonts.monoSemibold, fontSize: 15 },
  statLabel: { fontFamily: fonts.mono, fontSize: 8.5 },
  sectionLabel: {
    fontFamily: fonts.monoSemibold,
    fontSize: 9,
    letterSpacing: 1.1,
    marginTop: 6,
  },
  steps: { gap: 8 },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 11,
    minHeight: 56,
  },
  stepIndex: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flex: 1, gap: 2 },
  stepTitle: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },
  stepMeta: { fontFamily: fonts.mono, fontSize: 8.5 },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
  },
  noticeText: { flex: 1, fontFamily: fonts.regular, fontSize: 10, lineHeight: 15 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  flexButton: { flex: 1 },
});
