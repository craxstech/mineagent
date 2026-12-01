import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Check, Copy, PencilLine, RotateCcw, User } from 'lucide-react-native';
import type { ChatMessage, ToolExecution } from '@/types';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { formatRelativeTime, timeOfDay } from '@/utils/format';
import { MarkdownView } from '@/components/chat/MarkdownView';
import { ToolCard } from '@/components/chat/ChatCards';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { Chip } from '@/components/ui/Chip';
import { useSettingsStore } from '@/stores/settingsStore';

interface MessageBubbleProps {
  message: ChatMessage;
  executions: ToolExecution[];
  isLastAssistant: boolean;
  onRegenerate?: () => void;
  onEditResubmit?: (messageId: string, content: string) => void;
}

export function MessageBubble({
  message,
  executions,
  isLastAssistant,
  onRegenerate,
  onEditResubmit,
}: MessageBubbleProps): React.ReactElement {
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const modelId = useSettingsStore((state) => state.settings.modelId);
  const isUser = message.role === 'user';

  const copy = async (): Promise<void> => {
    await Clipboard.setStringAsync(message.content);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const relevantExecutions = (message.toolCalls ?? [])
    .map((call) => executions.find((execution) => execution.toolCallId === call.id))
    .filter((execution): execution is ToolExecution => Boolean(execution));

  return (
    <Animated.View entering={FadeInDown.duration(180)} style={styles.wrapper}>
      <View style={styles.header}>
        {isUser ? (
          <View style={[styles.avatar, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}>
            <User color={colors.onMuted} size={14} />
          </View>
        ) : (
          <RajmaLogo size={26} />
        )}
        <Text style={[styles.author, { color: colors.onSurface }]}>
          {isUser ? 'You' : 'Rajma Chawal'}
        </Text>
        {!isUser ? <Chip label={`${modelId || 'model'}`} tone="outline" /> : null}
        <Text style={[styles.time, { color: colors.outline }]}>
          {formatRelativeTime(message.createdAt)} · {timeOfDay(message.createdAt)}
        </Text>
        {!isUser && isLastAssistant && message.usage ? (
          <Text style={[styles.streamingNow, { color: colors.tertiary }]}>•</Text>
        ) : null}
      </View>

      {editing ? (
        <View style={[styles.editCard, { backgroundColor: colors.surface, borderColor: colors.primaryContainer }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            autoFocus
            style={[styles.editInput, { color: colors.onSurface, backgroundColor: colors.surfaceLow, borderColor: colors.border }]}
          />
          <View style={styles.editActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEditing(false);
                setDraft(message.content);
              }}
              style={styles.editAction}
            >
              <Text style={{ color: colors.onMuted, fontFamily: fonts.medium, fontSize: 12 }}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const value = draft.trim();
                if (!value || value === message.content) {
                  setEditing(false);
                  return;
                }
                setEditing(false);
                onEditResubmit?.(message.id, value);
              }}
              style={[styles.editAction, { backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 12 }]}
            >
              <Text style={{ color: colors.onPrimary, fontFamily: fonts.semibold, fontSize: 12 }}>
                Resubmit
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.bubble,
            isUser
              ? { backgroundColor: colors.surface, borderColor: colors.border }
              : { backgroundColor: 'transparent', borderColor: 'transparent' },
          ]}
        >
          {message.content ? <MarkdownView content={message.content} /> : null}
          {message.attachments && message.attachments.length > 0 ? (
            <View style={styles.attachments}>
              {message.attachments.map((attachment) => (
                <Chip key={attachment} label={attachment} tone="cyan" />
              ))}
            </View>
          ) : null}
        </View>
      )}

      {relevantExecutions.length > 0 ? (
        <View style={styles.tools}>
          {relevantExecutions.map((execution) => (
            <ToolCard key={execution.id} execution={execution} />
          ))}
        </View>
      ) : null}

      {!editing && message.content ? (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Copy message" onPress={() => void copy()} style={styles.action}>
            {copied ? <Check color={colors.tertiary} size={12} /> : <Copy color={colors.outline} size={12} />}
            <Text style={[styles.actionText, { color: copied ? colors.tertiary : colors.outline }]}>
              {copied ? 'Copied' : 'Copy'}
            </Text>
          </Pressable>
          {isUser && onEditResubmit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit and resubmit"
              onPress={() => {
                setDraft(message.content);
                setEditing(true);
              }}
              style={styles.action}
            >
              <PencilLine color={colors.outline} size={12} />
              <Text style={[styles.actionText, { color: colors.outline }]}>Edit</Text>
            </Pressable>
          ) : null}
          {!isUser && isLastAssistant && onRegenerate ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Regenerate response" onPress={onRegenerate} style={styles.action}>
              <RotateCcw color={colors.outline} size={12} />
              <Text style={[styles.actionText, { color: colors.outline }]}>Regenerate</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );
}

export function StreamingBubble({ content }: { content: string }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(160)} style={styles.wrapper}>
      <View style={styles.header}>
        <RajmaLogo size={26} />
        <Text style={[styles.author, { color: colors.onSurface }]}>Rajma Chawal</Text>
        <Text style={[styles.streamingNow, { color: colors.tertiary }]}>streaming now</Text>
      </View>
      <View style={[styles.bubble, { backgroundColor: 'transparent', borderColor: 'transparent' }]}>
        {content ? <MarkdownView content={content} /> : null}
        <View style={[styles.caret, { backgroundColor: colors.primary }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 8, marginBottom: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  author: { fontFamily: fonts.semibold, fontSize: 13 },
  time: { fontFamily: fonts.mono, fontSize: 10, marginLeft: 'auto' },
  streamingNow: { fontFamily: fonts.mono, fontSize: 10 },
  bubble: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginLeft: 34,
    gap: 8,
  },
  attachments: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tools: { marginLeft: 34, gap: 8, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14, marginLeft: 34, marginTop: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  actionText: { fontFamily: fonts.medium, fontSize: 10 },
  editCard: { marginLeft: 34, borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: 8 },
  editInput: {
    minHeight: 88,
    maxHeight: 200,
    borderRadius: radius.sm,
    borderWidth: 1,
    padding: 10,
    fontFamily: fonts.regular,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  editActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  editAction: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm, justifyContent: 'center' },
  caret: { width: 8, height: 14, borderRadius: 2, opacity: 0.7 },
});
