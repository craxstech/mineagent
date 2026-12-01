import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  FileWarning,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react-native';
import {
  getWorkspaceRoot,
  isTextPath,
  listWorkspace,
  readWorkspaceFile,
} from '@/lib/storage/workspace';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Segmented } from '@/components/ui/Segmented';
import { formatRelativeTime } from '@/utils/format';

type Severity = 'error' | 'warning' | 'info';

interface Problem {
  id: string;
  severity: Severity;
  file: string;
  line?: number;
  title: string;
  detail: string;
}

const SECRET_NAME = /^\.env(\..*)?$|\.pem$|\.key$|\.p12$|\.keystore$|\.jks$|^id_rsa|^id_ed25519|^secrets?(\..*)?$|^credentials?(\..*)?$/i;

function severityTone(severity: Severity): 'danger' | 'warning' | 'cyan' {
  if (severity === 'error') return 'danger';
  if (severity === 'warning') return 'warning';
  return 'cyan';
}

export default function ProblemsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scannedAt, setScannedAt] = useState<number | null>(null);
  const [fileCount, setFileCount] = useState(0);
  const [filter, setFilter] = useState<'all' | Severity>('all');
  const [scanError, setScanError] = useState<string | null>(null);

  const scan = async (): Promise<void> => {
    setScanning(true);
    setScanError(null);
    const found: Problem[] = [];
    try {
      const entries = (await listWorkspace('', true, 800)).filter(
        (entry) => !entry.isDirectory && isTextPath(entry.path),
      );
      setFileCount(entries.length);
      const scannable = entries.slice(0, 300);
      for (const entry of scannable) {
        if (found.length >= 120) break;
        if (entry.size === 0) {
          found.push({
            id: `empty-${entry.path}`,
            severity: 'warning',
            file: entry.path,
            title: 'Empty file',
            detail: 'This file has no content. It may be an unfinished placeholder.',
          });
          continue;
        }
        if (entry.size > 1_048_576) {
          found.push({
            id: `large-${entry.path}`,
            severity: 'info',
            file: entry.path,
            title: 'Large text file',
            detail: 'Files over 1 MB are slow to open and exceed the agent read limit.',
          });
        }
        if (entry.size > 256_000) continue;
        let content: string;
        try {
          content = await readWorkspaceFile(entry.path, 256_000);
        } catch {
          continue;
        }
        const lines = content.split(/\r?\n/);
        let markers = 0;
        for (let index = 0; index < lines.length; index += 1) {
          const line = lines[index] ?? '';
          if (/^(<{7}|={7}|>{7})(\s|$)/.test(line)) {
            found.push({
              id: `conflict-${entry.path}-${index}`,
              severity: 'error',
              file: entry.path,
              line: index + 1,
              title: 'Unresolved merge conflict',
              detail: line.trim().slice(0, 160),
            });
          }
          const todo = /\b(TODO|FIXME|HACK|XXX)\b/.exec(line);
          if (todo && markers < 3) {
            markers += 1;
            found.push({
              id: `todo-${entry.path}-${index}`,
              severity: todo[1] === 'FIXME' || todo[1] === 'HACK' ? 'warning' : 'info',
              file: entry.path,
              line: index + 1,
              title: `${todo[1]} marker`,
              detail: line.trim().slice(0, 160),
            });
          }
          if (found.length >= 120) break;
        }
      }

      // Flag credential-like files without reading them.
      try {
        const rootNames = await FileSystem.readDirectoryAsync(getWorkspaceRoot());
        for (const name of rootNames) {
          if (SECRET_NAME.test(name)) {
            found.unshift({
              id: `secret-${name}`,
              severity: 'error',
              file: name,
              title: 'Credential-like file detected',
              detail: 'This file is blocked from agent reads. Remove it from the workspace or keep secrets in SecureStore.',
            });
          }
        }
      } catch {
        // Workspace may be empty; this is not an error.
      }

      setProblems(found);
      setScannedAt(Date.now());
    } catch (error) {
      setScanError(error instanceof Error ? error.message : 'Workspace scan failed.');
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    void scan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(
    () => (filter === 'all' ? problems : problems.filter((problem) => problem.severity === filter)),
    [filter, problems],
  );
  const errors = problems.filter((problem) => problem.severity === 'error').length;
  const warnings = problems.filter((problem) => problem.severity === 'warning').length;
  const infos = problems.filter((problem) => problem.severity === 'info').length;

  return (
    <Screen padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="Problems"
          subtitle={scannedAt ? `Static scan · ${formatRelativeTime(scannedAt)}` : 'Static workspace scan'}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Rescan workspace"
              onPress={() => void scan()}
              style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <RefreshCw color={scanning ? colors.primary : colors.onMuted} size={16} />
            </Pressable>
          }
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.summaryHeader}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.accentSoft }]}>
              <Search color={colors.primary} size={18} />
            </View>
            <View style={styles.summaryText}>
              <Text style={[styles.summaryTitle, { color: colors.onSurface }]}>Workspace scan</Text>
              <Text style={[styles.summaryMeta, { color: colors.onMuted }]}>
                {scanning
                  ? 'Reading text files…'
                  : `${fileCount} files scanned · ${problems.length} findings`}
              </Text>
            </View>
            <Chip
              label={errors > 0 ? 'ISSUES' : scanning ? 'SCANNING' : 'CLEAN'}
              tone={errors > 0 ? 'danger' : scanning ? 'accent' : 'success'}
            />
          </View>
          <View style={styles.countsRow}>
            <View style={[styles.count, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}>
              <Text style={[styles.countValue, { color: colors.destructive }]}>{errors}</Text>
              <Text style={[styles.countLabel, { color: colors.onMuted }]}>errors</Text>
            </View>
            <View style={[styles.count, { backgroundColor: 'rgba(255,212,121,0.12)', borderColor: colors.warning }]}>
              <Text style={[styles.countValue, { color: colors.warning }]}>{warnings}</Text>
              <Text style={[styles.countLabel, { color: colors.onMuted }]}>warnings</Text>
            </View>
            <View style={[styles.count, { backgroundColor: colors.cyanSoft, borderColor: colors.secondary }]}>
              <Text style={[styles.countValue, { color: colors.secondary }]}>{infos}</Text>
              <Text style={[styles.countLabel, { color: colors.onMuted }]}>notes</Text>
            </View>
          </View>
        </View>

        <Segmented
          options={[
            { value: 'all', label: `All ${problems.length}` },
            { value: 'error', label: `Errors ${errors}` },
            { value: 'warning', label: `Warnings ${warnings}` },
            { value: 'info', label: `Notes ${infos}` },
          ]}
          value={filter}
          onChange={setFilter}
          compact
        />

        {scanError ? (
          <View style={[styles.notice, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}>
            <XCircle color={colors.destructive} size={15} />
            <Text style={[styles.noticeText, { color: colors.onMuted }]}>{scanError}</Text>
          </View>
        ) : null}

        {!scanning && scannedAt && filtered.length === 0 ? (
          <View style={[styles.cleanCard, { backgroundColor: colors.greenSoft, borderColor: colors.tertiary }]}>
            <CheckCircle2 color={colors.tertiary} size={26} />
            <Text style={[styles.cleanTitle, { color: colors.onSurface }]}>No findings in this filter</Text>
            <Text style={[styles.cleanBody, { color: colors.onMuted }]}>
              The static scanner only checks merge markers, TODO/FIXME comments, empty files, large
              files and credential-like names. It is not a compiler or test runner.
            </Text>
          </View>
        ) : null}

        <View style={styles.list}>
          {filtered.map((problem) => {
            const tone = severityTone(problem.severity);
            const color =
              tone === 'danger' ? colors.destructive : tone === 'warning' ? colors.warning : colors.secondary;
            const Icon =
              problem.severity === 'error'
                ? ShieldAlert
                : problem.severity === 'warning'
                  ? AlertTriangle
                  : FileWarning;
            return (
              <Pressable
                key={problem.id}
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: '/workspace/file', params: { path: problem.file } })
                }
                style={({ pressed }) => [
                  styles.problemCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <Icon color={color} size={17} />
                <View style={styles.problemText}>
                  <View style={styles.problemTitleRow}>
                    <Text style={[styles.problemTitle, { color: colors.onSurface }]}>{problem.title}</Text>
                    <Chip label={problem.severity.toUpperCase()} tone={tone} />
                  </View>
                  <Text style={[styles.problemFile, { color: colors.secondary }]}>
                    {problem.file}
                    {problem.line ? `:${problem.line}` : ''}
                  </Text>
                  <Text numberOfLines={2} style={[styles.problemDetail, { color: colors.onMuted }]}>
                    {problem.detail}
                  </Text>
                </View>
                <ChevronRight color={colors.outline} size={15} />
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.limits, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <CircleAlert color={colors.outline} size={14} />
          <Text style={[styles.limitsText, { color: colors.outline }]}>
            This is a static text scan, not a language server. Typecheck, lint and tests run in CI or
            on a configured remote runner. Up to 300 text files / 120 findings per scan.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  content: { paddingHorizontal: spacing.md, gap: 10, paddingBottom: 36 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 12 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: { flex: 1, gap: 2 },
  summaryTitle: { fontFamily: fonts.semibold, fontSize: 13.5 },
  summaryMeta: { fontFamily: fonts.mono, fontSize: 9.5 },
  countsRow: { flexDirection: 'row', gap: 8 },
  count: { flex: 1, borderWidth: 1, borderRadius: radius.sm, padding: 8, gap: 2 },
  countValue: { fontFamily: fonts.monoSemibold, fontSize: 18 },
  countLabel: { fontFamily: fonts.mono, fontSize: 8.5 },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
  },
  noticeText: { flex: 1, fontFamily: fonts.regular, fontSize: 11, lineHeight: 16 },
  cleanCard: {
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  cleanTitle: { fontFamily: fonts.semibold, fontSize: 13 },
  cleanBody: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16, textAlign: 'center' },
  list: { gap: 8 },
  problemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  problemText: { flex: 1, gap: 3 },
  problemTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  problemTitle: { fontFamily: fonts.semibold, fontSize: 12 },
  problemFile: { fontFamily: fonts.mono, fontSize: 9.5 },
  problemDetail: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 15 },
  limits: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
    marginTop: 4,
  },
  limitsText: { flex: 1, fontFamily: fonts.regular, fontSize: 9.5, lineHeight: 14 },
});
