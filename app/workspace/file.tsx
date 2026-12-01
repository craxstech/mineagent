import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  Check,
  Copy,
  PencilLine,
  RefreshCw,
  Save,
  WrapText,
  X,
} from 'lucide-react-native';
import { readWorkspaceFile, writeWorkspaceFile, isTextPath } from '@/lib/storage/workspace';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { formatBytes } from '@/utils/format';

export default function FileViewerScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ path?: string }>();
  const path = Array.isArray(params.path) ? params.path[0] ?? '' : params.path ?? '';
  const name = path.split('/').pop() ?? path;
  const [wrap, setWrap] = useState(true);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const fileQuery = useQuery<string>({
    queryKey: ['workspace', 'file', path],
    queryFn: () => readWorkspaceFile(path, 512_000),
    enabled: Boolean(path),
    retry: false,
  });

  useEffect(() => {
    if (fileQuery.data !== undefined) setDraft(fileQuery.data);
  }, [fileQuery.data]);

  const content = fileQuery.data ?? '';
  const lines = useMemo(() => content.split(/\r?\n/), [content]);
  const draftLines = draft.split(/\r?\n/).length;
  const dirty = editing && draft !== content;
  const isText = path ? isTextPath(path) : false;

  const copy = async (): Promise<void> => {
    await Clipboard.setStringAsync(content);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const back = (): void => {
    if (!dirty) {
      router.back();
      return;
    }
    Alert.alert('Discard edits?', 'Unsaved changes to this file will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  const save = async (): Promise<void> => {
    setSaving(true);
    try {
      await writeWorkspaceFile(path, draft);
      await fileQuery.refetch();
      setEditing(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert('Save failed', error instanceof Error ? error.message : 'Could not write the file.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title={name || 'File viewer'}
          subtitle={path || 'No path supplied'}
          onBack={back}
          right={
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={wrap ? 'Disable line wrap' : 'Enable line wrap'}
                onPress={() => setWrap((value) => !value)}
                style={[
                  styles.iconButton,
                  { backgroundColor: wrap ? colors.accentSoft : colors.surface, borderColor: colors.border },
                ]}
              >
                <WrapText color={wrap ? colors.primary : colors.onMuted} size={16} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy file"
                onPress={() => void copy()}
                style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                {copied ? <Check color={colors.tertiary} size={16} /> : <Copy color={colors.onMuted} size={16} />}
              </Pressable>
            </View>
          }
        />
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.metaRow}>
          <Chip label={editing ? 'EDITING' : 'READ-ONLY'} tone={editing ? 'warning' : 'cyan'} />
          <Chip label={`${lines.length} lines`} tone="outline" />
          <Chip label={formatBytes(new Blob([content]).size)} tone="outline" />
          {dirty ? <Chip label="UNSAVED" tone="warning" /> : null}
        </View>

        {!isText ? (
          <Text style={[styles.error, { color: colors.destructive }]}>
            Binary files cannot be shown as text.
          </Text>
        ) : fileQuery.isLoading ? (
          <Text style={[styles.loading, { color: colors.onMuted }]}>Loading file…</Text>
        ) : fileQuery.error ? (
          <View style={[styles.errorCard, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}>
            <X color={colors.destructive} size={16} />
            <Text style={[styles.error, { color: colors.onMuted }]}>
              {fileQuery.error instanceof Error ? fileQuery.error.message : 'Could not read this file.'}
            </Text>
          </View>
        ) : editing ? (
          <View style={[styles.editor, { backgroundColor: colors.codeBackground, borderColor: colors.primaryContainer }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.editorInput, { color: colors.onSurface }]}
            />
          </View>
        ) : (
          <View style={[styles.code, { backgroundColor: colors.codeBackground, borderColor: colors.border }]}>
            {lines.map((line, index) => (
              <View key={`${index}-${line.slice(0, 12)}`} style={styles.codeRow}>
                <Text style={[styles.lineNumber, { color: colors.outline }]}>{index + 1}</Text>
                <Text
                  selectable
                  style={[
                    styles.codeLine,
                    {
                      color: colors.onSurface,
                      flex: wrap ? 1 : undefined,
                    },
                  ]}
                >
                  {line.length === 0 ? ' ' : line}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <View style={styles.footerMeta}>
          <Text style={[styles.footerText, { color: colors.outline }]}>
            {editing
              ? `${draftLines} lines · ${formatBytes(new Blob([draft]).size)}`
              : 'Sandbox path · secret files are blocked'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh file"
            onPress={() => void fileQuery.refetch()}
            style={styles.refreshButton}
          >
            <RefreshCw color={colors.onMuted} size={14} />
          </Pressable>
        </View>
        <View style={styles.footerActions}>
          {editing ? (
            <>
              <Button
                label="Cancel"
                onPress={() => {
                  if (!dirty) {
                    setEditing(false);
                    return;
                  }
                  Alert.alert('Discard edits?', 'Unsaved changes will be lost.', [
                    { text: 'Keep editing', style: 'cancel' },
                    {
                      text: 'Discard',
                      style: 'destructive',
                      onPress: () => {
                        setEditing(false);
                        setDraft(content);
                      },
                    },
                  ]);
                }}
                variant="secondary"
                size="sm"
                style={styles.flexButton}
              />
              <Button
                label="Save file"
                onPress={() => void save()}
                loading={saving}
                size="sm"
                style={styles.flexButton}
                icon={<Save color={colors.onPrimary} size={14} />}
              />
            </>
          ) : (
            <Button
              label="Edit file"
              onPress={() => setEditing(true)}
              variant="secondary"
              size="sm"
              fullWidth
              icon={<PencilLine color={colors.onSurface} size={14} />}
            />
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  headerActions: { flexDirection: 'row', gap: 6 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.sm },
  code: { borderRadius: radius.md, borderWidth: 1, paddingVertical: 8 },
  codeRow: { flexDirection: 'row', paddingHorizontal: 8 },
  lineNumber: {
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: 18,
    width: 34,
    textAlign: 'right',
    paddingRight: 8,
  },
  codeLine: { fontFamily: fonts.mono, fontSize: 11.5, lineHeight: 18 },
  editor: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    minHeight: 400,
  },
  editorInput: {
    fontFamily: fonts.mono,
    fontSize: 11.5,
    lineHeight: 18,
    minHeight: 380,
    textAlignVertical: 'top',
  },
  loading: { fontFamily: fonts.regular, fontSize: 12, padding: 24, textAlign: 'center' },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  error: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  footer: { borderTopWidth: 1, padding: spacing.md, gap: 8 },
  footerMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footerText: { fontFamily: fonts.mono, fontSize: 9, flex: 1 },
  refreshButton: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  footerActions: { flexDirection: 'row', gap: 8 },
  flexButton: { flex: 1 },
});
