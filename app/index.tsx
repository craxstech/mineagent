import React from 'react';
import { Redirect } from 'expo-router';
import { useSettingsStore } from '@/stores/settingsStore';

export default function Index(): React.ReactElement {
  const onboarded = useSettingsStore((state) => state.settings.onboarded);
  return <Redirect href={onboarded ? '/(tabs)/agent' : '/onboarding'} />;
}
