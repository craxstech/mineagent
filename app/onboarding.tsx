import React, { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Download,
  FolderTree,
  GitCompare,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { IntroScene } from '@/components/onboarding/IntroScene';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';

interface TourPage {
  icon: LucideIcon;
  title: string;
  body: string;
  hint: string;
}

const TOUR: TourPage[] = [
  {
    icon: Sparkles,
    title: 'Plan with visible steps',
    body: 'Agent mode writes a live plan, keeps exactly one step running, and shows progress above the chat. Effort controls how many tool rounds it may use.',
    hint: 'ASK · AGENT · PLAN',
  },
  {
    icon: FolderTree,
    title: 'Your workspace, by session',
    body: 'Files created or edited by a session are grouped under that session. Shared imports stay in All files, and secret-looking files are always hidden.',
    hint: 'SESSION-SEGREGATED',
  },
  {
    icon: ShieldCheck,
    title: 'Review before it lands',
    body: 'Writes, shell commands and GitHub pushes ask first. Proposed changes open in Diff Inspector with accept and discard controls before anything is applied.',
    hint: 'APPROVAL GATED',
  },
  {
    icon: Download,
    title: 'Leave the phone when you are done',
    body: 'Download the workspace as a ZIP through the Android share sheet, or push it to GitHub as one commit from Settings → GitHub.',
    hint: 'ZIP · GITHUB',
  },
];

export default function OnboardingScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const listRef = useRef<FlatList<TourPage>>(null);
  const pageWidth = Math.max(280, width - 32);

  return (
    <Screen scroll>
      <View style={styles.topRow}>
        <RajmaLogo size={30} showBackground={false} />
        <Chip label="ANDROID · AGENTIC" tone="accent" />
        <View style={styles.topSpacer} />
        <Chip label="v1.0" tone="outline" />
      </View>

      <IntroScene />

      <View style={styles.hero}>
        <Text style={[styles.brand, { color: colors.onSurface }]}>Rajma Chawal</Text>
        <Text style={[styles.tagline, { color: colors.onMuted }]}>
          An Android coding agent that reads your workspace, plans in the open, proposes diffs,
          and asks before it writes.
        </Text>
        <View style={styles.heroChips}>
          <Chip label="STREAMING" tone="success" />
          <Chip label="SANDBOXED" tone="cyan" />
          <Chip label="APPROVAL GATED" tone="accent" />
        </View>
      </View>

      <View style={styles.tourHeader}>
        <Text style={[styles.tourLabel, { color: colors.outline }]}>A QUICK TOUR</Text>
        <Text style={[styles.tourCount, { color: colors.outline }]}>
          {page + 1} / {TOUR.length}
        </Text>
      </View>

      <FlatList
        ref={listRef}
        data={TOUR}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.title}
        snapToInterval={pageWidth}
        decelerationRate="fast"
        style={styles.tourList}
        onMomentumScrollEnd={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
          setPage(Math.max(0, Math.min(TOUR.length - 1, next)));
        }}
        renderItem={({ item }) => {
          const Icon = item.icon;
          return (
            <View style={{ width: pageWidth }}>
              <Card style={styles.tourCard} elevated>
                <View style={styles.tourTop}>
                  <View style={[styles.tourIcon, { backgroundColor: colors.accentSoft }]}>
                    <Icon color={colors.primary} size={20} />
                  </View>
                  <Text style={[styles.tourHint, { color: colors.outline }]}>{item.hint}</Text>
                </View>
                <Text style={[styles.tourTitle, { color: colors.onSurface }]}>{item.title}</Text>
                <Text style={[styles.tourBody, { color: colors.onMuted }]}>{item.body}</Text>
              </Card>
            </View>
          );
        }}
      />

      <View style={styles.dots}>
        {TOUR.map((item, index) => (
          <Pressable
            key={item.title}
            accessibilityRole="button"
            accessibilityLabel={`Go to tour page ${index + 1}`}
            onPress={() => {
              listRef.current?.scrollToOffset({ offset: index * pageWidth, animated: true });
              setPage(index);
            }}
            style={[
              styles.dot,
              {
                width: index === page ? 20 : 6,
                backgroundColor: index === page ? colors.primary : colors.outlineVariant,
              },
            ]}
          />
        ))}
      </View>

      <Card style={styles.stepsCard} elevated>
        <View style={styles.stepsHeader}>
          <Text style={[styles.stepsTitle, { color: colors.onSurface }]}>Setup takes three steps</Text>
          <GitCompare color={colors.primary} size={16} />
        </View>
        <View style={styles.stepsRow}>
          {['Provider', 'API key', 'Model'].map((label, index) => (
            <React.Fragment key={label}>
              <View style={styles.stepItem}>
                <View
                  style={[
                    styles.stepCircle,
                    { backgroundColor: colors.accentSoft, borderColor: colors.primaryContainer },
                  ]}
                >
                  <Text style={[styles.stepNumber, { color: colors.primary }]}>{index + 1}</Text>
                </View>
                <Text style={[styles.stepLabel, { color: colors.onMuted }]}>{label}</Text>
              </View>
              {index < 2 ? (
                <View style={[styles.stepLine, { backgroundColor: colors.outlineVariant }]} />
              ) : null}
            </React.Fragment>
          ))}
        </View>
        <Button
          label="Connect a provider"
          onPress={() => router.push('/setup/provider')}
          icon={<ArrowRight color={colors.onPrimary} size={16} />}
          fullWidth
          size="lg"
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/(tabs)/agent')}
          style={styles.exploreButton}
        >
          <Text style={[styles.exploreText, { color: colors.onMuted }]}>Explore the app first</Text>
        </Pressable>
      </Card>

      <Text style={[styles.footer, { color: colors.outline }]}>
        API keys are stored in the Android Keystore via SecureStore and never written to logs. The
        workspace, sessions and file ownership stay on this device.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: spacing.md },
  topSpacer: { flex: 1 },
  hero: { alignItems: 'center', gap: 10, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  brand: { fontFamily: fonts.bold, fontSize: 32, letterSpacing: -0.6 },
  tagline: {
    fontFamily: fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 340,
  },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  tourHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  tourLabel: { fontFamily: fonts.monoSemibold, fontSize: 9, letterSpacing: 1.1 },
  tourCount: { fontFamily: fonts.mono, fontSize: 9 },
  tourList: { marginHorizontal: -16 },
  tourCard: { marginHorizontal: 16, padding: spacing.lg, gap: 8, minHeight: 178 },
  tourTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tourIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tourHint: { fontFamily: fonts.mono, fontSize: 8, letterSpacing: 0.7 },
  tourTitle: { fontFamily: fonts.semibold, fontSize: 18, letterSpacing: -0.2 },
  tourBody: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 19 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 12 },
  dot: { height: 6, borderRadius: 3 },
  stepsCard: { gap: 14, marginTop: 4, marginBottom: spacing.lg },
  stepsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepsTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  stepsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  stepItem: { alignItems: 'center', gap: 6 },
  stepCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumber: { fontFamily: fonts.monoSemibold, fontSize: 12 },
  stepLabel: { fontFamily: fonts.medium, fontSize: 10 },
  stepLine: { height: 1, flex: 1, marginHorizontal: 8, marginBottom: 18 },
  exploreButton: { alignItems: 'center', paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
  exploreText: { fontFamily: fonts.medium, fontSize: 12 },
  footer: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15, textAlign: 'center' },
});
