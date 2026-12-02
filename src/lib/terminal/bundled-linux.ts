/**
 * Bundled Linux backend.
 *
 * The APK packages an aarch64 `proot` binary as `libproot.so` and a compressed
 * Alpine minirootfs as a native Android asset. Android cannot spawn a bare
 * file inside the app's documents directory on API 28+, so the process itself
 * is started by the RajmaShell native module after the rootfs is extracted to
 * the app's private files directory with symlinks and file modes preserved.
 */

import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { getWorkspaceRoot } from '@/lib/storage/workspace';

export interface LinuxState {
  available: boolean;
  ready: boolean;
  prootAvailable: boolean;
  rootfsExtracted: boolean;
  prootPath: string | null;
  rootfsPath: string | null;
  reason?: string;
}

export interface LinuxCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

interface NativeRajmaShell {
  linuxState(): Promise<LinuxState>;
  prepareLinux(): Promise<LinuxState>;
  executeLinux(
    command: string,
    workspaceRoot: string,
    cwd: string,
    timeoutMs: number,
  ): Promise<LinuxCommandResult>;
}

let nativePromise: Promise<NativeRajmaShell | null> | undefined;

async function getNativeShell(): Promise<NativeRajmaShell | null> {
  if (Platform.OS !== 'android') return null;
  if (nativePromise) return nativePromise;

  nativePromise = (async () => {
    try {
      const expo = await import('expo');
      const native = expo.requireNativeModule('RajmaShell');
      return native as NativeRajmaShell;
    } catch {
      // A JS-only environment (Metro web, unit tests) has no native module.
      nativePromise = Promise.resolve(null);
      return null;
    }
  })();

  return nativePromise;
}

function normalizeState(state: LinuxState | null | undefined): LinuxState {
  const safe: LinuxState = {
    available: Boolean(state),
    ready: state?.ready ?? false,
    prootAvailable: state?.prootAvailable ?? false,
    rootfsExtracted: state?.rootfsExtracted ?? false,
    prootPath: state?.prootPath ?? null,
    rootfsPath: state?.rootfsPath ?? null,
  };
  if (state?.reason) safe.reason = state.reason;
  return safe;
}

/**
 * Reports whether the native shell host is linked in this build. This does not
 * mean the rootfs is extracted yet — use `prepareLinux()` for that.
 */
export async function getBundledLinuxState(): Promise<LinuxState> {
  const native = await getNativeShell();
  if (!native) {
    return {
      available: false,
      ready: false,
      prootAvailable: false,
      rootfsExtracted: false,
      prootPath: null,
      rootfsPath: null,
      reason: 'The RajmaShell native module is not linked in this build.',
    };
  }

  try {
    const state = normalizeState(await native.linuxState());
    if (state.available && !state.prootAvailable) {
      state.available = false;
      state.reason = state.reason ?? 'libproot.so is not installed for this device ABI.';
    }
    return state;
  } catch (error) {
    return {
      available: true,
      ready: false,
      prootAvailable: false,
      rootfsExtracted: false,
      prootPath: null,
      rootfsPath: null,
      reason: error instanceof Error ? error.message : 'Could not read bundled Linux state.',
    };
  }
}

export async function isBundledLinuxAvailable(): Promise<boolean> {
  const state = await getBundledLinuxState();
  return state.available && state.ready;
}

/**
 * Extracts the bundled rootfs. Safe to call repeatedly; it is a no-op once the
 * rootfs marker exists.
 */
export async function initBundledLinux(): Promise<boolean> {
  const native = await getNativeShell();
  if (!native) return false;
  try {
    const state = normalizeState(await native.prepareLinux());
    return state.ready;
  } catch {
    return false;
  }
}

export async function executeInBundledLinux(
  command: string,
  cwd = '',
  timeoutMs = 60_000,
): Promise<LinuxCommandResult> {
  const startedAt = Date.now();
  const native = await getNativeShell();
  if (!native) {
    return {
      stdout: '',
      stderr:
        'The bundled Linux image is packaged, but the RajmaShell native module is not linked in this build.',
      exitCode: 1,
      durationMs: Date.now() - startedAt,
    };
  }

  try {
    const state = await getBundledLinuxState();
    if (state.available && !state.ready) {
      await native.prepareLinux();
    }
    return await native.executeLinux(command, getWorkspaceRoot(), cwd, timeoutMs);
  } catch (error) {
    return {
      stdout: '',
      stderr: error instanceof Error ? error.message : 'Bundled Linux execution failed.',
      exitCode: 1,
      durationMs: Date.now() - startedAt,
    };
  }
}

function fileUri(path: string): string {
  if (path.startsWith('file://')) return path;
  return `file://${path.startsWith('/') ? '' : '/'}${path}`;
}

async function sizeOf(path: string, directory: boolean): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(fileUri(path));
    if (!info.exists) return 0;
    if (info.isDirectory) return directorySize(fileUri(path), 0);
    return info.size ?? 0;
  } catch {
    return 0;
  }
}

async function directorySize(uri: string, depth: number): Promise<number> {
  if (depth > 10) return 0;
  let total = 0;
  const base = uri.endsWith('/') ? uri : `${uri}/`;
  try {
    const names = await FileSystem.readDirectoryAsync(uri);
    for (const name of names) {
      const child = `${base}${name}`;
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

/**
 * Reports the on-device size of the extracted rootfs and the proot binary.
 * The numbers are diagnostic only; the bundled APK adds its own compressed
 * assets on top of these.
 */
export async function getBundledLinuxSize(): Promise<{ proot: number; rootfs: number }> {
  const state = await getBundledLinuxState();
  if (!state.ready) return { proot: 0, rootfs: 0 };
  const proot = state.prootPath ? await sizeOf(state.prootPath, false) : 0;
  const rootfs = state.rootfsPath ? await sizeOf(state.rootfsPath, true) : 0;
  return { proot, rootfs };
}