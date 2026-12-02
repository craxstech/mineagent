import * as FileSystem from 'expo-file-system/legacy';
import { getWorkspaceRoot } from '@/lib/storage/workspace';

const BUILD_ARTIFACTS = new Set([
  'node_modules',
  '.git',
  '.expo',
  '.gradle',
  'android',
  'ios',
  'build',
  'dist',
  'coverage',
  '__pycache__',
  '.next',
  '.turbo',
]);

export interface CleanupResult {
  removed: string[];
  bytes: number;
}

async function directorySize(uri: string, depth = 0): Promise<number> {
  if (depth > 8) return 0;
  let total = 0;
  try {
    const names = await FileSystem.readDirectoryAsync(uri);
    for (const name of names) {
      const child = `${uri}${name}`;
      const info = await FileSystem.getInfoAsync(child);
      if (!info.exists) continue;
      if (info.isDirectory) {
        total += await directorySize(`${child}/`, depth + 1);
      } else {
        total += info.size ?? 0;
      }
    }
  } catch {
    return total;
  }
  return total;
}

/** Size of the app's disposable cache directory in bytes. */
export async function getCacheSize(): Promise<number> {
  if (!FileSystem.cacheDirectory) return 0;
  return directorySize(FileSystem.cacheDirectory);
}

/** Deletes everything inside the app cache. Returns the bytes that were freed. */
export async function clearAppCache(): Promise<number> {
  if (!FileSystem.cacheDirectory) return 0;
  const before = await getCacheSize();
  let names: string[] = [];
  try {
    names = await FileSystem.readDirectoryAsync(FileSystem.cacheDirectory);
  } catch {
    return 0;
  }
  await Promise.all(
    names.map((name) =>
      FileSystem.deleteAsync(`${FileSystem.cacheDirectory}${name}`, { idempotent: true }).catch(
        () => undefined,
      ),
    ),
  );
  return before;
}

/**
 * Removes generated folders from the imported workspace (node_modules, .git,
 * build output, native shells). Source files are never touched. The user has
 * to confirm because a re-import is needed to restore those folders.
 */
export async function cleanWorkspaceArtifacts(): Promise<CleanupResult> {
  const root = getWorkspaceRoot();
  let names: string[] = [];
  try {
    names = await FileSystem.readDirectoryAsync(root);
  } catch {
    return { removed: [], bytes: 0 };
  }
  const removed: string[] = [];
  let bytes = 0;
  for (const name of names) {
    if (!BUILD_ARTIFACTS.has(name)) continue;
    const uri = `${root}${name}`;
    try {
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists) continue;
      if (info.isDirectory) {
        bytes += await directorySize(`${uri}/`);
      } else {
        bytes += info.size ?? 0;
      }
      await FileSystem.deleteAsync(uri, { idempotent: true });
      removed.push(name);
    } catch {
      // Leave anything that cannot be removed and report the rest.
    }
  }
  return { removed, bytes };
}
