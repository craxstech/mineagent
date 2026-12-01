import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  History,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import type { SessionRecord } from '@/types';
import { useChatStore } from '@/stores/chatStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProviderGlyph } from '@/components/setup/ProviderGlyph';
import { formatCost, formatRelativeTime, formatTokens } from '@/utils/format';

export default function SessionsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const sessions = useChatStore((state) => state.sessions);
  const activeSessionId = useChatStore((state) => state.activeSessionId);
  const selectSession = useChatStore((state) => state.selectSession);
  const deleteSession = useChatStore((state) => state.deleteSession);
  const togglePin = useChatStore((state) => state.togglePin);
  const createSession = useChatStore((state) => state.createSession);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sessions;
    return sessions.filter((session) =>
      `${session.title} ${session.modelId} ${session.providerId}`.toLowerCase().includes(needle),
    );
  }, [query, sessions]);

  const sections = useMemo(() => {
    const pinned = filtered.filter((session) => session.pinned);
    const recent = filtered.filter((session) => !session.pinned);
    return [
      ...(pinned.length > 0 ? [{ title: 'PINNED', data: pinned }] : []),
      { title: 'RECENT', data: recent },
    ].filter((section) => section.data.length > 0);
  }, [filtered]);

  const openSession = async (session: SessionRecord): Promise<void> => {
    await selectSession(session.id);
    router.replace('/(tabs)/agent');
  };

  const confirmDelete = (session: SessionRecord): void => {
    Alert.alert(
      'Delete session?',
      `"${session.title}" and its messages, tool logs and todos will be permanently removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            void deleteSession(session.id);
          },
        },
      ],
    );
  };

  const newSession = async (): Promise<void> => {
    await createSession();
    router.replace('/(tabs)/agent');
  };

  return (
    <Screen padded={false} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colors.onSurface }]}>Sessions</Text>
          <Text style={[styles.subtitle, { color: colors.onMuted }]}>
            {sessions.length} saved · restore after restart
          </Text>
        </View>
        <Button
          label="New"
          onPress={() => void newSession()}
          size="sm"
          icon={<Plus color={colors.onPrimary} size={15} />}
        />
      </View>

      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Search color={colors.outline} size={15} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search sessions, models, providers"
          placeholderTextColor={colors.outline}
          style={[styles.searchInput, { color: colors.onSurface }]}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')}>
            <X color={colors.outline} size={14} />
          </Pressable>
        ) : null}
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionLabel, { color: colors.outline }]}>{section.title}</Text>
        )}
        ListEmptyComponent={
          <EmptyState
            icon={<History color={colors.primary} size={26} />}
            title="No sessions yet"
            body="Start a conversation with the agent. Every message, tool execution and todo is stored locally in SQLite and restored on next launch."
            actionLabel="Start a session"
            onAction={() => void newSession()}
          />
        }
        renderItem={({ item }) => {
          const active = item.id === activeSessionId;
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => void openSession(item)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: active ? colors.primaryContainer : colors.border,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <ProviderGlyph id={item.providerId} boxSize={34} size={16} />
                <View style={styles.cardText}>
                  <Text numberOfLines={2} style={[styles.sessionTitle, { color: colors.onSurface }]}>
                    {item.title || 'Untitled session'}
                  </Text>
                  <Text numberOfLines={1} style={[styles.sessionMeta, { color: colors.outline }]}>
                    {item.modelId || 'no model'} · {formatRelativeTime(item.updatedAt)}
                  </Text>
                </View>
                <View style={styles.cardActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.pinned ? 'Unpin session' : 'Pin session'}
                    hitSlop={6}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      void togglePin(item.id);
                    }}
                    style={styles.iconButton}
                  >
                    {item.pinned ? (
                      <PinOff color={colors.primary} size={15} />
                    ) : (
                      <Pin color={colors.outline} size={15} />
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete session"
                    hitSlop={6}
                    onPress={() => confirmDelete(item)}
                    style={styles.iconButton}
                  >
                    <Trash2 color={colors.outline} size={15} />
                  </Pressable>
                </View>
              </View>
              <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.stat, { color: colors.onMuted }]}>
                  {formatTokens(item.totalTokens)} tokens
                </Text>
                <Text style={[styles.stat, { color: colors.onMuted }]}>{formatCost(item.totalCost)}</Text>
                {active ? (
                  <View style={[styles.activePill, { backgroundColor: colors.accentSoft }]}>
                    <Text style={[styles.activeText, { color: colors.primary }]}>ACTIVE</Text>
                  </View>
                ) : null}
                <Text style={[styles.stat, { color: colors.outline, marginLeft: 'auto' }]}>
                  {new Date(item.createdAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: 12,
  },
  titleBlock: { gap: 2 },
  title: { fontFamily: fonts.bold, fontSize: 25, letterSpacing: -0.4 },
  subtitle: { fontFamily: fonts.regular, fontSize: 11 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    height: 44,
    paddingHorizontal: 10,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 12.5, paddingVertical: 6 },
  listContent: { paddingHorizontal: spacing.md, paddingBottom: 36 },
  sectionLabel: {
    fontFamily: fonts.monoSemibold,
    fontSize: 9,
    letterSpacing: 1.1,
    marginTop: 12,
    marginBottom: 8,
  },
  card: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: 10, marginBottom: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  cardText: { flex: 1, gap: 3 },
  sessionTitle: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 18 },
  sessionMeta: { fontFamily: fonts.mono, fontSize: 9.5 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconButton: { width: 30, height: 32, alignItems: 'center', justifyContent: 'center' },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    paddingTop: 8,
  },
  stat: { fontFamily: fonts.mono, fontSize: 9 },
  activePill: { borderRadius: 99, paddingHorizontal: 6, paddingVertical: 2 },
  activeText: { fontFamily: fonts.monoSemibold, fontSize: 8 },
});
