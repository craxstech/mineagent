import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import {
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  GitCompare,
  Globe,
  RefreshCw,
  Search,
  SquareTerminal,
  Upload,
  X,
  CircleAlert,
} from 'lucide-react-native';
import type { WorkspaceEntry } from '@/lib/storage/workspace';
import { importFilesFromPicker } from '@/lib/storage/workspace';
import { useSessionFiles, useWorkspaceFiles, useWorkspaceInfo } from '@/hooks/useWorkspace';
import { useChatStore } from '@/stores/chatStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusDot } from '@/components/ui/StatusDot';
import { formatBytes, formatRelativeTime } from '@/utils/format';

const CODE_EXTENSIONS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp',
  'cs', 'php', 'sh', 'sql', 'css', 'scss', 'html', 'xml', 'json', 'yaml', 'yml', 'toml',
]);

function FileGlyph({ entry, color }: { entry: WorkspaceEntry; color: string }): React.ReactElement {
  if (entry.isDirectory) return <Folder color={color} size={15} fill={`${color}22`} />;
  const extension = entry.name.split('.').pop()?.toLowerCase() ?? '';
  if (CODE_EXTENSIONS.has(extension)) return <FileCode2 color={color} size={15} />;
  return <FileText color={color} size={15} />;
}

export default function WorkspaceScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'session' | 'all'>('session');
  const [importing, setImporting] = useState(false);
  const filesQuery = useWorkspaceFiles(true, 800);
  const infoQuery = useWorkspaceInfo();
  const pendingDiff = useChatStore((state) => state.pendingDiff);
  const activeSessionId = useChatStore((state) => state.activeSessionId);
  const sessions = useChatStore((state) => state.sessions);
  const activeSession = sessions.find((session) => session.id === activeSessionId);
  const sessionFilesQuery = useSessionFiles(activeSessionId);
  const providerId = useSettingsStore((state) => state.settings.providerId);

  const entries = useMemo(() => filesQuery.data ?? [], [filesQuery.data]);
  const sessionPaths = useMemo(
    () => new Set((sessionFilesQuery.data ?? []).map((file) => file.path)),
    [sessionFilesQuery.data],
  );
  const scoped = useMemo(
    () => (scope === 'session' ? entries.filter((entry) => sessionPaths.has(entry.path)) : entries),
    [entries, scope, sessionPaths],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return scoped;
    return scoped.filter((entry) => entry.path.toLowerCase().includes(needle));
  }, [scoped, query]);

  const fileCount = infoQuery.data?.files ?? entries.filter((entry) => !entry.isDirectory).length;
  const totalBytes = infoQuery.data?.bytes ?? entries.reduce((sum, entry) => sum + entry.size, 0);

  const refresh = async (): Promise<void> => {
    await Promise.all([filesQuery.refetch(), infoQuery.refetch(), sessionFilesQuery.refetch()]);
  };

  const importFiles = async (): Promise<void> => {
    setImporting(true);
    try {
      const imported = await importFilesFromPicker();
      if (imported.length > 0) {
        await queryClient.invalidateQueries({ queryKey: ['workspace'] });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      Alert.alert(
        'Import failed',
        error instanceof Error ? error.message : 'The file picker returned an unreadable file.',
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Screen padded={false} edges={['top']}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.path}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View style={styles.titleBlock}>
                <Text style={[styles.title, { color: colors.onSurface }]}>Workspace</Text>
                <Text style={[styles.subtitle, { color: colors.onMuted }]}>
                  Imported project sandbox · app-private storage
                </Text>
              </View>
              <Button
                label="Import"
                onPress={() => void importFiles()}
                loading={importing}
                size="sm"
                icon={<Upload color={colors.onPrimary} size={14} />}
              />
            </View>

            <View style={[styles.projectCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.projectIcon, { backgroundColor: colors.accentSoft }]}>
                <Folder color={colors.primary} size={22} fill={`${colors.primary}22`} />
              </View>
              <View style={styles.projectText}>
                <View style={styles.projectNameRow}>
                  <Text style={[styles.projectName, { color: colors.onSurface }]}>
                    {infoQuery.data?.displayName ?? 'Rajma workspace'}
                  </Text>
                  <StatusDot tone="success" label="READY" />
                </View>
                <Text style={[styles.projectMeta, { color: colors.onMuted }]}>
                  {fileCount} files · {formatBytes(totalBytes)} · {providerId}
                </Text>
                <Text style={[styles.projectPath, { color: colors.outline }]} numberOfLines={1}>
                  {infoQuery.data?.uri ?? 'workspace/'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh workspace"
                onPress={() => void refresh()}
                style={styles.refresh}
              >
                <RefreshCw color={colors.onMuted} size={15} />
              </Pressable>
            </View>

            <View style={styles.quickActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/workspace/diff')}
                style={[styles.quickCard, { backgroundColor: colors.surface, borderColor: pendingDiff ? colors.primaryContainer : colors.border }]}
              >
                <GitCompare color={pendingDiff ? colors.primary : colors.onMuted} size={17} />
                <Text style={[styles.quickLabel, { color: colors.onSurface }]}>Changes</Text>
                <Text style={[styles.quickMeta, { color: pendingDiff ? colors.primary : colors.outline }]}>
                  {pendingDiff ? '1 proposed' : 'none'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/workspace/terminal')}
                style={[styles.quickCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <SquareTerminal color={colors.secondary} size={17} />
                <Text style={[styles.quickLabel, { color: colors.onSurface }]}>Terminal</Text>
                <Text style={[styles.quickMeta, { color: colors.outline }]}>sandbox shell</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/workspace/problems')}
                style={[styles.quickCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <CircleAlert color={colors.warning} size={17} />
                <Text style={[styles.quickLabel, { color: colors.onSurface }]}>Problems</Text>
                <Text style={[styles.quickMeta, { color: colors.outline }]}>scan files</Text>
              </Pressable>
            </View>

            {pendingDiff ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/workspace/diff')}
                style={[styles.pending, { backgroundColor: colors.accentSoft, borderColor: colors.primaryContainer }]}
              >
                <GitCompare color={colors.primary} size={15} />
                <View style={styles.pendingText}>
                  <Text style={[styles.pendingTitle, { color: colors.onSurface }]}>
                    Proposed diff ready
                  </Text>
                  <Text numberOfLines={1} style={[styles.pendingPath, { color: colors.onMuted }]}>
                    {pendingDiff.path} · +{pendingDiff.diff.additions} −{pendingDiff.diff.deletions}
                  </Text>
                </View>
                <ChevronRight color={colors.primary} size={16} />
              </Pressable>
            ) : null}

            <View style={[styles.tabs, { borderBottomColor: colors.border }]}>
              <View style={[styles.tab, { borderBottomColor: colors.primary }]}>
                <Text style={[styles.tabText, { color: colors.primary }]}>Files</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => router.push('/workspace/diff')} style={styles.tab}>
                <Text style={[styles.tabText, { color: colors.onMuted }]}>Changes</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push('/workspace/terminal')} style={styles.tab}>
                <Text style={[styles.tabText, { color: colors.onMuted }]}>Terminal</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push('/workspace/problems')} style={styles.tab}>
                <Text style={[styles.tabText, { color: colors.onMuted }]}>Issues</Text>
              </Pressable>
            </View>

            <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Search color={colors.outline} size={14} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Filter files by path"
                placeholderTextColor={colors.outline}
                style={[styles.searchInput, { color: colors.onSurface }]}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {query ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear filter" onPress={() => setQuery('')}>
                  <X color={colors.outline} size={14} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.scopeRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: scope === 'session' }}
                onPress={() => setScope('session')}
                style={[
                  styles.scopeChip,
                  {
                    backgroundColor: scope === 'session' ? colors.primary : colors.surface,
                    borderColor: scope === 'session' ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.scopeText,
                    { color: scope === 'session' ? colors.onPrimary : colors.onMuted },
                  ]}
                >
                  This session
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: scope === 'all' }}
                onPress={() => setScope('all')}
                style={[
                  styles.scopeChip,
                  {
                    backgroundColor: scope === 'all' ? colors.primary : colors.surface,
                    borderColor: scope === 'all' ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.scopeText,
                    { color: scope === 'all' ? colors.onPrimary : colors.onMuted },
                  ]}
                >
                  All files
                </Text>
              </Pressable>
              <Text numberOfLines={1} style={[styles.scopeMeta, { color: colors.outline }]}>
                {activeSession?.title ?? 'No session'} · {sessionPaths.size} changed
              </Text>
            </View>

            <View style={styles.treeHeader}>
              <Text style={[styles.treeTitle, { color: colors.outline }]}>
                {scope === 'session' ? 'SESSION FILES' : 'PROJECT TREE'}
              </Text>
              <Text style={[styles.treeCount, { color: colors.outline }]}>
                {filtered.length} shown
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          filesQuery.isLoading ? (
            <Text style={[styles.loading, { color: colors.onMuted }]}>Loading workspace…</Text>
          ) : scope === 'session' && !query ? (
            <EmptyState
              icon={<Folder color={colors.primary} size={26} />}
              title="No files changed in this session"
              body={
                activeSession
                  ? `Files created or edited by “${activeSession.title}” appear here. The agent records each write automatically.`
                  : 'Start a session and ask the agent to create or edit a file. Files are grouped by the session that changed them.'
              }
              actionLabel="Browse all files"
              onAction={() => setScope('all')}
            />
          ) : (
            <EmptyState
              icon={<Globe color={colors.primary} size={26} />}
              title={query ? 'No matching files' : 'No files imported yet'}
              body={
                query
                  ? 'Try a shorter path or clear the filter.'
                  : 'Use Import to copy source files into the app-private workspace. Files stay on this device; the agent can only access this sandbox.'
              }
              actionLabel={query ? undefined : 'Import project files'}
              onAction={query ? undefined : () => void importFiles()}
            />
          )
        }
        renderItem={({ item }) => {
          const depth = scope === 'session' ? 0 : Math.max(0, item.path.split('/').length - 1);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.isDirectory ? 'Folder' : 'File'} ${item.path}`}
              disabled={item.isDirectory}
              onPress={() => router.push({ pathname: '/workspace/file', params: { path: item.path } })}
              style={({ pressed }) => [
                styles.fileRow,
                {
                  paddingLeft: 10 + depth * 14,
                  backgroundColor: pressed ? colors.surfaceHigh : 'transparent',
                },
              ]}
            >
              <FileGlyph entry={item} color={item.isDirectory ? colors.primary : colors.secondary} />
              <Text numberOfLines={1} style={[styles.fileName, { color: colors.onSurface }]}>
                {scope === 'session' ? item.path : item.name}
              </Text>
              {!item.isDirectory ? (
                <>
                  <Text style={[styles.fileSize, { color: colors.outline }]}>{formatBytes(item.size)}</Text>
                  <Text style={[styles.fileTime, { color: colors.outline }]}>
                    {item.modifiedAt ? formatRelativeTime(item.modifiedAt) : ''}
                  </Text>
                  <ChevronRight color={colors.outline} size={13} />
                </>
              ) : null}
            </Pressable>
          );
        }}
        ListFooterComponent={
          entries.length > 0 ? (
            <View style={styles.footer}>
              <Chip label="SANDBOXED" tone="cyan" />
              <Chip label="SECRETS BLOCKED" tone="success" />
              <Text style={[styles.footerText, { color: colors.outline }]}>
                .env, keys and credential files are excluded from listing, reading and agent tools.
              </Text>
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: spacing.md, paddingBottom: 36 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: 12,
  },
  titleBlock: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bold, fontSize: 25, letterSpacing: -0.4 },
  subtitle: { fontFamily: fonts.regular, fontSize: 11 },
  projectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  projectIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  projectText: { flex: 1, gap: 2 },
  projectNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  projectName: { fontFamily: fonts.semibold, fontSize: 13 },
  projectMeta: { fontFamily: fonts.mono, fontSize: 9.5 },
  projectPath: { fontFamily: fonts.mono, fontSize: 8.5 },
  refresh: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  quickActions: { flexDirection: 'row', gap: 8, marginBottom: spacing.sm },
  quickCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
    gap: 5,
    minHeight: 78,
  },
  quickLabel: { fontFamily: fonts.semibold, fontSize: 11 },
  quickMeta: { fontFamily: fonts.mono, fontSize: 8.5 },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
    marginBottom: spacing.sm,
  },
  pendingText: { flex: 1, gap: 2 },
  pendingTitle: { fontFamily: fonts.semibold, fontSize: 11.5 },
  pendingPath: { fontFamily: fonts.mono, fontSize: 9 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, marginTop: 6, marginBottom: 10 },
  tab: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabText: { fontFamily: fonts.semibold, fontSize: 11 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: radius.sm,
    height: 40,
    paddingHorizontal: 9,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 12, paddingVertical: 5 },
  scopeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  scopeChip: {
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  scopeText: { fontFamily: fonts.semibold, fontSize: 10 },
  scopeMeta: { flex: 1, fontFamily: fonts.mono, fontSize: 8.5, textAlign: 'right' },
  treeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingTop: 14,
  },
  treeTitle: { fontFamily: fonts.monoSemibold, fontSize: 9, letterSpacing: 1 },
  treeCount: { fontFamily: fonts.mono, fontSize: 8.5 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    paddingRight: 8,
    borderRadius: radius.sm,
  },
  fileName: { fontFamily: fonts.mono, fontSize: 11, flex: 1 },
  fileSize: { fontFamily: fonts.mono, fontSize: 8.5 },
  fileTime: { fontFamily: fonts.mono, fontSize: 8, width: 52, textAlign: 'right' },
  loading: { fontFamily: fonts.regular, fontSize: 12, textAlign: 'center', padding: 24 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', paddingVertical: 18 },
  footerText: { flexBasis: '100%', fontFamily: fonts.regular, fontSize: 9.5, lineHeight: 14 },
});
