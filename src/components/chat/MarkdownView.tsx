import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Check, Copy } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, typeScale } from '@/constants/theme';
import { clamp } from '@/utils/format';

type BlockType = 'paragraph' | 'heading' | 'code' | 'ul' | 'ol' | 'quote' | 'hr';

interface Block {
  type: BlockType;
  text: string;
  level?: number;
  language?: string;
  items?: string[];
}

function parseBlocks(content: string): Block[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (/^```/.test(line)) {
      const language = line.slice(3).trim();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index] ?? '')) {
        code.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: 'code', text: code.join('\n'), language });
      continue;
    }
    if (/^#{1,4}\s+/.test(line)) {
      const match = /^(#{1,4})\s+(.*)$/.exec(line);
      blocks.push({
        type: 'heading',
        level: match?.[1]?.length ?? 1,
        text: (match?.[2] ?? '').replace(/#+\s*$/, ''),
      });
      index += 1;
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index] ?? '')) {
        items.push((lines[index] ?? '').replace(/^\s*[-*+]\s+/, ''));
        index += 1;
      }
      blocks.push({ type: 'ul', text: '', items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index] ?? '')) {
        items.push((lines[index] ?? '').replace(/^\s*\d+[.)]\s+/, ''));
        index += 1;
      }
      blocks.push({ type: 'ol', text: '', items });
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index] ?? '')) {
        quote.push((lines[index] ?? '').replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push({ type: 'quote', text: quote.join(' ') });
      continue;
    }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
      blocks.push({ type: 'hr', text: '' });
      index += 1;
      continue;
    }
    if (line.trim() === '') {
      index += 1;
      continue;
    }
    const paragraph: string[] = [line];
    index += 1;
    while (
      index < lines.length &&
      (lines[index] ?? '').trim() !== '' &&
      !/^(```|#{1,4}\s|>|\s*[-*+]\s+|\s*\d+[.)]\s+|(\s*(---+|\*\*\*+)\s*$))/.test(lines[index] ?? '')
    ) {
      paragraph.push(lines[index] ?? '');
      index += 1;
    }
    blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
  }
  return blocks;
}

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'switch', 'case',
  'break', 'continue', 'class', 'extends', 'import', 'from', 'export', 'default', 'new', 'async',
  'await', 'try', 'catch', 'finally', 'throw', 'typeof', 'instanceof', 'interface', 'type', 'enum',
  'implements', 'public', 'private', 'protected', 'static', 'readonly', 'as', 'in', 'of', 'this',
  'super', 'null', 'undefined', 'true', 'false', 'def', 'elif', 'lambda', 'pass', 'with', 'yield',
  'struct', 'fn', 'pub', 'use', 'impl', 'match', 'mut', 'package', 'func', 'go', 'defer',
]);

const TOKEN_REGEX = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

interface Token {
  text: string;
  kind: 'plain' | 'comment' | 'string' | 'number' | 'keyword' | 'function';
}

function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;
  const regex = new RegExp(TOKEN_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index), kind: 'plain' });
    }
    const value = match[0];
    let kind: Token['kind'] = 'plain';
    if (value.startsWith('//') || value.startsWith('#') || value.startsWith('/*')) kind = 'comment';
    else if (/^['"`]/.test(value)) kind = 'string';
    else if (/^\d/.test(value)) kind = 'number';
    else if (KEYWORDS.has(value)) kind = 'keyword';
    else if (line[match.index + value.length] === '(') kind = 'function';
    tokens.push({ text: value, kind });
    lastIndex = match.index + value.length;
  }
  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), kind: 'plain' });
  }
  return tokens;
}

function InlineText({
  text,
  color,
  fontFamily,
  fontSize,
  lineHeight,
}: {
  text: string;
  color: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
}): React.ReactElement {
  const { colors } = useTheme();
  const parts = useMemo(() => {
    const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
    const result: Array<{ text: string; style: 'plain' | 'bold' | 'code' | 'italic' | 'link'; href?: string }> = [];
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > last) result.push({ text: text.slice(last, match.index), style: 'plain' });
      const value = match[0];
      if (value.startsWith('**')) result.push({ text: value.slice(2, -2), style: 'bold' });
      else if (value.startsWith('`')) result.push({ text: value.slice(1, -1), style: 'code' });
      else if (value.startsWith('*')) result.push({ text: value.slice(1, -1), style: 'italic' });
      else {
        const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(value);
        result.push({ text: linkMatch?.[1] ?? value, style: 'link', href: linkMatch?.[2] });
      }
      last = match.index + value.length;
    }
    if (last < text.length) result.push({ text: text.slice(last), style: 'plain' });
    return result;
  }, [text]);

  return (
    <Text style={{ color, fontFamily, fontSize, lineHeight }}>
      {parts.map((part, index) => {
        if (part.style === 'bold') {
          return (
            <Text key={index} style={{ fontFamily: fonts.semibold }}>
              {part.text}
            </Text>
          );
        }
        if (part.style === 'code') {
          return (
            <Text
              key={index}
              style={{
                fontFamily: fonts.mono,
                fontSize: Math.max(11, fontSize - 1),
                color: colors.secondary,
              }}
            >
              {part.text}
            </Text>
          );
        }
        if (part.style === 'italic') {
          return (
            <Text key={index} style={{ fontStyle: 'italic' }}>
              {part.text}
            </Text>
          );
        }
        if (part.style === 'link') {
          return (
            <Text
              key={index}
              style={{ color: colors.primary, textDecorationLine: 'underline' }}
              onPress={() => {
                if (part.href && /^https?:\/\//i.test(part.href)) {
                  void Linking.openURL(part.href);
                }
              }}
            >
              {part.text}
            </Text>
          );
        }
        return <Text key={index}>{part.text}</Text>;
      })}
    </Text>
  );
}

function CodeBlock({ code, language }: { code: string; language?: string }): React.ReactElement {
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => code.split('\n'), [code]);
  const tokenColors: Record<Token['kind'], string> = {
    plain: colors.onSurface,
    comment: colors.outline,
    string: colors.tertiary,
    number: colors.secondary,
    keyword: colors.primary,
    function: colors.warning,
  };

  const copy = async (): Promise<void> => {
    await Clipboard.setStringAsync(code);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <View style={[styles.codeBlock, { backgroundColor: colors.codeBackground, borderColor: colors.border }]}>
      <View style={[styles.codeHeader, { borderBottomColor: colors.border }]}>
        <Text style={[styles.codeLanguage, { color: colors.onMuted }]}>
          {(language || 'text').toLowerCase()}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy code"
          onPress={() => {
            void copy();
          }}
          style={styles.copyButton}
        >
          {copied ? (
            <Check color={colors.tertiary} size={13} />
          ) : (
            <Copy color={colors.onMuted} size={13} />
          )}
          <Text style={[styles.copyLabel, { color: copied ? colors.tertiary : colors.onMuted }]}>
            {copied ? 'Copied' : 'Copy'}
          </Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.codeScroll}>
        <View>
          {lines.map((line, index) => (
            <Text key={index} selectable style={[styles.codeLine, { color: colors.onSurface }]}>
              {tokenizeLine(line).map((token, tokenIndex) => (
                <Text key={tokenIndex} style={{ color: tokenColors[token.kind] }}>
                  {token.text}
                </Text>
              ))}
              {line.length === 0 ? ' ' : ''}
            </Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

export function MarkdownView({ content }: { content: string }): React.ReactElement {
  const { colors } = useTheme();
  const blocks = useMemo(() => parseBlocks(content), [content]);

  return (
    <View style={styles.markdown}>
      {blocks.map((block, index) => {
        if (block.type === 'code') {
          return <CodeBlock key={index} code={block.text} language={block.language} />;
        }
        if (block.type === 'heading') {
          const level = block.level ?? 1;
          const size = level <= 1 ? 21 : level === 2 ? 18 : level === 3 ? 16 : 14;
          return (
            <Text
              key={index}
              style={{
                color: colors.onSurface,
                fontFamily: fonts.semibold,
                fontSize: size,
                lineHeight: size * 1.35,
                marginTop: index === 0 ? 0 : 8,
              }}
            >
              {block.text}
            </Text>
          );
        }
        if (block.type === 'ul' || block.type === 'ol') {
          return (
            <View key={index} style={styles.list}>
              {(block.items ?? []).map((item, itemIndex) => (
                <View key={itemIndex} style={styles.listRow}>
                  <Text style={[styles.bullet, { color: colors.primary }]}>
                    {block.type === 'ol' ? `${itemIndex + 1}.` : '•'}
                  </Text>
                  <View style={styles.listText}>
                    <InlineText
                      text={item}
                      color={colors.onSurface}
                      fontFamily={fonts.regular}
                      fontSize={typeScale.bodyMd?.fontSize ?? 14}
                      lineHeight={typeScale.bodyMd?.lineHeight ?? 20}
                    />
                  </View>
                </View>
              ))}
            </View>
          );
        }
        if (block.type === 'quote') {
          return (
            <View key={index} style={[styles.quote, { borderLeftColor: colors.primaryContainer }]}>
              <InlineText
                text={block.text}
                color={colors.onMuted}
                fontFamily={fonts.regular}
                fontSize={13}
                lineHeight={19}
              />
            </View>
          );
        }
        if (block.type === 'hr') {
          return <View key={index} style={[styles.hr, { backgroundColor: colors.border }]} />;
        }
        return (
          <InlineText
            key={index}
            text={block.text}
            color={colors.onSurface}
            fontFamily={fonts.regular}
            fontSize={typeScale.bodyMd?.fontSize ?? 14}
            lineHeight={typeScale.bodyMd?.lineHeight ?? 20}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  markdown: { gap: 8 },
  codeBlock: {
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  codeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  codeLanguage: { fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' },
  copyButton: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 2 },
  copyLabel: { fontFamily: fonts.monoMedium, fontSize: 10 },
  codeScroll: { paddingHorizontal: 10, paddingVertical: 8 },
  codeLine: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 18 },
  list: { gap: 4 },
  listRow: { flexDirection: 'row', gap: 8 },
  bullet: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 20, width: 18 },
  listText: { flex: 1 },
  quote: { borderLeftWidth: 3, paddingLeft: 10, paddingVertical: 2 },
  hr: { height: 1, marginVertical: 4 },
});
