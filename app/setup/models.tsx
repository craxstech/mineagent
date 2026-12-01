import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Check,
  ChevronRight,
  Gauge,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react-native';
import type { ModelInfo } from '@/types';
import { PROVIDER_BY_ID, SEED_MODELS } from '@/constants/providers';
import { useSettingsStore } from '@/stores/settingsStore';
import { listModels } from '@/lib/provider/client';
import { describeProviderError } from '@/lib/provider/errors';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';
import { Screen } from '@/components/ui/Screen';
import { TopBar } from '@/components/ui/TopBar';
import { SetupProgress } from '@/components/setup/SetupProgress';
import { ProviderGlyph } from '@/components/setup/ProviderGlyph';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Segmented';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { ValueSlider } from '@/components/ui/ValueSlider';
import { formatTokens, truncate } from '@/utils/format';

function seedsFor(providerId: ModelInfo['providerId']): ModelInfo[] {
  return SEED_MODELS[providerId].map((model) => ({
    ...model,
    providerId,
  }));
}

function mergeLiveModels(providerId: ModelInfo['providerId'], live: ModelInfo[]): ModelInfo[] {
  const seeds = seedsFor(providerId);
  return live.map((model) => {
    const seed = seeds.find((entry) => entry.id === model.id);
    if (!seed) return model;
    return {
      ...model,
      name: seed.name || model.name,
      contextLength: model.contextLength || seed.contextLength,
      inputPrice: seed.inputPrice,
      outputPrice: seed.outputPrice,
      tags: seed.tags,
      description: seed.description,
    };
  });
}

export default function ModelsScreen(): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  const settings = useSettingsStore((state) => state.settings);
  const config = useSettingsStore((state) => state.providers[state.settings.providerId]);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const updateParameters = useSettingsStore((state) => state.updateParameters);
  const setModels = useSettingsStore((state) => state.setModels);
  const providerId = settings.providerId;
  const definition = PROVIDER_BY_ID[providerId];

  const [models, setLocalModels] = useState<ModelInfo[]>(() => seedsFor(providerId));
  const [loading, setLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(() => {
    const seeds = seedsFor(providerId);
    return seeds.find((model) => model.id === settings.modelId)?.id ?? seeds[0]?.id ?? '';
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadCatalog = async (): Promise<void> => {
    setLoading(true);
    setCatalogError(null);
    try {
      const liveModels = await listModels(config);
      if (liveModels.length > 0) {
        const merged = mergeLiveModels(providerId, liveModels);
        setLocalModels(merged);
        setModels(providerId, merged);
        setLive(true);
        setSelected((current) =>
          merged.some((model) => model.id === current) ? current : merged[0]?.id ?? '',
        );
      } else {
        setLocalModels(seedsFor(providerId));
        setCatalogError('The provider returned an empty model list.');
        setLive(false);
      }
    } catch (error) {
      setLocalModels(seedsFor(providerId));
      setCatalogError(describeProviderError(error));
      setLive(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelected((current) => {
      const candidates = seedsFor(providerId);
      if (candidates.some((model) => model.id === current)) return current;
      return candidates.find((model) => model.id === settings.modelId)?.id ?? candidates[0]?.id ?? '';
    });
    setSearch('');
    void loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return models;
    return models.filter((model) =>
      [model.name, model.id, model.description ?? '', model.tags.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [models, search]);

  const selectedModel = models.find((model) => model.id === selected);

  const save = async (): Promise<void> => {
    if (!selected) {
      setSaveError('Select a model before continuing.');
      return;
    }
    setSaveError(null);
    setSaving(true);
    try {
      updateSettings({ providerId, modelId: selected, onboarded: true });
      router.replace('/(tabs)/agent');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <TopBar
        title="Provider & Model Setup"
        subtitle="Pick a coding model and tune its guardrails"
        right={<Chip label="STEP 3" tone="accent" />}
      />
      <SetupProgress current={3} />

      <Card style={styles.providerStrip} elevated>
        <ProviderGlyph id={providerId} boxSize={38} size={18} />
        <View style={styles.providerInfo}>
          <Text style={[styles.providerName, { color: colors.onSurface }]}>{definition.name}</Text>
          <Text numberOfLines={1} style={[styles.providerUrl, { color: colors.outline }]}>
            {config.baseUrl}
          </Text>
        </View>
        <Chip
          label={live ? `${models.length} LIVE` : `${models.length} SEED`}
          tone={live ? 'success' : 'warning'}
        />
      </Card>

      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <Sparkles color={colors.primary} size={17} />
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Models for Coding</Text>
        </View>
        <Text style={[styles.sectionMeta, { color: colors.onMuted }]}>
          {loading ? 'syncing…' : `${filtered.length} available`}
        </Text>
      </View>

      <View style={styles.catalogActions}>
        <View style={[styles.searchRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Search color={colors.outline} size={15} />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Filter models by tag, context, parameter…"
            style={styles.searchInput}
            inputStyle={{ minHeight: 38 }}
          />
          {search ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearch('')}
            >
              <X color={colors.outline} size={14} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh model catalog"
          onPress={() => void loadCatalog()}
          style={[styles.refreshButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <RefreshCw color={loading ? colors.primary : colors.onMuted} size={16} />
        </Pressable>
      </View>

      {catalogError ? (
        <View style={[styles.catalogNotice, { backgroundColor: colors.redSoft, borderColor: colors.destructive }]}>
          <Text style={[styles.catalogNoticeText, { color: colors.onMuted }]}>
            Live catalog unavailable: {truncate(catalogError, 180)} Showing bundled model seeds; chat
            requests will still use {config.baseUrl}.
          </Text>
        </View>
      ) : null}

      <View style={styles.modelList}>
        {filtered.map((model) => {
          const active = model.id === selected;
          return (
            <Pressable
              key={model.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => setSelected(model.id)}
              style={({ pressed }) => [
                styles.modelCard,
                {
                  backgroundColor: active ? colors.surfaceHigh : colors.surface,
                  borderColor: active ? colors.primaryContainer : colors.border,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              <View style={styles.modelHeader}>
                <ProviderGlyph id={providerId} boxed={false} size={18} />
                <View style={styles.modelTitleColumn}>
                  <View style={styles.modelNameRow}>
                    <Text style={[styles.modelName, { color: colors.onSurface }]}>{model.name}</Text>
                    {active ? <Chip label="ACTIVE CHOICE" tone="success" /> : null}
                  </View>
                  <Text style={[styles.modelMeta, { color: colors.onMuted }]}>
                    {model.description ? `${model.description} · ` : ''}
                    {model.contextLength > 0 ? `${formatTokens(model.contextLength)} ctx` : 'context unknown'}
                    {model.inputPrice !== undefined ? ` · $${model.inputPrice}/1M in` : ''}
                  </Text>
                </View>
                <View
                  style={[
                    styles.selectMark,
                    {
                      backgroundColor: active ? colors.primary : 'transparent',
                      borderColor: active ? colors.primary : colors.outlineVariant,
                    },
                  ]}
                >
                  {active ? (
                    <Check color={colors.onPrimary} size={14} strokeWidth={3} />
                  ) : (
                    <Text style={[styles.plus, { color: colors.outline }]}>+</Text>
                  )}
                </View>
              </View>

              {model.tags.length > 0 ? (
                <View style={styles.tags}>
                  {model.tags.slice(0, 5).map((tag) => (
                    <Chip key={tag} label={tag} tone={active ? 'accent' : 'default'} />
                  ))}
                </View>
              ) : null}

              {active ? (
                <View style={[styles.tuner, { borderTopColor: colors.border }]}>
                  <ValueSlider
                    label="Temperature"
                    value={settings.parameters.temperature}
                    min={0}
                    max={2}
                    step={0.05}
                    onChange={(value) => updateParameters({ temperature: value })}
                    formatValue={(value) => value.toFixed(2)}
                  />
                  <View style={styles.numericRow}>
                    <Input
                      label="Max tokens"
                      value={String(settings.parameters.maxTokens)}
                      onChangeText={(value) => {
                        const parsed = Number(value.replace(/[^0-9]/g, ''));
                        if (Number.isFinite(parsed) && parsed > 0) {
                          updateParameters({ maxTokens: Math.min(parsed, 131_072) });
                        }
                      }}
                      keyboardType="number-pad"
                      style={styles.numericField}
                    />
                    <Input
                      label="Top-P"
                      value={String(settings.parameters.topP)}
                      onChangeText={(value) => {
                        const parsed = Number(value.replace(/[^0-9.]/g, ''));
                        if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1) {
                          updateParameters({ topP: parsed });
                        }
                      }}
                      keyboardType="decimal-pad"
                      style={styles.numericField}
                    />
                  </View>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {filtered.length === 0 ? (
          <Text style={[styles.empty, { color: colors.onMuted }]}>
            No model matches “{search}”. Clear the filter or refresh the catalog.
          </Text>
        ) : null}
      </View>

      <Card style={styles.guardrails}>
        <View style={styles.guardrailHeader}>
          <ShieldCheck color={colors.primary} size={17} />
          <Text style={[styles.guardrailTitle, { color: colors.onSurface }]}>
            Execution Guardrails & Budget
          </Text>
        </View>

        <View style={styles.guardrailRow}>
          <Text style={[styles.guardrailLabel, { color: colors.onMuted }]}>Reasoning Token Budget</Text>
          <Text style={[styles.guardrailValue, { color: colors.secondary }]}>
            {settings.parameters.reasoningBudget === 'low'
              ? 'Low · 4k'
              : settings.parameters.reasoningBudget === 'high'
                ? 'Max · 64k'
                : 'Medium · 16k'}
          </Text>
        </View>
        <Segmented
          options={[
            { value: 'low', label: 'Low (4k)' },
            { value: 'medium', label: 'Medium (16k)' },
            { value: 'high', label: 'Max (64k)' },
          ]}
          value={settings.parameters.reasoningBudget}
          onChange={(value) => updateParameters({ reasoningBudget: value })}
        />

        <ToggleRow
          label="Approval gate for shell & write"
          description="Require a tap before file writes, commands and network tools execute."
          value={settings.parameters.approvalGate}
          onValueChange={(value) => updateParameters({ approvalGate: value })}
        />

        <ToggleRow
          label="Auto-compact context"
          description="Fold older turns when the prompt approaches 80% of the model window."
          value={settings.parameters.autoCompact}
          onValueChange={(value) => updateParameters({ autoCompact: value })}
        />
      </Card>

      {saveError ? (
        <Text style={[styles.error, { color: colors.destructive }]}>{saveError}</Text>
      ) : null}

      <Button
        label="Save & Activate Model"
        onPress={() => void save()}
        loading={saving}
        disabled={!selected}
        size="lg"
        fullWidth
        icon={<Gauge color={colors.onPrimary} size={17} />}
      />
      <View style={styles.footer}>
        <Wand2 color={colors.outline} size={12} />
        <Text style={[styles.footerText, { color: colors.outline }]}>
          {selectedModel
            ? `${selectedModel.name} selected. Model weights run on ${definition.name}; this app never downloads them.`
            : 'Select a model to activate the agent.'}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  providerStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: spacing.md },
  providerInfo: { flex: 1, gap: 2 },
  providerName: { fontFamily: fonts.semibold, fontSize: 13.5 },
  providerUrl: { fontFamily: fonts.mono, fontSize: 9.5 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 18 },
  sectionMeta: { fontFamily: fonts.mono, fontSize: 10 },
  catalogActions: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  searchRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    minHeight: 44,
  },
  searchInput: { flex: 1 },
  refreshButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogNotice: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  catalogNoticeText: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16 },
  modelList: { gap: 10, marginBottom: spacing.lg },
  modelCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: 10 },
  modelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modelTitleColumn: { flex: 1, gap: 3 },
  modelNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  modelName: { fontFamily: fonts.semibold, fontSize: 16 },
  modelMeta: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16 },
  selectMark: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 20 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tuner: { borderTopWidth: 1, paddingTop: 10, gap: 10 },
  numericRow: { flexDirection: 'row', gap: 10 },
  numericField: { flex: 1 },
  empty: { fontFamily: fonts.regular, fontSize: 12, textAlign: 'center', paddingVertical: 24 },
  guardrails: { gap: 10, marginBottom: spacing.lg },
  guardrailHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  guardrailTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  guardrailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  guardrailLabel: { fontFamily: fonts.medium, fontSize: 12.5 },
  guardrailValue: { fontFamily: fonts.monoSemibold, fontSize: 11 },
  error: { fontFamily: fonts.regular, fontSize: 12, marginBottom: spacing.sm },
  footer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  footerText: { flex: 1, fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 15 },
});
