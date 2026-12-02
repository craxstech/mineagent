import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  FolderTree,
  GitCompare,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Approval-gated writes',
    body: 'Every file write and command waits for your tap. Reads stay inside the workspace sandbox.',
    color: 'tertiary' as const,
  },
  {
    icon: FolderTree,
    title: 'Real workspace tools',
    body: 'List, read, search, edit and diff actual imported files — not simulated agent output.',
    color: 'secondary' as const,
  },
  {
    icon: Zap,
    title: 'Live provider streaming',
    body: 'NVIDIA NIM, OpenAI, OpenRouter, Groq, Together, Fireworks, Ollama or a custom endpoint.',
    color: 'primary' as const,
  },
  {
    icon: GitCompare,
    title: 'Review before apply',
    body: 'Proposed changes land in Diff Inspector with accept, discard and per-hunk controls.',
    color: 'warning' as const,
  },
];

export default function OnboardingScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <Screen scroll>
      <View style={styles.topRow}>
        <RajmaLogo size={30} showBackground={false} />
        <Chip label="ANDROID · AGENTIC" tone="accent" />
        <View style={styles.topSpacer} />
        <Chip label="v1.0" tone="outline" />
      </View>

      <View style={styles.hero}>
        <RajmaLogo size={104} />
        <Text style={[styles.brand, { color: colors.onSurface }]}>Rajma Chawal</Text>
        <Text style={[styles.tagline, { color: colors.onMuted }]}>
          An Android coding agent that reads your workspace, proposes diffs, and asks before it writes.
        </Text>
        <View style={styles.heroChips}>
          <Chip label="STREAMING" tone="success" />
          <Chip label="SANDBOXED" tone="cyan" />
          <Chip label="APPROVAL GATED" tone="accent" />
        </View>
      </View>

      <Card style={styles.features}>
        {FEATURES.map((feature, index) => {
          const Icon = feature.icon;
          const iconColor =
            feature.color === 'tertiary'
              ? colors.tertiary
              : feature.color === 'secondary'
                ? colors.secondary
                : feature.color === 'warning'
                  ? colors.warning
                  : colors.primary;
          return (
            <View
              key={feature.title}
              style={[
                styles.featureRow,
                index > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : null,
              ]}
            >
              <View style={[styles.featureIcon, { backgroundColor: colors.surfaceHigh }]}>
                <Icon color={iconColor} size={17} />
              </View>
              <View style={styles.featureText}>
                <Text style={[styles.featureTitle, { color: colors.onSurface }]}>{feature.title}</Text>
                <Text style={[styles.featureBody, { color: colors.onMuted }]}>{feature.body}</Text>
              </View>
            </View>
          );
        })}
      </Card>

      <Card style={styles.stepsCard} elevated>
        <View style={styles.stepsHeader}>
          <Text style={[styles.stepsTitle, { color: colors.onSurface }]}>Setup takes three steps</Text>
          <Sparkles color={colors.primary} size={16} />
        </View>
        <View style={styles.stepsRow}>
          {['Provider', 'API key', 'Model'].map((label, index) => (
            <React.Fragment key={label}>
              <View style={styles.stepItem}>
                <View style={[styles.stepCircle, { backgroundColor: colors.accentSoft, borderColor: colors.primaryContainer }]}>
                  <Text style={[styles.stepNumber, { color: colors.primary }]}>{index + 1}</Text>
                </View>
                <Text style={[styles.stepLabel, { color: colors.onMuted }]}>{label}</Text>
              </View>
              {index < 2 ? <View style={[styles.stepLine, { backgroundColor: colors.outlineVariant }]} /> : null}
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
        API keys are stored in the Android Keystore via SecureStore and never written to logs.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: spacing.md },
  topSpacer: { flex: 1 },
  hero: { alignItems: 'center', gap: 12, paddingVertical: spacing.xl },
  brand: { fontFamily: fonts.bold, fontSize: 32, letterSpacing: -0.6 },
  tagline: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 330,
  },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  features: { padding: 0, marginBottom: spacing.lg },
  featureRow: { flexDirection: 'row', gap: 12, padding: spacing.md },
  featureIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: { flex: 1, gap: 3 },
  featureTitle: { fontFamily: fonts.semibold, fontSize: 13 },
  featureBody: { fontFamily: fonts.regular, fontSize: 11.5, lineHeight: 17 },
  stepsCard: { gap: 14, marginBottom: spacing.lg },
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
