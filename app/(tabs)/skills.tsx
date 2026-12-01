import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  FlaskConical,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import { BUILT_IN_SKILLS } from '@/constants/skills';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { Chip } from '@/components/ui/Chip';
import { Card } from '@/components/ui/Card';

const SKILL_ICONS: Record<string, LucideIcon> = {
  'code-review': Code2,
  'test-author': FlaskConical,
  refactor: Wrench,
  docs: BookOpen,
  security: ShieldCheck,
};

export default function SkillsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const enabledSkills = useSettingsStore((state) => state.settings.enabledSkills);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const [expanded, setExpanded] = useState<string | null>('code-review');

  const toggle = (id: string): void => {
    const enabled = enabledSkills.includes(id);
    updateSettings({
      enabledSkills: enabled ? enabledSkills.filter((skill) => skill !== id) : [...enabledSkills, id],
    });
  };

  return (
    <Screen scroll edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colors.onSurface }]}>Skills</Text>
          <Text style={[styles.subtitle, { color: colors.onMuted }]}>
            Prompt modules injected into every active session
          </Text>
        </View>
        <View style={[styles.countPill, { backgroundColor: colors.accentSoft, borderColor: colors.primaryContainer }]}>
          <Puzzle color={colors.primary} size={13} />
          <Text style={[styles.countText, { color: colors.primary }]}>
            {enabledSkills.length}/{BUILT_IN_SKILLS.length}
          </Text>
        </View>
      </View>

      <Card style={styles.intro} elevated>
        <Sparkles color={colors.primary} size={17} />
        <View style={styles.introText}>
          <Text style={[styles.introTitle, { color: colors.onSurface }]}>How skills work</Text>
          <Text style={[styles.introBody, { color: colors.onMuted }]}>
            Enabled skills append focused instructions to the system prompt. They do not execute code
            on their own, and they never bypass tool approvals. Keep two or three active for the best
            results.
          </Text>
        </View>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.outline }]}>BUILT-IN SKILLS</Text>

      <View style={styles.list}>
        {BUILT_IN_SKILLS.map((skill) => {
          const Icon = SKILL_ICONS[skill.id] ?? Puzzle;
          const active = enabledSkills.includes(skill.id);
          const isOpen = expanded === skill.id;
          return (
            <View
              key={skill.id}
              style={[
                styles.skillCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: active ? colors.primaryContainer : colors.border,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                onPress={() => setExpanded(isOpen ? null : skill.id)}
                style={styles.skillHeader}
              >
                <View style={[styles.iconBox, { backgroundColor: active ? colors.accentSoft : colors.surfaceHigh }]}>
                  <Icon color={active ? colors.primary : colors.onMuted} size={18} />
                </View>
                <View style={styles.skillText}>
                  <View style={styles.skillNameRow}>
                    <Text style={[styles.skillName, { color: colors.onSurface }]}>{skill.name}</Text>
                    {active ? <Chip label="ACTIVE" tone="success" /> : <Chip label="OFF" tone="outline" />}
                  </View>
                  <Text style={[styles.skillDescription, { color: colors.onMuted }]}>
                    {skill.description}
                  </Text>
                </View>
                {isOpen ? (
                  <ChevronUp color={colors.outline} size={16} />
                ) : (
                  <ChevronDown color={colors.outline} size={16} />
                )}
              </Pressable>

              {isOpen ? (
                <View style={[styles.skillBody, { borderTopColor: colors.border }]}>
                  <Text style={[styles.instructionsLabel, { color: colors.outline }]}>
                    SYSTEM INSTRUCTION
                  </Text>
                  <Text style={[styles.instructions, { color: colors.onMuted }]}>
                    {skill.instructions}
                  </Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: active }}
                accessibilityLabel={`${active ? 'Disable' : 'Enable'} ${skill.name}`}
                onPress={() => toggle(skill.id)}
                style={[
                  styles.toggleButton,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceHigh,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                {active ? <Check color={colors.onPrimary} size={13} strokeWidth={3} /> : null}
                <Text
                  style={{
                    color: active ? colors.onPrimary : colors.onMuted,
                    fontFamily: fonts.semibold,
                    fontSize: 11,
                  }}
                >
                  {active ? 'Enabled for sessions' : 'Enable skill'}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      <View style={[styles.limitNote, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <ShieldCheck color={colors.tertiary} size={15} />
        <Text style={[styles.limitText, { color: colors.onMuted }]}>
          Skills are instructions only. All workspace actions still go through the permission engine
          and approval gate.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  titleBlock: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bold, fontSize: 25, letterSpacing: -0.4 },
  subtitle: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16 },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  countText: { fontFamily: fonts.monoSemibold, fontSize: 11 },
  intro: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: spacing.lg },
  introText: { flex: 1, gap: 3 },
  introTitle: { fontFamily: fonts.semibold, fontSize: 13 },
  introBody: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 17 },
  sectionLabel: {
    fontFamily: fonts.monoSemibold,
    fontSize: 9,
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  list: { gap: 9, marginBottom: spacing.lg },
  skillCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: 10 },
  skillHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skillText: { flex: 1, gap: 3 },
  skillNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  skillName: { fontFamily: fonts.semibold, fontSize: 14 },
  skillDescription: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16 },
  skillBody: { borderTopWidth: 1, paddingTop: 10, gap: 4 },
  instructionsLabel: { fontFamily: fonts.monoSemibold, fontSize: 8.5, letterSpacing: 0.8 },
  instructions: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 17 },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingVertical: 8,
    minHeight: 38,
  },
  limitNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  limitText: { flex: 1, fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
});
