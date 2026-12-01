import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react-native';
import { PROVIDER_BY_ID } from '@/constants/providers';
import { useSettingsStore } from '@/stores/settingsStore';
import { testConnection } from '@/lib/provider/client';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { SetupProgress } from '@/components/setup/SetupProgress';
import { ProviderGlyph } from '@/components/setup/ProviderGlyph';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { StatusDot } from '@/components/ui/StatusDot';

export default function CredentialsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const settings = useSettingsStore((state) => state.settings);
  const config = useSettingsStore((state) => state.providers[state.settings.providerId]);
  const saveProviderKey = useSettingsStore((state) => state.saveProviderKey);
  const setProviderConfig = useSettingsStore((state) => state.setProviderConfig);
  const setProviderStatus = useSettingsStore((state) => state.setProviderStatus);
  const clearProviderStatus = useSettingsStore((state) => state.clearProviderStatus);
  const definition = PROVIDER_BY_ID[settings.providerId];

  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [keyDraft, setKeyDraft] = useState('');
  const [reveal, setReveal] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBaseUrl(config.baseUrl);
    setKeyDraft('');
    setStatus(null);
    setError(null);
  }, [config.baseUrl, settings.providerId]);

  const effectiveKey = keyDraft.trim() || config.apiKey;

  const validate = (): string | null => {
    const trimmed = baseUrl.trim();
    if (!trimmed) return 'Base URL is required.';
    if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) {
      return 'Base URL must start with http:// or https:// and contain no spaces.';
    }
    if (definition.requiresKey && !effectiveKey && settings.providerId !== 'custom') {
      return `${definition.name} requires an API key.`;
    }
    return null;
  };

  const runTest = async (): Promise<void> => {
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    setError(null);
    setTesting(true);
    setStatus(null);
    const result = await testConnection({
      ...config,
      baseUrl: baseUrl.trim(),
      apiKey: effectiveKey,
    });
    const checkedAt = Date.now();
    setStatus({ ok: result.ok, message: result.message });
    setProviderStatus(settings.providerId, {
      ok: result.ok,
      checkedAt,
      latencyMs: result.latencyMs,
      modelCount: result.modelCount,
      message: result.message,
    });
    setTesting(false);
  };

  const continueToModels = async (): Promise<void> => {
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const cleanUrl = baseUrl.trim().replace(/\/+$/, '');
      setProviderConfig(settings.providerId, { baseUrl: cleanUrl });
      if (keyDraft.trim()) await saveProviderKey(settings.providerId, keyDraft.trim());
      else if (!config.apiKey) clearProviderStatus(settings.providerId);
      router.push('/setup/models');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not store the API key.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <TopBar
        title="Provider & Model Setup"
        subtitle={`Connect ${definition.name}`}
        right={<Chip label="STEP 2" tone="accent" />}
      />
      <SetupProgress current={2} />

      <Card style={styles.identityCard} elevated>
        <View style={styles.identityRow}>
          <ProviderGlyph id={settings.providerId} boxSize={46} size={22} />
          <View style={styles.identityText}>
            <Text style={[styles.name, { color: colors.onSurface }]}>{definition.name}</Text>
            <Text style={[styles.description, { color: colors.onMuted }]}>{definition.description}</Text>
          </View>
          <Chip label={definition.requiresKey ? 'API KEY' : 'KEYLESS'} tone={definition.requiresKey ? 'accent' : 'cyan'} />
        </View>
      </Card>

      <View style={styles.form}>
        <Input
          label="Endpoint base URL"
          value={baseUrl}
          onChangeText={(value) => {
            setBaseUrl(value);
            setStatus(null);
          }}
          placeholder="https://api.provider.com/v1"
          keyboardType="url"
          hint={
            settings.providerId === 'ollama'
              ? 'From an Android device, localhost is the phone itself. Use your computer’s LAN address, e.g. http://192.168.1.20:11434/v1.'
              : 'Must expose OpenAI-compatible /chat/completions and /models routes.'
          }
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset endpoint to default"
              onPress={() => setBaseUrl(definition.defaultBaseUrl)}
              style={styles.resetButton}
            >
              <RefreshCw color={colors.onMuted} size={15} />
            </Pressable>
          }
        />

        {definition.requiresKey || config.apiKey ? (
          <Input
            label="API key"
            value={keyDraft}
            onChangeText={(value) => {
              setKeyDraft(value);
              setStatus(null);
            }}
            placeholder={config.apiKey ? 'Saved key · enter to replace' : 'Paste your API key'}
            secureTextEntry={!reveal}
            autoCapitalize="none"
            autoCorrect={false}
            hint="Stored in the Android Keystore via SecureStore. Never written to logs, sessions, or exports."
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={reveal ? 'Hide API key' : 'Show API key'}
                onPress={() => setReveal((value) => !value)}
                style={styles.resetButton}
              >
                {reveal ? (
                  <EyeOff color={colors.onMuted} size={16} />
                ) : (
                  <Eye color={colors.onMuted} size={16} />
                )}
              </Pressable>
            }
          />
        ) : (
          <View style={[styles.keyless, { backgroundColor: colors.cyanSoft, borderColor: colors.secondary }]}>
            <KeyRound color={colors.secondary} size={16} />
            <Text style={[styles.keylessText, { color: colors.onMuted }]}>
              {definition.name} does not require an API key. Make sure the endpoint is reachable from
              this device.
            </Text>
          </View>
        )}
      </View>

      {status ? (
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: status.ok ? colors.greenSoft : colors.redSoft,
              borderColor: status.ok ? colors.tertiary : colors.destructive,
            },
          ]}
        >
          {status.ok ? (
            <CheckCircle2 color={colors.tertiary} size={18} />
          ) : (
            <XCircle color={colors.destructive} size={18} />
          )}
          <View style={styles.statusText}>
            <Text
              style={[
                styles.statusTitle,
                { color: status.ok ? colors.tertiary : colors.destructive },
              ]}
            >
              {status.ok ? 'Connection verified' : 'Connection failed'}
            </Text>
            <Text selectable style={[styles.statusMessage, { color: colors.onMuted }]}>
              {status.message}
            </Text>
          </View>
        </View>
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>
          {error}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Button
          label={testing ? 'Testing…' : 'Test connection'}
          onPress={() => void runTest()}
          variant="secondary"
          loading={testing}
          icon={<RefreshCw color={colors.onSurface} size={15} />}
          fullWidth
        />
        <Button
          label="Continue to model select"
          onPress={() => void continueToModels()}
          loading={saving}
          size="lg"
          fullWidth
          icon={<ChevronRight color={colors.onPrimary} size={17} />}
        />
      </View>

      <View style={styles.footer}>
        <View style={styles.footerRow}>
          <ShieldCheck color={colors.tertiary} size={13} />
          <Text style={[styles.footerText, { color: colors.onMuted }]}>
            Keys stay on-device. Sessions only store prompts, responses and tool output.
          </Text>
        </View>
        <View style={styles.footerRow}>
          <StatusDot tone={config.apiKey ? 'success' : 'muted'} />
          <Text style={[styles.footerText, { color: colors.outline }]}>
            {config.apiKey ? 'A key is already stored for this provider.' : 'No key stored yet.'}
          </Text>
        </View>
        {definition.docsUrl ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(definition.docsUrl)}
            style={styles.docsButton}
          >
            <Text style={[styles.docsText, { color: colors.primary }]}>
              Get a {definition.name} key →
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identityCard: { marginVertical: spacing.md },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityText: { flex: 1, gap: 3 },
  name: { fontFamily: fonts.semibold, fontSize: 16 },
  description: { fontFamily: fonts.regular, fontSize: 11.5, lineHeight: 16 },
  form: { gap: spacing.md, marginBottom: spacing.md },
  resetButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  keyless: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  keylessText: { flex: 1, fontFamily: fonts.regular, fontSize: 11.5, lineHeight: 17 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  statusText: { flex: 1, gap: 2 },
  statusTitle: { fontFamily: fonts.semibold, fontSize: 12.5 },
  statusMessage: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16 },
  error: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, marginBottom: spacing.md },
  actions: { gap: 10 },
  footer: { gap: 8, marginTop: spacing.lg, paddingBottom: spacing.xl },
  footerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  footerText: { flex: 1, fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 15 },
  docsButton: { paddingVertical: 4 },
  docsText: { fontFamily: fonts.medium, fontSize: 12 },
});
