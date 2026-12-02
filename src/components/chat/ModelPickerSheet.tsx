import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Check, Search, X } from 'lucide-react-native';
import type { ModelInfo, ProviderId } from '@/types';
import { PROVIDERS, PROVIDER_BY_ID, SEED_MODELS } from '@/constants/providers';
import { useSettingsStore } from '@/stores/settingsStore';
import { listModels } from '@/lib/provider/client';
import { useTheme } from '@/hooks/useTheme';
import { formatCost, formatTokens } from '@/utils/format';

interface ModelPickerSheetProps {
  visible: boolean;
  onClose: () => void;
}

function seedFor(providerId: ProviderId): ModelInfo[] {
  return (SEED_MODELS[providerId] ?? []).map((model) => ({
    ...model,
    providerId,
  }));
}

function mergeModels(providerId: ProviderId, live: ModelInfo[]): ModelInfo[] {
  const seeds = seedFor(providerId);
  const byId = new Map<string, ModelInfo>();
  for (const model of seeds) byId.set(model.id, model);
  for (const model of live) {
    const seed = byId.get(model.id);
    byId.set(model.id, {
      ...seed,
      ...model,
      name: model.name || seed?.name || model.id,
      contextLength: model.contextLength || seed?.contextLength || 0,
      tags: model.tags.length > 0 ? model.tags : seed?.tags ?? [],
      inputPrice: model.inputPrice ?? seed?.inputPrice,
      outputPrice: model.outputPrice ?? seed?.outputPrice,
      description: model.description ?? seed?.description,
    });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function ModelPickerSheet({ visible, onClose }: ModelPickerSheetProps): React.ReactElement {
  const { colors, fonts, radius } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const settings = useSettingsStore((state) => state.settings);
  const providers = useSettingsStore((state) => state.providers);
  const cachedModels = useSettingsStore((state) => state.models);
  const setModels = useSettingsStore((state) => state.setModels);
  const updateSettings = useSettingsStore((state) => state.updateSettings);

  const [providerId, setProviderId] = useState<ProviderId>(settings.providerId);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setProviderId(settings.providerId);
      setQuery('');
      setError(null);
    }
  }, [visible, settings.providerId]);

  const load = useCallback(
    async (id: ProviderId, force: boolean): Promise<void> => {
      if (!force && (cachedModels[id]?.length ?? 0) > 0) return;
      const config = providers[id];
      if (!config) return;
      const definition = PROVIDER_BY_ID[id];
      if (definition.requiresKey && !config.apiKey.trim() && id !== 'custom') {
        setModels(id, seedFor(id));
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const live = await listModels(config);
        setModels(id, mergeModels(id, live));
      } catch (caught) {
        setModels(id, seedFor(id));
        setError(
          caught instanceof Error
            ? `${caught.message} Showing the offline catalog instead.`
            : 'Could not reach the provider. Showing the offline catalog.',
        );
      } finally {
        setLoading(false);
      }
    },
    [cachedModels, providers, setModels],
  );

  useEffect(() => {
    if (!visible) return;
    void load(providerId, false);
  }, [visible, providerId, load]);

  const models = cachedModels[providerId] ?? seedFor(providerId);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return models;
    return models.filter(
      (model) =>
        model.name.toLowerCase().includes(needle) ||
        model.id.toLowerCase().includes(needle) ||
        model.tags.some((tag) => tag.toLowerCase().includes(needle)),
    );
  }, [models, query]);

  const choose = (model: ModelInfo): void => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateSettings({ providerId, modelId: model.id });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceLow,
              borderColor: colors.border,
              paddingBottom: insets.bottom + 12,
            },
          ]}
        >
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.outlineVariant }]} />
          </View>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: colors.onSurface, fontFamily: fonts.semibold }]}>
                Model
              </Text>
              <Text style={[styles.subtitle, { color: colors.outline, fontFamily: fonts.regular }]}>
                Pick the engine for this session
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close model picker"
              onPress={onClose}
              style={[styles.close, { backgroundColor: colors.surfaceHigh, borderRadius: radius.sm }]}
            >
              <X color={colors.onMuted} size={17} />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.providers}>
            {PROVIDERS.map((provider) => {
              const active = provider.id === providerId;
              const config = providers[provider.id];
              const missingKey = provider.requiresKey && !config?.apiKey.trim() && provider.id !== 'custom';
              return (
                <Pressable
                  key={provider.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setProviderId(provider.id)}
                  style={[
                    styles.providerChip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.onPrimary : colors.onMuted,
                      fontFamily: fonts.medium,
                      fontSize: 11,
                    }}
                  >
                    {provider.short}
                  </Text>
                  {missingKey ? (
                    <View style={[styles.keyDot, { backgroundColor: active ? colors.onPrimary : colors.warning }]} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Search color={colors.outline} size={14} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Filter by name, tag or context"
              placeholderTextColor={colors.outline}
              style={[styles.searchInput, { color: colors.onSurface, fontFamily: fonts.regular }]}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {error ? (
            <Text style={[styles.error, { color: colors.warning, fontFamily: fonts.regular }]}>{error}</Text>
          ) : null}

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={[styles.loadingText, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                    Asking {PROVIDER_BY_ID[providerId].name} for its catalog…
                  </Text>
                </View>
              ) : (
                <Text style={[styles.empty, { color: colors.onMuted, fontFamily: fonts.regular }]}>
                  No models matched. Clear the filter or add an API key in Settings.
                </Text>
              )
            }
            renderItem={({ item }) => {
              const active = item.id === settings.modelId && providerId === settings.providerId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => choose(item)}
                  style={({ pressed }) => [
                    styles.modelRow,
                    {
                      backgroundColor: active ? colors.accentSoft : pressed ? colors.surfaceHigh : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <View style={styles.modelText}>
                    <View style={styles.modelTitleRow}>
                      <Text
                        numberOfLines={1}
                        style={[styles.modelName, { color: colors.onSurface, fontFamily: fonts.semibold }]}
                      >
                        {item.name}
                      </Text>
                      {active ? (
                        <View style={[styles.activeBadge, { backgroundColor: colors.primary, borderRadius: radius.full }]}>
                          <Check color={colors.onPrimary} size={10} strokeWidth={3} />
                          <Text style={[styles.activeText, { color: colors.onPrimary, fontFamily: fonts.semibold }]}>
                            ACTIVE
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={[styles.modelId, { color: colors.outline, fontFamily: fonts.mono }]}>
                      {item.id}
                    </Text>
                    <View style={styles.tagRow}>
                      <Text style={[styles.meta, { color: colors.onMuted, fontFamily: fonts.mono }]}>
                        {item.contextLength > 0 ? `${formatTokens(item.contextLength)} ctx` : 'ctx unknown'}
                      </Text>
                      {item.inputPrice !== undefined ? (
                        <Text style={[styles.meta, { color: colors.onMuted, fontFamily: fonts.mono }]}>
                          {formatCost(item.inputPrice)}/1M in
                        </Text>
                      ) : null}
                      {item.tags.slice(0, 2).map((tag) => (
                        <View
                          key={tag}
                          style={[styles.tag, { backgroundColor: colors.surfaceHigh, borderRadius: radius.full }]}
                        >
                          <Text style={[styles.tagText, { color: colors.onMuted, fontFamily: fonts.medium }]}>
                            {tag}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </Pressable>
              );
            }}
            ListFooterComponent={
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  router.push('/(tabs)/settings');
                }}
                style={[styles.setupRow, { borderColor: colors.border }]}
              >
                <Text style={[styles.setupText, { color: colors.primary, fontFamily: fonts.medium }]}>
                  Add or test API keys in Settings → Providers
                </Text>
              </Pressable>
            }
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  handleWrap: { alignItems: 'center', paddingVertical: 6 },
  handle: { width: 38, height: 4, borderRadius: 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 10 },
  headerText: { flex: 1, gap: 1 },
  title: { fontSize: 20, letterSpacing: -0.2 },
  subtitle: { fontSize: 12 },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  providers: { gap: 6, paddingBottom: 10 },
  providerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  keyDot: { width: 5, height: 5, borderRadius: 3 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 10,
    height: 40,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 5 },
  error: { fontSize: 10.5, lineHeight: 15, paddingBottom: 6 },
  list: { maxHeight: 430 },
  loading: { alignItems: 'center', gap: 8, paddingVertical: 30 },
  loadingText: { fontSize: 11 },
  empty: { fontSize: 12, textAlign: 'center', paddingVertical: 26, lineHeight: 18 },
  modelRow: { borderWidth: 1, padding: 11, marginBottom: 6 },
  modelText: { gap: 2 },
  modelTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modelName: { fontSize: 14, flexShrink: 1 },
  modelId: { fontSize: 9.5 },
  tagRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 3 },
  meta: { fontSize: 9 },
  tag: { paddingHorizontal: 6, paddingVertical: 2 },
  tagText: { fontSize: 8.5 },
  activeBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2 },
  activeText: { fontSize: 7.5, letterSpacing: 0.5 },
  setupRow: { borderTopWidth: 1, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  setupText: { fontSize: 11.5 },
});
