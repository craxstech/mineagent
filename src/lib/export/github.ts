/**
 * GitHub Export/Push Utility
 *
 * Pushes workspace files to GitHub using the GitHub Git Data API:
 *   refs → base commit → base tree → blobs → tree → commit → ref update
 *
 * This produces a single commit containing every workspace file, which is the
 * only correct way to transfer a directory through the API (the Contents API
 * creates one commit per file and hits abuse limits quickly).
 *
 * Security: the PAT lives in SecureStore and is never logged.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { listWorkspace, getWorkspaceRoot } from '@/lib/storage/workspace';
import { isSecretName } from '@/lib/storage/paths';
import { githubPatKey, githubRepoKey, loadSecret, saveSecret } from '@/lib/storage/secure';

const GITHUB_API = 'https://api.github.com';

/** Hard caps so a push cannot run away or trip GitHub write limits. */
const MAX_FILES = 500;
const MAX_FILE_BYTES = 1_000_000;
const BLOB_CONCURRENCY = 2;

export interface GitHubPushResult {
  success: boolean;
  message: string;
  commitSha?: string;
  branch?: string;
  filesPushed?: number;
}

export interface GitHubRepoConfig {
  owner: string;
  repo: string;
  branch: string;
}

export interface GitHubPushProgress {
  stage: 'reading' | 'blobs' | 'tree' | 'commit' | 'ref' | 'done';
  done: number;
  total: number;
  fileName?: string;
}

/**
 * Parse a GitHub repository URL into components.
 *
 * Accepts:
 *   https://github.com/owner/repo
 *   https://github.com/owner/repo.git
 *   https://github.com/owner/repo/tree/branch
 *   owner/repo
 *   owner/repo/branch
 *
 * Anything that is not github.com (or a bare owner/repo shorthand) is rejected,
 * as is input containing whitespace or control characters.
 */
export function parseRepoUrl(url: string): GitHubRepoConfig | null {
  if (/[\s\u0000-\u001f]/.test(url)) return null;
  const trimmed = url.trim().replace(/^\/+|\/+$/g, '');

  if (/^https?:\/\//i.test(trimmed)) {
    let host: string;
    let path: string;
    try {
      const parsed = new URL(trimmed);
      host = parsed.hostname.toLowerCase();
      path = decodeURIComponent(parsed.pathname).replace(/^\/+|\/+$/g, '');
    } catch {
      return null;
    }
    if (host !== 'github.com' && host !== 'www.github.com') return null;
    const parts = path.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    if (!/^[\w.-]+$/.test(parts[0] ?? '')) return null;
    if (!/^[\w.-]+$/.test((parts[1] ?? '').replace(/\.git$/, ''))) return null;
    const branch = extractBranch(parts, 2);
    return {
      owner: parts[0]!,
      repo: parts[1]!.replace(/\.git$/, ''),
      branch,
    };
  }

  const parts = trimmed.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  if (!/^[\w.-]+$/.test(parts[0] ?? '')) return null;
  if (!/^[\w.-]+$/.test(parts[1] ?? '')) return null;
  const branch = extractBranch(parts, 2);
  return {
    owner: parts[0]!,
    repo: parts[1]!,
    branch,
  };
}

/** Supports both `.../tree/branch` and `.../tree/branch/sub/dir` (truncated to the branch root). */
function extractBranch(parts: string[], startIndex: number): string {
  if (parts.length <= startIndex) return 'main';
  if (parts[startIndex] === 'tree' || parts[startIndex] === 'blob') {
    const branch = parts[startIndex + 1];
    return branch && /^[\w.\-/]+$/.test(branch) ? branch : 'main';
  }
  const direct = parts[startIndex];
  return direct && /^[\w.\-/]+$/.test(direct) && !direct.endsWith('.git')
    ? direct
    : 'main';
}

/**
 * Get stored GitHub configuration.
 */
export async function getGitHubConfig(): Promise<{ pat: string; repo: string }> {
  const [pat, repo] = await Promise.all([
    loadSecret(githubPatKey),
    loadSecret(githubRepoKey),
  ]);
  return {
    pat: pat ?? '',
    repo: repo ?? '',
  };
}

/**
 * Save GitHub configuration.
 */
export async function saveGitHubConfig(pat: string, repo: string): Promise<void> {
  await saveSecret(githubPatKey, pat);
  await saveSecret(githubRepoKey, repo);
}

interface GitHubApiError {
  message?: string;
  documentation_url?: string;
  errors?: Array<{ message?: string; resource?: string; code?: string }>;
}

async function ghRequest<T>(
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  let response: Response;
  try {
    response = await fetch(`${GITHUB_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: `Network error reaching api.github.com: ${error instanceof Error ? error.message : 'unknown'}`,
    };
  }

  const text = await response.text().catch(() => '');
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const apiError = parsed as GitHubApiError | null;
    const detail = apiError?.message || text.slice(0, 300) || `HTTP ${response.status}`;
    return { ok: false, status: response.status, data: null, error: detail };
  }

  return { ok: true, status: response.status, data: parsed as T };
}

interface GithubFile {
  path: string;
  mode: '100644' | '100755' | '120000' | '040000' | '160000';
  type: 'blob' | 'tree' | 'commit';
  sha: string | null;
}

interface TreeResponse extends GithubFile {
  tree: GithubFile[];
  truncated: boolean;
}

interface CommitResponse {
  sha: string;
}

interface RefResponse {
  object: { sha: string; type: string; url: string };
}

interface CommitDetail {
  sha: string;
  tree: { sha: string };
}

/** Reads a workspace file as base64 straight from disk. */
async function readFileAsBase64(
  relativePath: string,
): Promise<{ base64: string; byteLength: number } | null> {
  const info = await FileSystem.getInfoAsync(`${getWorkspaceRoot()}${relativePath}`);
  if (!info.exists) return null;
  if ((info.size ?? 0) > MAX_FILE_BYTES) {
    throw new Error(
      `${relativePath} is ${Math.round((info.size ?? 0) / 1024)}KB, above the ${Math.round(MAX_FILE_BYTES / 1024)}KB per-file push limit.`,
    );
  }
  const base64 = await FileSystem.readAsStringAsync(
    `${getWorkspaceRoot()}${relativePath}`,
    { encoding: FileSystem.EncodingType.Base64 },
  );
  const byteLength =
    info.size ?? Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  return { base64, byteLength };
}

/** Runs `worker` over `items` with a bounded number of in-flight calls. */
async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const lane = async (): Promise<void> => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index]!, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
  return results;
}

/**
 * Push workspace files to GitHub as a single commit.
 *
 * Files already present are updated in place, new files are added, and the
 * branch ref is fast-forwarded to the new commit.
 */
export async function pushToGitHub(
  message = 'Update from Rajma Chawal AI assistant',
  options: { onProgress?: (progress: GitHubPushProgress) => void } = {},
): Promise<GitHubPushResult> {
  const { pat, repo } = await getGitHubConfig();

  if (!pat) {
    return {
      success: false,
      message:
        'No GitHub token stored. Add a personal access token in Settings → GitHub first.',
    };
  }
  if (!repo) {
    return {
      success: false,
      message: 'No repository configured. Add one in Settings → GitHub first.',
    };
  }
  const config = parseRepoUrl(repo);
  if (!config) {
    return {
      success: false,
      message:
        'Invalid repository URL. Use owner/repo or https://github.com/owner/repo.',
    };
  }
  const repoPath = `/repos/${config.owner}/${config.repo}`;
  const progress = options.onProgress ?? (() => undefined);

  // 1. Gather workspace files (secrets are never pushed).
  progress({ stage: 'reading', done: 0, total: 0 });
  const entries = await listWorkspace('', true, MAX_FILES);
  const candidates = entries.filter(
    (entry) => !entry.isDirectory && !isSecretName(entry.name),
  );
  if (candidates.length === 0) {
    return { success: false, message: 'The workspace has no files to push.' };
  }
  if (entries.length >= MAX_FILES) {
    return {
      success: false,
      message: `Workspace has too many entries to push in one commit (limit ${MAX_FILES}). Split the workspace and push again.`,
    };
  }

  const targets: Array<{ path: string; mode: '100644' | '100755' }> = [];
  for (const entry of candidates) {
    const name = entry.name.toLowerCase();
    targets.push({ path: entry.path, mode: name.endsWith('.sh') ? '100755' : '100644' });
  }

  // 2. Resolve the branch head and its base tree.
  const refResult = await ghRequest<RefResponse>(
    pat,
    'GET',
    `${repoPath}/git/refs/heads/${encodeURIComponent(config.branch)}`,
  );
  if (!refResult.ok) {
    if (refResult.status === 404) {
      return {
        success: false,
        message: `Branch "${config.branch}" was not found in ${config.owner}/${config.repo}, or the token cannot read it. Check the repo, the branch name, and the token scopes.`,
      };
    }
    return { success: false, message: `Could not read the branch: ${refResult.error}` };
  }
  const baseCommitSha = refResult.data!.object.sha;

  const baseCommit = await ghRequest<CommitDetail>(
    pat,
    'GET',
    `${repoPath}/git/commits/${baseCommitSha}`,
  );
  if (!baseCommit.ok) {
    return { success: false, message: `Could not read the branch head: ${baseCommit.error}` };
  }
  const baseTreeSha = baseCommit.data!.tree.sha;

  // 3. Upload every file as a blob.
  progress({ stage: 'blobs', done: 0, total: targets.length });
  const blobs: Array<{ path: string; mode: string; sha: string }> = [];
  const failures: string[] = [];
  let blobDone = 0;

  await mapPool(targets, BLOB_CONCURRENCY, async (target) => {
    let payload: { base64: string; byteLength: number };
    try {
      const read = await readFileAsBase64(target.path);
      if (!read) return; // vanished between listing and read
      payload = read;
    } catch (error) {
      failures.push(
        `${target.path}: ${error instanceof Error ? error.message : 'unreadable'}`,
      );
      return;
    }

    const created = await ghRequest<{ sha: string }>(
      pat,
      'POST',
      `${repoPath}/git/blobs`,
      { encoding: 'base64', content: payload.base64 },
    );
    if (!created.ok) {
      failures.push(`${target.path}: ${created.error ?? 'blob upload failed'}`);
      return;
    }
    blobs.push({ path: target.path, mode: target.mode, sha: created.data!.sha });
    blobDone += 1;
    progress({ stage: 'blobs', done: blobDone, total: targets.length, fileName: target.path });
  });

  if (blobs.length === 0) {
    return {
      success: false,
      message: `No file could be uploaded. First failure: ${failures[0] ?? 'unknown'}`,
    };
  }
  if (failures.length > 0) {
    return {
      success: false,
      message: `${failures.length} file(s) failed: ${failures.slice(0, 3).join('; ')}${failures.length > 3 ? '…' : ''}`,
    };
  }

  // 4. Build a tree on top of the current branch tree.
  progress({ stage: 'tree', done: 0, total: 1 });
  const treeResult = await ghRequest<TreeResponse>(
    pat,
    'POST',
    `${repoPath}/git/trees`,
    {
      base_tree: baseTreeSha,
      tree: blobs.map((blob) => ({
        path: blob.path,
        mode: blob.mode,
        type: 'blob' as const,
        sha: blob.sha,
      })),
    },
  );
  if (!treeResult.ok) {
    return { success: false, message: `Could not build the tree: ${treeResult.error}` };
  }

  // 5. Create the commit.
  progress({ stage: 'commit', done: 0, total: 1 });
  const commitResult = await ghRequest<CommitResponse>(
    pat,
    'POST',
    `${repoPath}/git/commits`,
    {
      message,
      tree: treeResult.data!.sha,
      parents: [baseCommitSha],
    },
  );
  if (!commitResult.ok) {
    return { success: false, message: `Could not create the commit: ${commitResult.error}` };
  }
  const commitSha = commitResult.data!.sha;

  // 6. Move the branch ref.
  progress({ stage: 'ref', done: 0, total: 1 });
  const refUpdate = await ghRequest<RefResponse>(
    pat,
    'PATCH',
    `${repoPath}/git/refs/heads/${encodeURIComponent(config.branch)}`,
    { sha: commitSha, force: false },
  );
  if (!refUpdate.ok) {
    return {
      success: false,
      commitSha,
      message: `Commit ${commitSha.slice(0, 7)} was created but the branch ref was not updated: ${refUpdate.error}. The ref still points at the old commit, so nothing changed on the branch.`,
    };
  }

  progress({ stage: 'done', done: blobs.length, total: blobs.length });
  return {
    success: true,
    commitSha,
    branch: config.branch,
    filesPushed: blobs.length,
    message: `Pushed ${blobs.length} file(s) to ${config.owner}/${config.repo}@${config.branch} — commit ${commitSha.slice(0, 7)}`,
  };
}

/** Extensions that cannot be zipped as raw text and are skipped on export. */
const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'pdf', 'zip', 'gz', 'tgz',
  'apk', 'aab', 'so', 'dll', 'dylib', 'exe', 'bin', 'class', 'jar', 'keystore',
  'jks', 'ttf', 'otf', 'woff', 'woff2', 'mp3', 'mp4', 'mov', 'sqlite', 'db',
]);

export interface WorkspaceZipResult {
  uri: string;
  size: number;
  files: number;
  skipped: string[];
}

/**
 * Write a ZIP of the workspace to disk and return its URI.
 *
 * Text files are stored verbatim; binary extensions are skipped because they
 * cannot be round-tripped through the string-based workspace reader. Use the
 * in-app file viewer for those, or push to GitHub which reads them as base64.
 */
export async function createWorkspaceZipFile(): Promise<WorkspaceZipResult> {
  const JSZip = (await import('jszip')).default;
  if (!FileSystem.cacheDirectory) {
    throw new Error('App cache storage is unavailable on this device.');
  }

  const entries = await listWorkspace('', true, 2000);
  const files = entries.filter((entry) => !entry.isDirectory);
  const zip = new JSZip();
  const skipped: string[] = [];

  for (const entry of files) {
    const ext = entry.name.split('.').pop()?.toLowerCase() ?? '';
    if (BINARY_EXTENSIONS.has(ext)) {
      skipped.push(entry.path);
      continue;
    }
    try {
      const content = await FileSystem.readAsStringAsync(
        `${getWorkspaceRoot()}${entry.path}`,
      );
      zip.file(entry.path, content);
    } catch {
      skipped.push(entry.path);
    }
  }

  const base64 = await zip.generateAsync({ type: 'base64' });
  const uri = `${FileSystem.cacheDirectory}rajma-chawal-workspace.zip`;
  await FileSystem.writeAsStringAsync(uri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const info = await FileSystem.getInfoAsync(uri);
  return {
    uri,
    size: info.exists ? (info.size ?? 0) : 0,
    files: files.length - skipped.length,
    skipped,
  };
}

/**
 * Build the workspace ZIP and hand it to the OS share/save sheet.
 * Returns how many files ended up in the archive.
 */
export async function downloadWorkspaceZip(): Promise<WorkspaceZipResult> {
  const Sharing = await import('expo-sharing');
  const isAvailable = await Sharing.isAvailableAsync();
  const result = await createWorkspaceZipFile();

  if (!isAvailable) {
    return result; // archive is written; caller surfaces the path
  }
  await Sharing.shareAsync(result.uri, {
    mimeType: 'application/zip',
    dialogTitle: 'Save Rajma Chawal workspace',
    UTI: 'public.zip-archive',
  });
  return result;
}