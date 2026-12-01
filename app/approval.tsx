import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Check,
  FilePenLine,
  Globe,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react-native';
import type { ApprovalRequest } from '@/types';
import { useChatStore } from '@/stores/chatStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';

const KIND_META: Record<
  ApprovalRequest['kind'],
  { label: string; icon: typeof Terminal; tone: 'danger' | 'warning' | 'cyan' | 'accent' }
> = {
  write: { label: 'FILE WRITE', icon: FilePenLine, tone: 'warning' },
  command: { label: 'COMMAND', icon: Terminal, tone: 'danger' },
  network: { label: 'NETWORK', icon: Globe, tone: 'cyan' },
  destructive: { label: 'DESTRUCTIVE', icon: ShieldAlert, tone: 'danger' },
};

export default function ApprovalScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const approval = useChatStore((state) => state.pendingApproval);
  const resolveApproval = useChatStore((state) => state.resolveApproval);

  const decide = (decision: 'allow' | 'always' | 'deny'): void => {
    resolveApproval(decision);
    router.back();
  };

  return (
    <Screen scroll padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="Approval"
          subtitle="Review before the agent acts"
          onBack={() => router.back()}
          right={<Chip label={approval ? 'BLOCKING' : 'IDLE'} tone={approval ? 'danger' : 'outline'} />}
        />
      </View>

      <View style={styles.content}>
        {!approval ? (
          <EmptyState
            icon={<ShieldCheck color={colors.tertiary} size={30} />}
            title="Nothing to approve"
            body="The agent is not waiting on a permission request. Approvals appear here and inline in the chat when a risky tool is about to run."
            actionLabel="Back to agent"
            onAction={() => router.back()}
          />
        ) : (
          <>
            <View style={[styles.hero, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}>
              <View style={[styles.heroIcon, { backgroundColor: colors.surface }]}>
                <ShieldAlert color={colors.destructive} size={28} />
              </View>
              <Text style={[styles.heroTitle, { color: colors.onSurface }]}>{approval.title}</Text>
              <Text style={[styles.heroSubtitle, { color: colors.onMuted }]}>
                The agent is paused until you decide. No changes have been written yet.
              </Text>
              <View style={styles.heroChips}>
                <Chip label={KIND_META[approval.kind].label} tone={KIND_META[approval.kind].tone} />
                {approval.destructive ? <Chip label="HIGH IMPACT" tone="danger" /> : null}
                <Chip label="SESSION SCOPED" tone="outline" />
              </View>
            </View>

            <View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.detailLabel, { color: colors.outline }]}>WHY THIS PAUSED</Text>
              <Text selectable style={[styles.detailText, { color: colors.onSurface }]}>
                {approval.description}
              </Text>
            </View>

            {approval.command ? (
              <View style={[styles.commandCard, { backgroundColor: colors.codeBackground, borderColor: colors.border }]}>
                <Text style={[styles.detailLabel, { color: colors.outline }]}>COMMAND</Text>
                <Text selectable style={[styles.command, { color: colors.secondary }]}>
                  $ {approval.command}
                </Text>
                {approval.path ? (
                  <Text selectable style={[styles.path, { color: colors.onMuted }]}>
                    path: {approval.path}
                  </Text>
                ) : null}
              </View>
            ) : approval.path ? (
              <View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.detailLabel, { color: colors.outline }]}>TARGET PATH</Text>
                <Text selectable style={[styles.path, { color: colors.secondary }]}>
                  {approval.path}
                </Text>
              </View>
            ) : null}

            <View style={[styles.notes, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.noteTitle, { color: colors.onSurface }]}>What each choice does</Text>
              <View style={styles.noteRow}>
                <Check color={colors.tertiary} size={14} />
                <Text style={[styles.noteText, { color: colors.onMuted }]}>
                  <Text style={{ fontFamily: fonts.semibold }}>Allow once</Text> runs only this tool call,
                  then pauses again for the next risky action.
                </Text>
              </View>
              <View style={styles.noteRow}>
                <Check color={colors.primary} size={14} />
                <Text style={[styles.noteText, { color: colors.onMuted }]}>
                  <Text style={{ fontFamily: fonts.semibold }}>Allow this turn</Text> auto-approves other
                  tools of the same category until this agent turn ends. It is never persisted.
                </Text>
              </View>
              <View style={styles.noteRow}>
                <X color={colors.destructive} size={14} />
                <Text style={[styles.noteText, { color: colors.onMuted }]}>
                  <Text style={{ fontFamily: fonts.semibold }}>Deny</Text> records a denied tool result and
                  lets the agent continue without performing the action.
                </Text>
              </View>
            </View>

            <Button
              label="Allow once"
              onPress={() => decide('allow')}
              size="lg"
              fullWidth
              icon={<Check color={colors.onPrimary} size={16} strokeWidth={3} />}
            />
            <Button
              label="Allow this turn"
              onPress={() => decide('always')}
              variant="secondary"
              size="md"
              fullWidth
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => decide('deny')}
              style={[styles.denyButton, { borderColor: colors.destructive }]}
            >
              <X color={colors.destructive} size={15} />
              <Text style={[styles.denyText, { color: colors.destructive }]}>Deny and continue</Text>
            </Pressable>

            <Text style={[styles.footer, { color: colors.outline }]}>
              Approval covers one tool execution. The agent cannot batch-approve future turns, and
              closing this screen without choosing leaves the agent waiting.
            </Text>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  content: { paddingHorizontal: spacing.md, gap: 10, paddingBottom: 36 },
  hero: {
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  heroIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  heroTitle: { fontFamily: fonts.bold, fontSize: 20, textAlign: 'center' },
  heroSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 17,
    textAlign: 'center',
    maxWidth: 320,
  },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'center', marginTop: 4 },
  detailCard: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 5 },
  detailLabel: { fontFamily: fonts.monoSemibold, fontSize: 8.5, letterSpacing: 0.9 },
  detailText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  commandCard: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 5 },
  command: { fontFamily: fonts.mono, fontSize: 11.5, lineHeight: 17 },
  path: { fontFamily: fonts.mono, fontSize: 10.5, lineHeight: 16 },
  notes: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 8 },
  noteTitle: { fontFamily: fonts.semibold, fontSize: 12 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  noteText: { flex: 1, fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
  denyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 46,
  },
  denyText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  footer: { fontFamily: fonts.regular, fontSize: 9.5, lineHeight: 15, paddingTop: 2 },
});
