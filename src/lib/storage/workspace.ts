import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import type { WorkspaceInfo } from '@/types';
import {
  WorkspaceError,
  assertNotSecret,
  isSecretName,
  isTextPath,
  normalizeRelativePath,
} from './paths';

export { WorkspaceError, assertNotSecret, isTextPath, normalizeRelativePath } from './paths';

const SKIP_DIRECTORIES = new Set(['node_modules', '.git', '.expo', 'android', 'ios', 'build', 'dist']);

function root(): string {
  if (!FileSystem.documentDirectory) {
    throw new WorkspaceError('Document storage is unavailable on this platform.');
  }
  return `${FileSystem.documentDirectory}workspace/`;
}

export function getWorkspaceRoot(): string {
  return root();
}

export function resolveWorkspacePath(relativePath: string): string {
  const normalized = normalizeRelativePath(relativePath);
  assertNotSecret(normalized);
  return `${root()}${normalized}`;
}

export async function ensureWorkspace(): Promise<string> {
  const workspaceRoot = root();
  await FileSystem.makeDirectoryAsync(workspaceRoot, { intermediates: true });
  return workspaceRoot;
}

export interface WorkspaceEntry {
  path: string;
  name: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: number;
}

async function walk(
  relativeDir: string,
  depth: number,
  out: WorkspaceEntry[],
  limit: number,
): Promise<void> {
  if (out.length >= limit || depth > 12) return;
  const dirUri = `${root()}${relativeDir}`;
  let names: string[];
  try {
    names = await FileSystem.readDirectoryAsync(dirUri);
  } catch {
    return;
  }
  names.sort((a, b) => a.localeCompare(b));
  for (const name of names) {
    if (out.length >= limit) return;
    const relative = relativeDir ? `${relativeDir}/${name}` : name;
    if (SKIP_DIRECTORIES.has(name)) continue;
    if (isSecretName(name)) continue;
    try {
      const info = await FileSystem.getInfoAsync(`${root()}${relative}`);
      if (!info.exists) continue;
      const isDirectory = info.isDirectory === true;
      out.push({
        path: relative,
        name,
        isDirectory,
        size: isDirectory ? 0 : (info.size ?? 0),
        modifiedAt: info.modificationTime ? info.modificationTime * 1000 : 0,
      });
      if (isDirectory) {
        await walk(relative, depth + 1, out, limit);
      }
    } catch {
      // Skip unreadable entries.
    }
  }
}

export async function listWorkspace(
  relativeDir = '',
  recursive = false,
  limit = 500,
): Promise<WorkspaceEntry[]> {
  const normalized = normalizeRelativePath(relativeDir);
  const out: WorkspaceEntry[] = [];
  if (recursive) {
    await walk(normalized, 0, out, limit);
  } else {
    const dirUri = `${root()}${normalized}`;
    let names: string[] = [];
    try {
      names = await FileSystem.readDirectoryAsync(dirUri);
    } catch {
      return [];
    }
    names.sort((a, b) => a.localeCompare(b));
    for (const name of names) {
      if (SKIP_DIRECTORIES.has(name)) continue;
      if (isSecretName(name)) continue;
      const relative = normalized ? `${normalized}/${name}` : name;
      try {
        const info = await FileSystem.getInfoAsync(`${root()}${relative}`);
        if (!info.exists) continue;
        out.push({
          path: relative,
          name,
          isDirectory: info.isDirectory === true,
          size: info.isDirectory ? 0 : (info.size ?? 0),
          modifiedAt: info.modificationTime ? info.modificationTime * 1000 : 0,
        });
      } catch {
        // Skip.
      }
    }
  }
  return out;
}

export async function readWorkspaceFile(relativePath: string, maxBytes = 512_000): Promise<string> {
  const resolved = resolveWorkspacePath(relativePath);
  const info = await FileSystem.getInfoAsync(resolved);
  if (!info.exists || info.isDirectory) {
    throw new WorkspaceError(`File not found: ${relativePath}`);
  }
  if ((info.size ?? 0) > maxBytes) {
    throw new WorkspaceError(
      `File is too large to read (${Math.round((info.size ?? 0) / 1024)}KB). Limit is ${Math.round(maxBytes / 1024)}KB.`,
    );
  }
  return FileSystem.readAsStringAsync(resolved);
}

export async function writeWorkspaceFile(relativePath: string, content: string): Promise<void> {
  const resolved = resolveWorkspacePath(relativePath);
  const parent = resolved.slice(0, resolved.lastIndexOf('/'));
  await FileSystem.makeDirectoryAsync(parent, { intermediates: true });
  await FileSystem.writeAsStringAsync(resolved, content);
}

export async function deleteWorkspaceEntry(relativePath: string): Promise<void> {
  const resolved = resolveWorkspacePath(relativePath);
  await FileSystem.deleteAsync(resolved, { idempotent: true });
}

export async function searchWorkspace(
  query: string,
  limit = 40,
): Promise<Array<{ path: string; line: number; text: string }>> {
  const needle = query.toLowerCase();
  if (!needle.trim()) return [];
  const entries = await listWorkspace('', true, 2000);
  const results: Array<{ path: string; line: number; text: string }> = [];
  for (const entry of entries) {
    if (results.length >= limit) break;
    if (entry.isDirectory || !isTextPath(entry.path) || entry.size > 200_000) continue;
    try {
      const content = await FileSystem.readAsStringAsync(`${root()}${entry.path}`);
      const lines = content.split(/\r?\n/);
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? '';
        if (line.toLowerCase().includes(needle)) {
          results.push({ path: entry.path, line: index + 1, text: line.trim().slice(0, 240) });
          if (results.length >= limit) break;
        }
      }
    } catch {
      // Skip unreadable files.
    }
  }
  return results;
}

export async function readProjectInstructions(): Promise<string> {
  try {
    const content = await readWorkspaceFile('NEXUS.md', 32_000);
    return content.slice(0, 8_000);
  } catch {
    return '';
  }
}

export async function getWorkspaceInfo(): Promise<WorkspaceInfo> {
  const entries = await listWorkspace('', true, 2000);
  const files = entries.filter((entry) => !entry.isDirectory);
  return {
    uri: root(),
    name: 'workspace',
    displayName: 'Rajma Chawal Workspace',
    files: files.length,
    bytes: files.reduce((sum, file) => sum + file.size, 0),
  };
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, '_').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : `file_${Date.now()}`;
}

export async function importFilesFromPicker(): Promise<string[]> {
  const result = await DocumentPicker.getDocumentAsync({
    multiple: true,
    copyToCacheDirectory: true,
    type: '*/*',
  });
  if (result.canceled) return [];
  await ensureWorkspace();
  const imported: string[] = [];
  for (const asset of result.assets) {
    const safeName = sanitizeFileName(asset.name ?? 'imported');
    let target = safeName;
    let suffix = 1;
    while (true) {
      const info = await FileSystem.getInfoAsync(`${root()}${target}`);
      if (!info.exists) break;
      const dot = safeName.lastIndexOf('.');
      const base = dot > 0 ? safeName.slice(0, dot) : safeName;
      const ext = dot > 0 ? safeName.slice(dot) : '';
      target = `${base}_${suffix}${ext}`;
      suffix += 1;
    }
    await FileSystem.copyAsync({ from: asset.uri, to: `${root()}${target}` });
    imported.push(target);
  }
  return imported;
}
