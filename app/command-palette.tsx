import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  CircleAlert,
  FolderTree,
  GitCompare,
  History,
  ListTodo,
  MessageSquare,
  Moon,
  Plug,
  Plus,
  Puzzle,
  Search,
  Settings,
  ShieldCheck,
  SquareTerminal,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { useChatStore } from '@/stores/chatStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { Chip } from '@/components/ui/Chip';

type PaletteGroup = 'ACTIONS' | 'NAVIGATE' | 'WORKSPACE' | 'AGENT';

interface PaletteItem {
  id: string;
  label: string;
  description: string;
  keywords: string;
  group: PaletteGroup;
  icon: LucideIcon;
  run: () => void | Promise<void>;
}

export default function CommandPaletteScreen(): React.ReactElement {
  const { colors, mode } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const createSession = useChatStore((state) => state.createSession);
  const setTheme = useSettingsStore((state) => state.setTheme);

  const close = (): void => {
    router.back();
  };

  const navigate = (path: string): void => {
    router.replace(path as never);
  };

  const items: PaletteItem[] = useMemo(
    () => [
      {
        id: 'new-session',
        label: 'New session',
        description: 'Start a fresh agent conversation',
        keywords: 'create chat clear context',
        group: 'ACTIONS',
        icon: Plus,
        run: async () => {
          await createSession();
          navigate('/(tabs)/agent');
        },
      },
      {
        id: 'agent',
        label: 'Open Agent',
        description: 'Return to the chat timeline',
        keywords: 'chat home conversation',
        group: 'NAVIGATE',
        icon: MessageSquare,
        run: () => navigate('/(tabs)/agent'),
      },
      {
        id: 'sessions',
        label: 'Sessions',
        description: 'Browse, pin and delete saved sessions',
        keywords: 'history restore conversations',
        group: 'NAVIGATE',
        icon: History,
        run: () => navigate('/(tabs)/sessions'),
      },
      {
        id: 'workspace',
        label: 'Workspace',
        description: 'Browse the imported project sandbox',
        keywords: 'files tree import project',
        group: 'NAVIGATE',
        icon: FolderTree,
        run: () => navigate('/(tabs)/workspace'),
      },
      {
        id: 'skills',
        label: 'Skills',
        description: 'Enable prompt modules for the agent',
        keywords: 'prompt modules instructions review',
        group: 'AGENT',
        icon: Puzzle,
        run: () => navigate('/(tabs)/skills'),
      },
      {
        id: 'settings',
        label: 'Settings',
        description: 'Provider, model, theme and data',
        keywords: 'config preferences provider model',
        group: 'NAVIGATE',
        icon: Settings,
        run: () => navigate('/(tabs)/settings'),
      },
      {
        id: 'diff',
        label: 'Diff Inspector',
        description: 'Review the pending agent proposal',
        keywords: 'changes apply hunks proposal',
        group: 'WORKSPACE',
        icon: GitCompare,
        run: () => navigate('/workspace/diff'),
      },
      {
        id: 'terminal',
        label: 'Terminal',
        description: 'Open the sandbox shell or remote runner',
        keywords: 'shell command execute npm git',
        group: 'WORKSPACE',
        icon: SquareTerminal,
        run: () => navigate('/workspace/terminal'),
      },
      {
        id: 'problems',
        label: 'Problems',
        description: 'Scan the workspace for merge markers and TODOs',
        keywords: 'issues errors scan lint',
        group: 'WORKSPACE',
        icon: CircleAlert,
        run: () => navigate('/workspace/problems'),
      },
      {
        id: 'permissions',
        label: 'Permissions',
        description: 'Toggle tool capabilities and the approval gate',
        keywords: 'security approval writes commands network',
        group: 'AGENT',
        icon: ShieldCheck,
        run: () => navigate('/tools/permissions'),
      },
      {
        id: 'mcp',
        label: 'MCP Tools',
        description: 'Configure and probe Model Context Protocol servers',
        keywords: 'integrations tools json-rpc',
        group: 'AGENT',
        icon: Plug,
        run: () => navigate('/tools/mcp'),
      },
      {
        id: 'plan',
        label: 'Plan',
        description: 'Open the current agent checklist',
        keywords: 'todos steps progress',
        group: 'AGENT',
        icon: ListTodo,
        run: () => navigate('/plan'),
      },
      {
        id: 'theme',
        label: mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        description: 'Toggle the app palette',
        keywords: 'appearance dark light mode',
        group: 'ACTIONS',
        icon: mode === 'dark' ? Sun : Moon,
        run: () => {
          setTheme(mode === 'dark' ? 'light' : 'dark');
          close();
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, createSession, setTheme],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) =>
      `${item.label} ${item.description} ${item.keywords}`.toLowerCase().includes(needle),
    );
  }, [items, query]);

  const grouped = useMemo(() => {
    const order: PaletteGroup[] = ['ACTIONS', 'NAVIGATE', 'WORKSPACE', 'AGENT'];
    return order
      .map((group) => ({ group, entries: filtered.filter((item) => item.group === group) }))
      .filter((section) => section.entries.length > 0);
  }, [filtered]);

  const execute = async (item: PaletteItem): Promise<void> => {
    if (busy) return;
    setBusy(item.id);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await item.run();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen padded={false} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.onSurface }]}>Command palette</Text>
          <Chip label={`${items.length} COMMANDS`} tone="accent" />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close command palette"
          onPress={close}
          style={[styles.closeButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <X color={colors.onMuted} size={17} />
        </Pressable>
      </View>

      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.primaryContainer }]}>
        <Search color={colors.primary} size={17} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search commands, screens, actions…"
          placeholderTextColor={colors.outline}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.searchInput, { color: colors.onSurface }]}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')}>
            <X color={colors.outline} size={15} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {grouped.length === 0 ? (
          <View style={styles.empty}>
            <Search color={colors.outline} size={24} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>No matching command</Text>
            <Text style={[styles.emptyBody, { color: colors.onMuted }]}>
              Try “diff”, “terminal”, “permissions”, “sessions” or “theme”.
            </Text>
          </View>
        ) : (
          grouped.map((section) => (
            <View key={section.group} style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.outline }]}>{section.group}</Text>
              {section.entries.map((item) => {
                const Icon = item.icon;
                const active = busy === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    onPress={() => void execute(item)}
                    style={({ pressed }) => [
                      styles.item,
                      {
                        backgroundColor: pressed ? colors.surfaceHigh : colors.surface,
                        borderColor: colors.border,
                        opacity: active ? 0.7 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.itemIcon, { backgroundColor: colors.accentSoft }]}>
                      <Icon color={colors.primary} size={16} />
                    </View>
                    <View style={styles.itemText}>
                      <Text style={[styles.itemLabel, { color: colors.onSurface }]}>{item.label}</Text>
                      <Text style={[styles.itemDescription, { color: colors.onMuted }]}>
                        {item.description}
                      </Text>
                    </View>
                    <Text style={[styles.itemHint, { color: colors.outline }]}>
                      {active ? '…' : '↵'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))
        )}

        <Text style={[styles.footer, { color: colors.outline }]}>
          Slash commands inside the composer reach the same screens. Nothing here executes agent
          tools or bypasses approvals.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 10,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' },
  title: { fontFamily: fonts.bold, fontSize: 19 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    height: 50,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 13.5, paddingVertical: 8 },
  listContent: { padding: spacing.md, paddingBottom: 40, gap: 12 },
  section: { gap: 6 },
  sectionLabel: {
    fontFamily: fonts.monoSemibold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    marginBottom: 1,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 11,
    minHeight: 56,
  },
  itemIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: { flex: 1, gap: 2 },
  itemLabel: { fontFamily: fonts.medium, fontSize: 13 },
  itemDescription: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 15 },
  itemHint: { fontFamily: fonts.mono, fontSize: 12 },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 48 },
  emptyTitle: { fontFamily: fonts.semibold, fontSize: 14 },
  emptyBody: { fontFamily: fonts.regular, fontSize: 11.5, textAlign: 'center', lineHeight: 17 },
  footer: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    lineHeight: 15,
    paddingTop: 10,
    paddingBottom: 12,
  },
});
