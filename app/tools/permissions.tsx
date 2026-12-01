import React from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import {
  FilePenLine,
  FileText,
  Globe,
  ServerCog,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Undo2,
} from 'lucide-react-native';
import type { PermissionSettings } from '@/types';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Button } from '@/components/ui/Button';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { StatusDot } from '@/components/ui/StatusDot';

const SAFE_DEFAULTS: PermissionSettings = {
  readFiles: true,
  fileWrites: true,
  commands: true,
  network: true,
  autoApproveReads: true,
};

interface PermissionRow {
  key: keyof PermissionSettings;
  label: string;
  description: string;
  icon: typeof FileText;
  tone: 'cyan' | 'warning' | 'danger' | 'accent';
}

const ROWS: PermissionRow[] = [
  {
    key: 'readFiles',
    label: 'Read workspace files',
    description: 'List, read and search files inside the app-private sandbox. Secret-looking paths are always blocked.',
    icon: FileText,
    tone: 'cyan',
  },
  {
    key: 'autoApproveReads',
    label: 'Auto-approve reads',
    description: 'Read-only tools run without a prompt. Turn this off to review every directory listing and file read.',
    icon: ShieldCheck,
    tone: 'accent',
  },
  {
    key: 'fileWrites',
    label: 'Write & edit files',
    description: 'Allow the agent to modify sandbox files. The approval gate still applies unless you disable it.',
    icon: FilePenLine,
    tone: 'warning',
  },
  {
    key: 'commands',
    label: 'Run commands',
    description: 'Allow the sandbox shell or your remote runner to execute commands. Every command still requires a tap.',
    icon: Terminal,
    tone: 'warning',
  },
  {
    key: 'network',
    label: 'Fetch URLs',
    description: 'Allow the agent to fetch public http(s) documents. Private hosts, localhost and metadata ranges are denied.',
    icon: Globe,
    tone: 'danger',
  },
];

export default function PermissionsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const permissions = useSettingsStore((state) => state.settings.permissions);
  const approvalGate = useSettingsStore((state) => state.settings.parameters.approvalGate);
  const updatePermissions = useSettingsStore((state) => state.updatePermissions);
  const updateParameters = useSettingsStore((state) => state.updateParameters);
  const enabledCount = ROWS.filter((row) => permissions[row.key]).length;

  const resetDefaults = (): void => {
    Alert.alert(
      'Reset permissions?',
      'Reads, writes, commands and network access will be re-enabled with the approval gate on. Auto-approve reads will also be restored.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          onPress: () => {
            updatePermissions(SAFE_DEFAULTS);
            updateParameters({ approvalGate: true });
          },
        },
      ],
    );
  };

  return (
    <Screen scroll padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="Permissions"
          subtitle="Capability controls for agent tools"
          right={<Chip label={`${enabledCount}/${ROWS.length} ON`} tone="accent" />}
        />
      </View>

      <View style={styles.content}>
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: approvalGate ? colors.greenSoft : colors.redSoft,
              borderColor: approvalGate ? colors.tertiary : colors.destructive,
            },
          ]}
        >
          {approvalGate ? (
            <ShieldCheck color={colors.tertiary} size={22} />
          ) : (
            <ShieldAlert color={colors.destructive} size={22} />
          )}
          <View style={styles.statusText}>
            <Text style={[styles.statusTitle, { color: colors.onSurface }]}>
              {approvalGate ? 'Approval gate is on' : 'Approval gate is off'}
            </Text>
            <Text style={[styles.statusBody, { color: colors.onMuted }]}>
              {approvalGate
                ? 'Writes and network fetches pause for a tap. Commands always pause, regardless of this switch.'
                : 'Writes and network fetches can run without a prompt. Commands still require approval. Turn the gate back on for normal use.'}
            </Text>
          </View>
          <StatusDot tone={approvalGate ? 'success' : 'danger'} />
        </View>

        <Text style={[styles.sectionLabel, { color: colors.outline }]}>CAPABILITIES</Text>

        <Card style={styles.card}>
          {ROWS.map((row, index) => {
            const Icon = row.icon;
            const on = permissions[row.key];
            return (
              <View key={row.key}>
                {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
                <View style={styles.rowHeader}>
                  <View
                    style={[
                      styles.iconBox,
                      { backgroundColor: on ? colors.accentSoft : colors.surfaceHigh },
                    ]}
                  >
                    <Icon color={on ? colors.primary : colors.outline} size={16} />
                  </View>
                  <Text style={[styles.rowTitle, { color: colors.onSurface }]}>{row.label}</Text>
                  <Chip label={on ? 'ON' : 'OFF'} tone={on ? row.tone : 'outline'} />
                </View>
                <View style={styles.capabilityRow}>
                  <Text style={[styles.capabilityDescription, { color: colors.onMuted }]}>
                    {row.description}
                  </Text>
                  <Switch
                    accessibilityLabel={row.label}
                    value={on}
                    onValueChange={(value) => updatePermissions({ [row.key]: value })}
                    trackColor={{ false: colors.surfaceHighest, true: colors.primaryContainer }}
                    thumbColor={on ? colors.primary : colors.onMuted}
                  />
                </View>
              </View>
            );
          })}
        </Card>

        <Text style={[styles.sectionLabel, { color: colors.outline }]}>APPROVAL GATE</Text>
        <Card style={styles.card}>
          <ToggleRow
            label="Ask before risky tools"
            description="Commands always ask. Writes and URL fetches ask while this switch is on."
            value={approvalGate}
            onValueChange={(value) => updateParameters({ approvalGate: value })}
          />
        </Card>

        <Text style={[styles.sectionLabel, { color: colors.outline }]}>WHAT CANNOT BE DISABLED</Text>
        <Card style={styles.card}>
          <View style={styles.fixedRow}>
            <ServerCog color={colors.secondary} size={15} />
            <View style={styles.fixedText}>
              <Text style={[styles.fixedTitle, { color: colors.onSurface }]}>Path sandbox</Text>
              <Text style={[styles.fixedBody, { color: colors.onMuted }]}>
                Tools resolve every path inside the app workspace. Traversal, absolute escapes and
                symlink-style tricks are rejected before any read or write.
              </Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.fixedRow}>
            <ShieldAlert color={colors.destructive} size={15} />
            <View style={styles.fixedText}>
              <Text style={[styles.fixedTitle, { color: colors.onSurface }]}>Secret file denial</Text>
              <Text style={[styles.fixedBody, { color: colors.onMuted }]}>
                .env, private keys, keystores and credential files are excluded from listing, reading,
                writing and search even when every switch above is on.
              </Text>
            </View>
          </View>
        </Card>

        <Button
          label="Reset to safe defaults"
          onPress={resetDefaults}
          variant="secondary"
          size="md"
          fullWidth
          icon={<Undo2 color={colors.onSurface} size={15} />}
        />

        <Text style={[styles.footer, { color: colors.outline }]}>
          Permissions apply to the built-in agent tools. The in-app terminal and file viewer are
          manual actions outside the agent loop, but still use the same sandbox.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  content: { paddingHorizontal: spacing.md, gap: 10, paddingBottom: 36 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  statusText: { flex: 1, gap: 3 },
  statusTitle: { fontFamily: fonts.semibold, fontSize: 13.5 },
  statusBody: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
  sectionLabel: {
    fontFamily: fonts.monoSemibold,
    fontSize: 9,
    letterSpacing: 1.1,
    marginTop: 8,
    marginBottom: 2,
  },
  card: { gap: 0 },
  divider: { height: 1, marginVertical: 2 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: fonts.medium, fontSize: 13, flex: 1 },
  capabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    paddingVertical: 8,
    paddingLeft: 38,
  },
  capabilityDescription: { flex: 1, fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
  fixedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 6 },
  fixedText: { flex: 1, gap: 2 },
  fixedTitle: { fontFamily: fonts.medium, fontSize: 12.5 },
  fixedBody: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
  footer: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    lineHeight: 15,
    paddingTop: 4,
    paddingBottom: spacing.lg,
  },
});
