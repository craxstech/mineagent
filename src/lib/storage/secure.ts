import * as SecureStore from 'expo-secure-store';
import type { ProviderId } from '@/types';

const PREFIX = 'rajma.';

function namespaced(key: string): string {
  return `${PREFIX}${key}`;
}

export async function saveSecret(key: string, value: string): Promise<void> {
  const trimmed = value.trim();
  if (!trimmed) {
    await deleteSecret(key);
    return;
  }
  await SecureStore.setItemAsync(namespaced(key), trimmed, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function loadSecret(key: string): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(namespaced(key))) ?? '';
  } catch {
    return '';
  }
}

export async function deleteSecret(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(namespaced(key));
  } catch {
    // Secret may not exist.
  }
}

export const providerSecretKey = (providerId: ProviderId): string => `provider.${providerId}.key`;
export const executionSecretKey = 'execution.token';
export const mcpSecretKey = (serverId: string): string => `mcp.${serverId}.key`;
export const githubPatKey = 'github.pat';
export const githubRepoKey = 'github.repo';
