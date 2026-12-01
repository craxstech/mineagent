import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, Lock, ShieldCheck, Wifi } from 'lucide-react-native';
import { PROVIDERS, PROVIDER_BY_ID } from '@/constants/providers';
import type { ProviderId } from '@/types';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { SetupProgress } from '@/components/setup/SetupProgress';
import { ProviderGlyph } from '@/components/setup/ProviderGlyph';
import { Chip } from '@/components/ui/Chip';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function ProviderScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const settings = useSettingsStore((state) => state.settings);
  const providers = useSettingsStore((state) => state.providers);
  const providerStatus = useSettingsStore((state) => state.providerStatus);
  const updateSettings = useSettingsStore((state) => state.updateSettings);

  const select = (id: ProviderId): void => {
    updateSettings({ providerId: id });
  };

  const selected = PROVIDER_BY_ID[settings.providerId];
  const selectedConfig = providers[settings.providerId];

  return (
    <Screen scroll>
      <TopBar title="Provider & Model Setup" subtitle="Connect a hosted API or local runtime" />
      <SetupProgress current={1} />

      <View style={styles.intro}>
        <Text style={[styles.heading, { color: colors.onSurface }]}>Choose your inference provider</Text>
        <Text style={[styles.body, { color: colors.onMuted }]}>
          Rajma Chawal speaks the OpenAI-compatible protocol. Keys are encrypted on-device with
          SecureStore and never leave your phone except to the provider you choose.
        </Text>
      </View>

      <View style={styles.list}>
        {PROVIDERS.map((provider) => {
          const active = provider.id === settings.providerId;
          const config = providers[provider.id];
          const status = providerStatus[provider.id];
          return (
            <Pressable
              key={provider.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => select(provider.id)}
              style={({ pressed }) => [
                styles.providerCard,
                {
                  backgroundColor: active ? colors.surfaceHigh : colors.surface,
                  borderColor: active ? colors.primaryContainer : colors.border,
                  opacity: pressed ? 0.86 : 1,
                },
              ]}
            >
              <ProviderGlyph id={provider.id} boxSize={42} />
              <View style={styles.providerText}>
                <View style={styles.nameRow}>
                  <Text style={[styles.providerName, { color: colors.onSurface }]}>{provider.name}</Text>
                  {provider.badge ? <Chip label={provider.badge} tone="success" /> : null}
                  {provider.id === 'ollama' ? <Chip label="LOCAL" tone="cyan" /> : null}
                </View>
                <Text style={[styles.providerDescription, { color: colors.onMuted }]}>
                  {provider.description}
                </Text>
                <View style={styles.metaRow}>
                  <Lock color={colors.outline} size={10} />
                  <Text style={[styles.meta, { color: colors.outline }]}>
                    {provider.requiresKey
                      ? config.apiKey
                        ? 'Key stored securely'
                        : 'API key required'
                      : 'No key required'}
                  </Text>
                  {status ? (
                    <Text
                      style={[
                        styles.meta,
                        { color: status.ok ? colors.tertiary : colors.destructive },
                      ]}
                    >
                      · {status.ok ? 'connected' : 'check failed'}
                    </Text>
                  ) : null}
                </View>
              </View>
              <ChevronRight color={active ? colors.primary : colors.outline} size={18} />
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.detailCard}>
        <View style={styles.detailHeader}>
          <Wifi color={colors.secondary} size={16} />
          <Text style={[styles.detailTitle, { color: colors.onSurface }]}>
            {selected.name} endpoint
          </Text>
        </View>
        <Text selectable style={[styles.endpoint, { color: colors.secondary }]}>
          {selectedConfig.baseUrl}
        </Text>
        <Text style={[styles.detailHint, { color: colors.onMuted }]}>
          You can override the base URL on the credentials step. Custom OpenAI-compatible servers
          work as long as they implement <Text style={{ fontFamily: fonts.mono }}>/chat/completions</Text>{' '}
          and <Text style={{ fontFamily: fonts.mono }}>/models</Text>.
        </Text>
      </Card>

      <View style={[styles.security, { backgroundColor: colors.greenSoft, borderColor: colors.tertiary }]}>
        <ShieldCheck color={colors.tertiary} size={16} />
        <Text style={[styles.securityText, { color: colors.onMuted }]}>
          Only one provider is active at a time. Switching providers keeps existing sessions intact.
        </Text>
      </View>

      <Button
        label={selected.requiresKey && !selectedConfig.apiKey ? 'Continue to API key' : 'Continue to credentials'}
        onPress={() => router.push('/setup/credentials')}
        fullWidth
        size="lg"
        icon={<ChevronRight color={colors.onPrimary} size={17} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: 6, marginTop: spacing.md, marginBottom: spacing.lg },
  heading: { fontFamily: fonts.semibold, fontSize: 19 },
  body: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  list: { gap: 8, marginBottom: spacing.lg },
  providerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  providerText: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  providerName: { fontFamily: fonts.semibold, fontSize: 14 },
  providerDescription: { fontFamily: fonts.regular, fontSize: 11.5, lineHeight: 16 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontFamily: fonts.mono, fontSize: 9.5 },
  detailCard: { gap: 8, marginBottom: spacing.md },
  detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailTitle: { fontFamily: fonts.semibold, fontSize: 13 },
  endpoint: { fontFamily: fonts.mono, fontSize: 11.5 },
  detailHint: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 17 },
  security: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  securityText: { flex: 1, fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 16 },
});
