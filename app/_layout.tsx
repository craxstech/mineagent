import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular';
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium';
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold';
import { IBMPlexSans_700Bold } from '@expo-google-fonts/ibm-plex-sans/700Bold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono/600SemiBold';
import { useSettingsStore } from '@/stores/settingsStore';
import { useChatStore } from '@/stores/chatStore';
import { useTheme } from '@/hooks/useTheme';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { darkPalette, fonts, textScaleFor } from '@/constants/theme';
import { installUiPreferences, setUiPreferences } from '@/lib/ui/preferences';

installUiPreferences();

function syncUiPreferences(): void {
  const { settings } = useSettingsStore.getState();
  setUiPreferences(settings.fontChoice, textScaleFor(settings.textSize));
}

syncUiPreferences();
useSettingsStore.subscribe(syncUiPreferences);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

function BootScreen(): React.ReactElement {
  return (
    <View style={[styles.boot, { backgroundColor: darkPalette.background }]}>
      <RajmaLogo size={84} />
      <Text style={[styles.bootTitle, { color: darkPalette.onSurface }]}>Rajma Chawal</Text>
      <Text style={[styles.bootSubtitle, { color: darkPalette.onMuted }]}>
        Android AI coding assistant
      </Text>
      <ActivityIndicator color={darkPalette.primary} style={styles.bootSpinner} />
    </View>
  );
}

export default function RootLayout(): React.ReactElement {
  const { colors, mode } = useTheme();
  const hydrated = useSettingsStore((state) => state.hydrated);
  const hydrate = useSettingsStore((state) => state.hydrate);
  const hydrateSessions = useChatStore((state) => state.hydrateSessions);
  const [bootError, setBootError] = useState<string | null>(null);
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await hydrate();
        if (!cancelled) await hydrateSessions();
      } catch (error) {
        if (!cancelled) {
          setBootError(error instanceof Error ? error.message : 'Failed to initialize local storage.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrate, hydrateSessions]);

  const ready = (fontsLoaded || Boolean(fontError)) && hydrated;

  if (!ready) return <BootScreen />;

  if (bootError) {
    return (
      <View style={[styles.boot, { backgroundColor: colors.background }]}>
        <RajmaLogo size={72} />
        <Text style={[styles.bootTitle, { color: colors.onSurface }]}>Storage error</Text>
        <Text style={[styles.bootSubtitle, { color: colors.onMuted }]}>{bootError}</Text>
        <Text
          accessibilityRole="button"
          onPress={() => setBootError(null)}
          style={[styles.continueText, { color: colors.primary }]}
        >
          Continue with defaults
        </Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: 'fade',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
            <Stack.Screen name="setup/provider" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="setup/credentials" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="setup/models" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="workspace/file" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="workspace/diff" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="workspace/terminal" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="workspace/problems" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="tools/mcp" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="tools/permissions" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen
              name="command-palette"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="approval"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen name="plan" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          </Stack>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  bootTitle: { fontFamily: fonts.semibold, fontSize: 22, marginTop: 8 },
  bootSubtitle: { fontFamily: fonts.regular, fontSize: 13, textAlign: 'center' },
  bootSpinner: { marginTop: 12 },
  continueText: { fontFamily: fonts.semibold, fontSize: 14, marginTop: 16, padding: 8 },
});
