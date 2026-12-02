import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  Bot,
  History,
  Plus,
  Puzzle,
  Settings,
  SquareTerminal,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { useUiStore } from '@/stores/uiStore';
import { useChatStore } from '@/stores/chatStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { PROVIDER_BY_ID } from '@/constants/providers';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { formatRelativeTime } from '@/utils/format';
import { useTranslation } from '@/lib/i18n';

interface NavDefinition {
  name: string;
  labelKey: string;
  icon: LucideIcon;
  route: string;
  hintKey: string;
}

const NAV: NavDefinition[] = [
  { name: 'agent', labelKey: 'nav.agent', icon: Bot, route: '/(tabs)/agent', hintKey: 'nav.agentHint' },
  { name: 'sessions', labelKey: 'nav.sessions', icon: History, route: '/(tabs)/sessions', hintKey: 'nav.sessionsHint' },
  { name: 'workspace', labelKey: 'nav.workspace', icon: SquareTerminal, route: '/(tabs)/workspace', hintKey: 'nav.workspaceHint' },
  { name: 'skills', labelKey: 'nav.skills', icon: Puzzle, route: '/(tabs)/skills', hintKey: 'nav.skillsHint' },
  { name: 'settings', labelKey: 'nav.settings', icon: Settings, route: '/(tabs)/settings', hintKey: 'nav.settingsHint' },
];

const DRAWER_WIDTH = Math.min(324, Dimensions.get('window').width * 0.86);

export function Sidebar(): React.ReactElement | null {
  const { colors, fonts, radius } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const open = useUiStore((state) => state.drawerOpen);
  const closeDrawer = useUiStore((state) => state.closeDrawer);
  const [visible, setVisible] = useState(open);
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;

  const sessions = useChatStore((state) => state.sessions);
  const activeSessionId = useChatStore((state) => state.activeSessionId);
  const createSession = useChatStore((state) => state.createSession);
  const selectSession = useChatStore((state) => state.selectSession);
  const settings = useSettingsStore((state) => state.settings);
  const models = useSettingsStore((state) => state.models);
  const modelName =
    (models[settings.providerId] ?? []).find((model) => model.id === settings.modelId)?.name ??
    settings.modelId ??
    'No model';

  useEffect(() => {
    if (open) {
      setVisible(true);
      Animated.spring(progress, {
        toValue: 1,
        useNativeDriver: true,
        damping: 24,
        stiffness: 240,
        mass: 0.8,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setVisible(false);
      });
    }
  }, [open, progress]);

  if (!visible) return null;

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-DRAWER_WIDTH, 0],
  });
  const backdropOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const go = (route: string): void => {
    closeDrawer();
    router.push(route as never);
  };

  const startNewSession = (): void => {
    closeDrawer();
    void createSession();
    router.push('/(tabs)/agent');
  };

  const openSession = (id: string): void => {
    closeDrawer();
    void selectSession(id);
    router.push('/(tabs)/agent');
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        pointerEvents="none"
        style={[styles.backdrop, { backgroundColor: colors.overlay, opacity: backdropOpacity }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close navigation drawer"
        onPress={closeDrawer}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[
          styles.drawer,
          {
            width: DRAWER_WIDTH,
            backgroundColor: colors.surfaceLow,
            borderRightColor: colors.border,
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 14,
            transform: [{ translateX }],
          },
        ]}
      >
        <View style={styles.brandRow}>
          <RajmaLogo size={38} />
          <View style={styles.brandText}>
            <Text style={[styles.brandName, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
              Rajma Chawal
            </Text>
            <Text style={[styles.brandMeta, { color: colors.outline, fontFamily: fonts.mono }]}>
              ANDROID CODING AGENT
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close drawer"
            onPress={closeDrawer}
            style={[styles.close, { backgroundColor: colors.surfaceHigh, borderRadius: radius.sm }]}
          >
            <X color={colors.onMuted} size={17} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start a new session"
          onPress={startNewSession}
          style={({ pressed }) => [
            styles.newSession,
            {
              backgroundColor: colors.primary,
              borderRadius: radius.md,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Plus color={colors.onPrimary} size={17} strokeWidth={2.6} />
          <Text style={[styles.newSessionText, { color: colors.onPrimary, fontFamily: fonts.semibold }]}>
            {t('drawer.newSession')}
          </Text>
        </Pressable>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <Text style={[styles.sectionLabel, { color: colors.outline, fontFamily: fonts.monoSemibold }]}>
            {t('drawer.navigation')}
          </Text>
          <View style={styles.nav}>
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = pathname.includes(item.name);
              return (
                <Pressable
                  key={item.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    go(item.route);
                  }}
                  style={({ pressed }) => [
                    styles.navRow,
                    {
                      backgroundColor: active ? colors.accentSoft : pressed ? colors.surfaceHigh : 'transparent',
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.navIcon,
                      { backgroundColor: active ? colors.primary : colors.surfaceHigh, borderRadius: radius.sm },
                    ]}
                  >
                    <Icon color={active ? colors.onPrimary : colors.onMuted} size={16} strokeWidth={2.1} />
                  </View>
                  <View style={styles.navText}>
                    <Text
                      style={[
                        styles.navLabel,
                        { color: active ? colors.onSurface : colors.onMuted, fontFamily: fonts.medium },
                      ]}
                    >
                      {t(item.labelKey)}
                    </Text>
                    <Text style={[styles.navHint, { color: colors.outline, fontFamily: fonts.regular }]}>
                      {t(item.hintKey)}
                    </Text>
                  </View>
                  {active ? <View style={[styles.activeDot, { backgroundColor: colors.primary }]} /> : null}
                </Pressable>
              );
            })}
          </View>

          {sessions.length > 0 ? (
            <>
              <Text
                style={[
                  styles.sectionLabel,
                  { color: colors.outline, fontFamily: fonts.monoSemibold, marginTop: 18 },
                ]}
              >
                {t('drawer.recent')}
              </Text>
              <View style={styles.sessions}>
                {sessions.slice(0, 6).map((session) => {
                  const active = session.id === activeSessionId;
                  return (
                    <Pressable
                      key={session.id}
                      accessibilityRole="button"
                      onPress={() => openSession(session.id)}
                      style={({ pressed }) => [
                        styles.sessionRow,
                        {
                          backgroundColor: active ? colors.accentSoft : pressed ? colors.surfaceHigh : 'transparent',
                          borderRadius: radius.sm,
                        },
                      ]}
                    >
                      <View style={[styles.sessionDot, { backgroundColor: active ? colors.primary : colors.outlineVariant }]} />
                      <View style={styles.sessionText}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.sessionTitle,
                            { color: active ? colors.onSurface : colors.onMuted, fontFamily: fonts.medium },
                          ]}
                        >
                          {session.title}
                        </Text>
                        <Text style={[styles.sessionMeta, { color: colors.outline, fontFamily: fonts.mono }]}>
                          {formatRelativeTime(session.updatedAt)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          onPress={() => go('/(tabs)/settings')}
          style={[styles.footer, { borderTopColor: colors.border }]}
        >
          <View style={styles.footerText}>
            <Text numberOfLines={1} style={[styles.modelName, { color: colors.onSurface, fontFamily: fonts.monoMedium }]}>
              {modelName}
            </Text>
            <Text style={[styles.providerName, { color: colors.outline, fontFamily: fonts.mono }]}>
              {PROVIDER_BY_ID[settings.providerId]?.short ?? settings.providerId}
            </Text>
          </View>
          <Settings color={colors.outline} size={16} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRightWidth: 1,
    paddingHorizontal: 14,
    gap: 12,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandText: { flex: 1, gap: 2 },
  brandName: { fontSize: 17, letterSpacing: -0.2 },
  brandMeta: { fontSize: 8.5, letterSpacing: 1.1 },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  newSession: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    marginTop: 2,
  },
  newSessionText: { fontSize: 14 },
  scroll: { paddingBottom: 12 },
  sectionLabel: { fontSize: 9, letterSpacing: 1.2, marginBottom: 6, marginLeft: 2 },
  nav: { gap: 2 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 },
  navIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  navText: { flex: 1, gap: 1 },
  navLabel: { fontSize: 13.5 },
  navHint: { fontSize: 10.5 },
  activeDot: { width: 5, height: 5, borderRadius: 3 },
  sessions: { gap: 1 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 6 },
  sessionDot: { width: 5, height: 5, borderRadius: 3 },
  sessionText: { flex: 1, gap: 1 },
  sessionTitle: { fontSize: 12 },
  sessionMeta: { fontSize: 9 },
  footer: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerText: { flex: 1, gap: 1 },
  modelName: { fontSize: 10.5 },
  providerName: { fontSize: 9 },
});
