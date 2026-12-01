import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  ChevronDown,
  ChevronUp,
  CircleAlert,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Wrench,
} from 'lucide-react-native';
import type { McpServerConfig } from '@/types';
import { useSettingsStore } from '@/stores/settingsStore';
import { loadSecret, mcpSecretKey } from '@/lib/storage/secure';
import { probeMcpServer, type McpProbeResult } from '@/lib/mcp/client';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { uid } from '@/utils/id';

export default function McpToolsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const servers = useSettingsStore((state) => state.settings.mcpServers);
  const setMcpServers = useSettingsStore((state) => state.setMcpServers);
  const saveMcpKey = useSettingsStore((state) => state.saveMcpKey);
  const removeMcpServer = useSettingsStore((state) => state.removeMcpServer);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [probes, setProbes] = useState<Record<string, McpProbeResult>>({});
  const [probing, setProbing] = useState<Record<string, boolean>>({});
  const [keyIds, setKeyIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = new Set<string>();
      for (const server of servers) {
        const secret = await loadSecret(mcpSecretKey(server.id));
        if (secret) stored.add(server.id);
      }
      if (!cancelled) setKeyIds(stored);
    })();
    return () => {
      cancelled = true;
    };
  }, [servers]);

  const probe = async (server: McpServerConfig): Promise<void> => {
    setProbing((current) => ({ ...current, [server.id]: true }));
    const secret = await loadSecret(mcpSecretKey(server.id));
    const result = await probeMcpServer(server, secret ?? undefined);
    setProbes((current) => ({ ...current, [server.id]: result }));
    setProbing((current) => ({ ...current, [server.id]: false }));
  };

  const addServer = async (): Promise<void> => {
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName) {
      setFormError('Give the server a short name.');
      return;
    }
    if (!/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
      setFormError('Enter a valid http(s) MCP endpoint URL.');
      return;
    }
    if (servers.some((server) => server.url === trimmedUrl)) {
      setFormError('This endpoint is already configured.');
      return;
    }
    const server: McpServerConfig = {
      id: uid('mcp'),
      name: trimmedName,
      url: trimmedUrl,
      enabled: true,
    };
    setMcpServers([...servers, server]);
    if (key.trim()) {
      await saveMcpKey(server.id, key.trim());
      setKeyIds((current) => new Set(current).add(server.id));
    }
    setName('');
    setUrl('');
    setKey('');
    setFormError(null);
    setShowForm(false);
    void probe(server);
  };

  const toggleServer = (server: McpServerConfig, enabled: boolean): void => {
    setMcpServers(
      servers.map((item) => (item.id === server.id ? { ...item, enabled } : item)),
    );
  };

  const confirmDelete = (server: McpServerConfig): void => {
    Alert.alert('Remove MCP server?', `"${server.name}" and its stored token will be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setMcpServers(servers.filter((item) => item.id !== server.id));
          void removeMcpServer(server.id);
          setProbes((current) => {
            const next = { ...current };
            delete next[server.id];
            return next;
          });
        },
      },
    ]);
  };

  return (
    <Screen scroll padded={false} edges={['top']}>
      <View style={styles.top}>
        <TopBar
          title="MCP Tools"
          subtitle="Model Context Protocol endpoints"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add MCP server"
              onPress={() => setShowForm((value) => !value)}
              style={[styles.addButton, { backgroundColor: colors.primary }]}
            >
              <Plus color={colors.onPrimary} size={17} />
            </Pressable>
          }
        />
      </View>

      <View style={styles.content}>
        <View style={[styles.scopeNotice, { backgroundColor: 'rgba(255,212,121,0.10)', borderColor: colors.warning }]}>
          <CircleAlert color={colors.warning} size={16} />
          <Text style={[styles.scopeText, { color: colors.onMuted }]}>
            This build can add, test and discover MCP servers, but agent tool-calling still uses only
            the built-in workspace tools. MCP tool proxying is not enabled yet. Discovery is real:
            the app performs a JSON-RPC initialize and tools/list request.
          </Text>
        </View>

        {showForm ? (
          <Card style={styles.formCard} elevated>
            <View style={styles.formTitleRow}>
              <Server color={colors.primary} size={16} />
              <Text style={[styles.formTitle, { color: colors.onSurface }]}>Add MCP server</Text>
            </View>
            <Input
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. filesystem-tools"
              autoCapitalize="none"
            />
            <Input
              label="Endpoint URL"
              value={url}
              onChangeText={setUrl}
              placeholder="https://mcp.example.com/mcp"
              keyboardType="url"
              autoCapitalize="none"
            />
            <Input
              label="Bearer token (optional)"
              value={key}
              onChangeText={setKey}
              placeholder="Stored in SecureStore"
              secureTextEntry
              right={<KeyRound color={colors.outline} size={14} />}
            />
            {formError ? (
              <Text style={[styles.formError, { color: colors.destructive }]}>{formError}</Text>
            ) : null}
            <View style={styles.formActions}>
              <Button
                label="Cancel"
                onPress={() => {
                  setShowForm(false);
                  setFormError(null);
                }}
                variant="secondary"
                size="sm"
                style={styles.flexButton}
              />
              <Button
                label="Save server"
                onPress={() => void addServer()}
                size="sm"
                style={styles.flexButton}
              />
            </View>
          </Card>
        ) : null}

        {servers.length === 0 ? (
          <EmptyState
            icon={<Plug color={colors.primary} size={26} />}
            title="No MCP servers"
            body="Add a Streamable HTTP MCP endpoint to discover its tools. Tokens are stored in SecureStore and requests are time-limited."
            actionLabel="Add your first server"
            onAction={() => setShowForm(true)}
          />
        ) : (
          <View style={styles.list}>
            {servers.map((server) => {
              const probeResult = probes[server.id];
              const isProbing = Boolean(probing[server.id]);
              return (
                <Card key={server.id} style={styles.serverCard}>
                  <View style={styles.serverHeader}>
                    <View style={[styles.serverIcon, { backgroundColor: colors.accentSoft }]}>
                      <Plug color={colors.primary} size={17} />
                    </View>
                    <View style={styles.serverText}>
                      <View style={styles.serverNameRow}>
                        <Text style={[styles.serverName, { color: colors.onSurface }]}>{server.name}</Text>
                        <Chip label={server.enabled ? 'ENABLED' : 'OFF'} tone={server.enabled ? 'success' : 'outline'} />
                        {keyIds.has(server.id) ? <Chip label="TOKEN" tone="cyan" /> : null}
                      </View>
                      <Text numberOfLines={1} style={[styles.serverUrl, { color: colors.onMuted }]}>
                        {server.url}
                      </Text>
                    </View>
                    <Switch
                      accessibilityLabel={`${server.enabled ? 'Disable' : 'Enable'} ${server.name}`}
                      value={server.enabled}
                      onValueChange={(value) => toggleServer(server, value)}
                      trackColor={{ false: colors.surfaceHighest, true: colors.primaryContainer }}
                      thumbColor={server.enabled ? colors.primary : colors.onMuted}
                    />
                  </View>

                  {probeResult ? (
                    <View
                      style={[
                        styles.probe,
                        {
                          backgroundColor: probeResult.ok ? colors.greenSoft : colors.redSoft,
                          borderColor: probeResult.ok ? colors.tertiary : colors.destructive,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.probeTitle,
                          { color: probeResult.ok ? colors.tertiary : colors.destructive },
                        ]}
                      >
                        {probeResult.ok ? 'Reachable' : 'Probe failed'} · {probeResult.latencyMs}ms
                      </Text>
                      <Text style={[styles.probeMessage, { color: colors.onMuted }]}>
                        {probeResult.message}
                      </Text>
                      {probeResult.tools.length > 0 ? (
                        <View style={styles.tools}>
                          {probeResult.tools.slice(0, 12).map((tool) => (
                            <View key={tool} style={[styles.toolTag, { backgroundColor: colors.surfaceHigh }]}>
                              <Wrench color={colors.secondary} size={10} />
                              <Text style={[styles.toolText, { color: colors.onMuted }]}>{tool}</Text>
                            </View>
                          ))}
                          {probeResult.tools.length > 12 ? (
                            <Text style={[styles.moreTools, { color: colors.outline }]}>
                              +{probeResult.tools.length - 12} more
                            </Text>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={[styles.serverActions, { borderTopColor: colors.border }]}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void probe(server)}
                      style={[styles.action, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}
                    >
                      <RefreshCw color={isProbing ? colors.primary : colors.onMuted} size={13} />
                      <Text style={[styles.actionText, { color: colors.onMuted }]}>
                        {isProbing ? 'Probing…' : 'Test & discover'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${server.name}`}
                      onPress={() => confirmDelete(server)}
                      style={[styles.action, styles.deleteAction, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}
                    >
                      <Trash2 color={colors.destructive} size={13} />
                    </Pressable>
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        <View style={[styles.footer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.footerTitle, { color: colors.onSurface }]}>Transport contract</Text>
          <Text style={[styles.footerText, { color: colors.onMuted }]}>
            Streamable HTTP JSON-RPC 2.0. Initialize responses may be JSON or SSE. The app sends
            Mcp-Session-Id when the server issues one. stdio servers are not supported on Android.
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.md },
  content: { paddingHorizontal: spacing.md, gap: 10, paddingBottom: 36 },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
  },
  scopeText: { flex: 1, fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
  formCard: { gap: 10 },
  formTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  formTitle: { fontFamily: fonts.semibold, fontSize: 14 },
  formError: { fontFamily: fonts.regular, fontSize: 11 },
  formActions: { flexDirection: 'row', gap: 8 },
  flexButton: { flex: 1 },
  list: { gap: 9 },
  serverCard: { gap: 10 },
  serverHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  serverIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverText: { flex: 1, gap: 2 },
  serverNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  serverName: { fontFamily: fonts.semibold, fontSize: 13 },
  serverUrl: { fontFamily: fonts.mono, fontSize: 9 },
  probe: { borderWidth: 1, borderRadius: radius.sm, padding: 9, gap: 4 },
  probeTitle: { fontFamily: fonts.monoSemibold, fontSize: 9.5 },
  probeMessage: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  toolTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  toolText: { fontFamily: fonts.mono, fontSize: 8.5 },
  moreTools: { fontFamily: fonts.mono, fontSize: 8.5, alignSelf: 'center' },
  serverActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderTopWidth: 1,
    paddingTop: 9,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.sm,
    minHeight: 36,
    paddingHorizontal: 10,
  },
  deleteAction: { flex: 0, minWidth: 42 },
  actionText: { fontFamily: fonts.medium, fontSize: 10.5 },
  footer: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 4, marginTop: 4 },
  footerTitle: { fontFamily: fonts.semibold, fontSize: 11.5 },
  footerText: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15 },
});
