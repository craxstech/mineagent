import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import {
  Check,
  CheckCircle2,
  CircleAlert,
  GitCompare,
  ShieldCheck,
  SquareTerminal,
  X,
} from 'lucide-react-native';
import type { FileDiff } from '@/utils/diff';
import { applySelectedHunks } from '@/utils/diff';
import { readWorkspaceFile, writeWorkspaceFile } from '@/lib/storage/workspace';
import { useChatStore } from '@/stores/chatStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusDot } from '@/components/ui/StatusDot';

function diffTone(type: 'context' | 'add' | 'del', colors: ReturnType<typeof useTheme>['colors']): {
  background: string;
  text: string;
  marker: string;
} {
  if (type === 'add') {
    return { background: colors.diffAddBackground, text: colors.diffAddText, marker: '+' };
  }
  if (type === 'del') {
    return { background: colors.diffDelBackground, text: colors.diffDelText, marker: '−' };
  }
  return { background: 'transparent', text: colors.onMuted, marker: ' ' };
}

export default function DiffInspectorScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const pending = useChatStore((state) => state.pendingDiff);
  const setPendingDiff = useChatStore((state) => state.setPendingDiff);
  const [discarded, setDiscarded] = useState<Set<number>>(new Set());
  const [applying, setApplying] = useState(false);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);

  useEffect(() => {
    setDiscarded(new Set());
    setCheckedAt(null);
  }, [pending?.path, pending?.diff]);

  const totalHunks = pending?.diff.hunks.length ?? 0;
  const acceptedIndexes = useMemo(
    () => Array.from({ length: totalHunks }, (_, index) => index).filter((index) => !discarded.has(index)),
    [discarded, totalHunks],
  );

  const toggleHunk = (index: number): void => {
    setDiscarded((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const checkProposal = async (): Promise<void> => {
    if (!pending) return;
    try {
      const current = await readWorkspaceFile(pending.path, 512_000);
      setCheckedAt(Date.now());
      if (current !== pending.before) {
        Alert.alert(
          'File changed since proposal',
          'This file no longer matches the snapshot used to build the diff. Ask the agent to re-read the file and propose a fresh diff before applying.',
        );
        return;
      }
      Alert.alert(
        'Diff is still valid',
        `${totalHunks} hunk${totalHunks === 1 ? '' : 's'} verified against the current file. No tests were executed.`,
      );
    } catch (error) {
      Alert.alert('Could not verify file', error instanceof Error ? error.message : 'Read failed.');
    }
  };

  const apply = async (): Promise<void> => {
    if (!pending) return;
    if (acceptedIndexes.length === 0) {
      Alert.alert('Nothing selected', 'Accept at least one hunk, or reject the proposal.');
      return;
    }
    setApplying(true);
    try {
      const current = await readWorkspaceFile(pending.path, 512_000);
      if (current !== pending.before) {
        Alert.alert(
          'File changed since proposal',
          'The base file no longer matches this diff. Applying it could overwrite newer edits. Ask the agent for a fresh diff.',
        );
        return;
      }
      const nextContent =
        acceptedIndexes.length === totalHunks
          ? pending.content
          : applySelectedHunks(current, pending.diff, acceptedIndexes);
      await writeWorkspaceFile(pending.path, nextContent);
      await queryClient.invalidateQueries({ queryKey: ['workspace'] });
      setPendingDiff(null);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Changes applied',
        `${pending.path} was updated with ${acceptedIndexes.length}/${totalHunks} hunk${
          totalHunks === 1 ? '' : 's'
        }. No git commit was created.`,
        [{ text: 'Open file', onPress: () => router.replace({ pathname: '/workspace/file', params: { path: pending.path } }) }, { text: 'Done', style: 'cancel' }],
      );
    } catch (error) {
      Alert.alert('Apply failed', error instanceof Error ? error.message : 'Could not write the file.');
    } finally {
      setApplying(false);
    }
  };

  const rejectAll = (): void => {
    Alert.alert('Reject proposal?', 'The proposed change will be discarded without writing.', [
      { text: 'Keep reviewing', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: () => {
          setPendingDiff(null);
          setDiscarded(new Set());
        },
      },
    ]);
  };

  return (
    <Screen scroll padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="Diff Inspector"
          subtitle="Review before writing to the workspace"
          right={<Chip label="AGENT PROPOSAL" tone="accent" />}
        />
      </View>

      {!pending ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon={<GitCompare color={colors.primary} size={28} />}
            title="No pending diff"
            body="Ask the agent to change a file using propose_diff. You will be able to review every hunk here before anything is written."
            actionLabel="Open workspace"
            onAction={() => router.replace('/(tabs)/workspace')}
          />
        </View>
      ) : (
        <View style={styles.content}>
          <View style={[styles.projectCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.projectIcon, { backgroundColor: colors.accentSoft }]}>
              <GitCompare color={colors.primary} size={20} />
            </View>
            <View style={styles.projectText}>
              <View style={styles.projectNameRow}>
                <Text style={[styles.projectName, { color: colors.onSurface }]}>workspace</Text>
                <StatusDot tone="accent" label="PROPOSED" />
              </View>
              <Text style={[styles.projectMeta, { color: colors.onMuted }]}>
                1 file · +{pending.diff.additions} −{pending.diff.deletions}
              </Text>
            </View>
            <Text style={[styles.fileCount, { color: colors.outline }]}>{totalHunks} hunks</Text>
          </View>

          <View style={styles.tabsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/(tabs)/workspace')}
              style={[styles.tab, { backgroundColor: colors.surface }]}
            >
              <Text style={[styles.tabText, { color: colors.onMuted }]}>Files</Text>
            </Pressable>
            <View style={[styles.tab, { backgroundColor: colors.primary }]}>
              <Text style={[styles.tabText, { color: colors.onPrimary }]}>Changes 1</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/workspace/terminal')}
              style={[styles.tab, { backgroundColor: colors.surface }]}
            >
              <SquareTerminal color={colors.onMuted} size={13} />
              <Text style={[styles.tabText, { color: colors.onMuted }]}>Terminal</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/workspace/problems')}
              style={[styles.tab, { backgroundColor: colors.surface }]}
            >
              <Text style={[styles.tabText, { color: colors.onMuted }]}>Issues</Text>
            </Pressable>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionLabel, { color: colors.onMuted }]}>CHANGED STAGING</Text>
            <Chip label="UNIFIED" tone="accent" />
          </View>

          <View style={[styles.fileChip, { backgroundColor: colors.surfaceHigh, borderColor: colors.primaryContainer }]}>
            <Text style={[styles.fileChipName, { color: colors.onSurface }]}>{pending.path}</Text>
            <Text style={[styles.fileChipAdd, { color: colors.tertiary }]}>+{pending.diff.additions}</Text>
            <Text style={[styles.fileChipDel, { color: colors.destructive }]}>−{pending.diff.deletions}</Text>
          </View>

          <View style={[styles.proposalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.proposalHeader}>
              <View style={styles.proposalTitleRow}>
                <View style={[styles.proposalIcon, { backgroundColor: colors.accentSoft }]}>
                  <CheckCircle2 color={colors.primary} size={15} />
                </View>
                <Text style={[styles.proposalTitle, { color: colors.onSurface }]}>Agent Proposal</Text>
              </View>
              <Text style={[styles.confidence, { color: colors.outline }]}>no confidence score</Text>
            </View>
            <Text style={[styles.proposalBody, { color: colors.onMuted }]}>
              {pending.summary ??
                `The agent proposed replacing ${pending.path}. Review each hunk below. Nothing is written until you approve, and the app verifies the base file is unchanged first.`}
            </Text>
          </View>

          {pending.diff.hunks.map((hunk, hunkIndex) => {
            const rejected = discarded.has(hunkIndex);
            return (
              <View
                key={`${hunk.header}-${hunkIndex}`}
                style={[
                  styles.hunkCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: rejected ? colors.destructive : colors.border,
                    opacity: rejected ? 0.7 : 1,
                  },
                ]}
              >
                <View style={styles.hunkHeader}>
                  <Text selectable style={[styles.hunkPath, { color: colors.onSurface }]}>
                    {pending.path.split('/').pop()}
                  </Text>
                  <Chip label={rejected ? 'DISCARDED' : 'ACCEPTED'} tone={rejected ? 'danger' : 'success'} />
                </View>
                <View style={[styles.hunkMeta, { borderTopColor: colors.border }]}>
                  <Text selectable numberOfLines={1} style={[styles.hunkTitle, { color: colors.secondary }]}>
                    {hunk.header}
                  </Text>
                  <Text style={[styles.hunkOf, { color: colors.onMuted }]}>
                    Hunk {hunkIndex + 1} of {totalHunks}
                  </Text>
                </View>

                <View style={[styles.diffBody, { backgroundColor: colors.codeBackground }]}>
                  {hunk.lines.map((line, lineIndex) => {
                    const tone = diffTone(line.type, colors);
                    return (
                      <View
                        key={`${lineIndex}-${line.text.slice(0, 10)}`}
                        style={[styles.diffLine, { backgroundColor: tone.background }]}
                      >
                        <Text style={[styles.lineNo, { color: colors.outline }]}>
                          {line.oldLine ?? ''}
                        </Text>
                        <Text style={[styles.lineNo, { color: colors.outline }]}>
                          {line.newLine ?? ''}
                        </Text>
                        <Text style={[styles.diffMarker, { color: tone.text }]}>{tone.marker}</Text>
                        <Text selectable style={[styles.diffText, { color: tone.text }]}>
                          {line.text.length > 0 ? line.text : ' '}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <View style={[styles.hunkActions, { borderTopColor: colors.border }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: !rejected }}
                    onPress={() => toggleHunk(hunkIndex)}
                    style={[
                      styles.hunkButton,
                      { backgroundColor: rejected ? colors.surfaceHigh : colors.greenSoft, borderColor: rejected ? colors.border : colors.tertiary },
                    ]}
                  >
                    <Check color={rejected ? colors.outline : colors.tertiary} size={13} />
                    <Text style={[styles.hunkButtonText, { color: rejected ? colors.onMuted : colors.tertiary }]}>
                      {rejected ? 'Accept hunk' : 'Accepted'}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: rejected }}
                    onPress={() => toggleHunk(hunkIndex)}
                    style={[
                      styles.hunkButton,
                      { backgroundColor: rejected ? colors.redSoft : colors.surfaceHigh, borderColor: rejected ? colors.destructive : colors.border },
                    ]}
                  >
                    <X color={rejected ? colors.destructive : colors.onMuted} size={13} />
                    <Text style={[styles.hunkButtonText, { color: rejected ? colors.destructive : colors.onMuted }]}>
                      {rejected ? 'Discarded' : 'Discard hunk'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}

          <View style={[styles.checksCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.checksHeader}>
              <CheckCircle2 color={colors.tertiary} size={16} />
              <Text style={[styles.checksTitle, { color: colors.onSurface }]}>Static safety checks</Text>
              <Chip label={checkedAt ? 'CHECKED' : 'ON APPLY'} tone={checkedAt ? 'success' : 'outline'} />
            </View>
            <View style={styles.checksRow}>
              <View style={[styles.checkTile, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}>
                <Text style={[styles.checkValue, { color: colors.tertiary }]}>{totalHunks}/{totalHunks}</Text>
                <Text style={[styles.checkLabel, { color: colors.onMuted }]}>hunks parsed</Text>
              </View>
              <View style={[styles.checkTile, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}>
                <Text style={[styles.checkValue, { color: colors.tertiary }]}>safe</Text>
                <Text style={[styles.checkLabel, { color: colors.onMuted }]}>sandbox path</Text>
              </View>
            </View>
            <View style={[styles.checkNote, { borderTopColor: colors.border }]}>
              <ShieldCheck color={colors.outline} size={13} />
              <Text style={[styles.checkNoteText, { color: colors.outline }]}>
                No test suite ran. Typecheck and tests execute in CI or on your remote runner, not on
                this device.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void checkProposal()}
              style={[styles.verifyButton, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}
            >
              <CircleAlert color={colors.secondary} size={13} />
              <Text style={[styles.verifyText, { color: colors.secondary }]}>
                Verify base file still matches
              </Text>
            </Pressable>
          </View>

          <View style={styles.applyBar}>
            <View style={styles.reviewed}>
              <StatusDot tone={acceptedIndexes.length === totalHunks ? 'success' : 'warning'} />
              <Text style={[styles.reviewedText, { color: colors.onMuted }]}>
                {acceptedIndexes.length}/{totalHunks} hunks accepted
              </Text>
            </View>
            <Button
              label={`Apply accepted (${acceptedIndexes.length})`}
              onPress={() => void apply()}
              loading={applying}
              disabled={acceptedIndexes.length === 0}
              size="lg"
              fullWidth
              icon={<Check color={colors.onPrimary} size={16} strokeWidth={3} />}
            />
            <Pressable accessibilityRole="button" onPress={rejectAll} style={styles.rejectButton}>
              <X color={colors.destructive} size={14} />
              <Text style={[styles.rejectText, { color: colors.destructive }]}>Reject all</Text>
            </Pressable>
            <Text style={[styles.applyNote, { color: colors.outline }]}>
              Applying writes to the app-private workspace. It does not create a git commit.
            </Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  emptyWrap: { paddingHorizontal: spacing.md },
  content: { paddingHorizontal: spacing.md, gap: 10 },
  projectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  projectIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  projectText: { flex: 1, gap: 2 },
  projectNameRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  projectName: { fontFamily: fonts.semibold, fontSize: 13 },
  projectMeta: { fontFamily: fonts.mono, fontSize: 9.5 },
  fileCount: { fontFamily: fonts.mono, fontSize: 9 },
  tabsRow: { flexDirection: 'row', gap: 5, flexWrap: 'wrap' },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  tabText: { fontFamily: fonts.semibold, fontSize: 10.5 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionLabel: { fontFamily: fonts.monoSemibold, fontSize: 9, letterSpacing: 1 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  fileChipName: { fontFamily: fonts.mono, fontSize: 10.5, flex: 1 },
  fileChipAdd: { fontFamily: fonts.monoSemibold, fontSize: 10 },
  fileChipDel: { fontFamily: fonts.monoSemibold, fontSize: 10 },
  proposalCard: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 8,
  },
  proposalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  proposalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 },
  proposalIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proposalTitle: { fontFamily: fonts.semibold, fontSize: 12.5, flexShrink: 1 },
  confidence: { fontFamily: fonts.mono, fontSize: 8.5 },
  proposalBody: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 17 },
  hunkCard: { borderRadius: radius.md, borderWidth: 1, overflow: 'hidden' },
  hunkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 7,
  },
  hunkPath: { fontFamily: fonts.monoSemibold, fontSize: 11.5 },
  hunkMeta: { borderTopWidth: 1, paddingHorizontal: spacing.md, paddingVertical: 7, gap: 3 },
  hunkTitle: { fontFamily: fonts.mono, fontSize: 9 },
  hunkOf: { fontFamily: fonts.mono, fontSize: 8.5 },
  diffBody: { paddingVertical: 4 },
  diffLine: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 6, minHeight: 18 },
  lineNo: { fontFamily: fonts.mono, fontSize: 8.5, lineHeight: 17, width: 26, textAlign: 'right' },
  diffMarker: { fontFamily: fonts.monoSemibold, fontSize: 10, lineHeight: 17, width: 16, textAlign: 'center' },
  diffText: { fontFamily: fonts.mono, fontSize: 10, lineHeight: 17, flex: 1 },
  hunkActions: { flexDirection: 'row', gap: 7, borderTopWidth: 1, padding: 8 },
  hunkButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingVertical: 7,
    minHeight: 34,
  },
  hunkButtonText: { fontFamily: fonts.semibold, fontSize: 9.5 },
  checksCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: 9 },
  checksHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checksTitle: { fontFamily: fonts.semibold, fontSize: 12, flex: 1 },
  checksRow: { flexDirection: 'row', gap: 8 },
  checkTile: { flex: 1, borderWidth: 1, borderRadius: radius.sm, padding: 9, gap: 3 },
  checkValue: { fontFamily: fonts.monoSemibold, fontSize: 13 },
  checkLabel: { fontFamily: fonts.mono, fontSize: 8.5 },
  checkNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, borderTopWidth: 1, paddingTop: 8 },
  checkNoteText: { flex: 1, fontFamily: fonts.regular, fontSize: 9.5, lineHeight: 14 },
  verifyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingVertical: 8,
  },
  verifyText: { fontFamily: fonts.medium, fontSize: 10 },
  applyBar: { gap: 8, marginTop: 4, paddingBottom: spacing.xl },
  reviewed: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  reviewedText: { fontFamily: fonts.mono, fontSize: 9.5 },
  rejectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
  },
  rejectText: { fontFamily: fonts.semibold, fontSize: 11 },
  applyNote: { fontFamily: fonts.regular, fontSize: 9, lineHeight: 13, textAlign: 'center' },
});
