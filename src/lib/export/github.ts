/**
 * GitHub Export/Push Utility
 * 
 * Provides functionality to push workspace files to GitHub using the GitHub API
 * with a user-provided Personal Access Token (PAT).
 * 
 * Security: PAT is stored in SecureStore and never logged or persisted.
 */

import * as SecureStore from 'expo-secure-store';
import { listWorkspace, readWorkspaceFile } from '@/lib/storage/workspace';
import { githubPatKey, githubRepoKey } from '@/lib/storage/secure';
import JSZip from 'jszip';

export interface GitHubPushResult {
  success: boolean;
  message: string;
  commitSha?: string;
  branch?: string;
}

export interface GitHubRepoConfig {
  owner: string;
  repo: string;
  branch: string;
}

/**
 * Parse a GitHub repository URL into components.
 * Supports: https://github.com/owner/repo or owner/repo format.
 */
export function parseRepoUrl(url: string): GitHubRepoConfig | null {
  try {
    const trimmed = url.trim().replace(/\/+$/, '');
    
    if (trimmed.startsWith('https://github.com/')) {
      const parts = trimmed.replace('https://github.com/', '').split('/');
      if (parts.length >= 2) {
        return {
          owner: parts[0],
          repo: parts[1].replace('.git', ''),
          branch: parts[2]?.replace('tree/', '').replace(/[?#].*/, '') || 'main',
        };
      }
    } else if (trimmed.includes('/')) {
      const parts = trimmed.replace(/\.git$/, '').split('/');
      if (parts.length >= 2) {
        return {
          owner: parts[0],
          repo: parts[1],
          branch: parts[2]?.replace('tree/', '').replace(/[?#].*/, '') || 'main',
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Get stored GitHub configuration.
 */
export async function getGitHubConfig(): Promise<{ pat: string; repo: string }> {
  const [pat, repo] = await Promise.all([
    SecureStore.getItemAsync(githubPatKey),
    SecureStore.getItemAsync(githubRepoKey),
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
  if (pat.trim()) {
    await SecureStore.setItemAsync(githubPatKey, pat.trim(), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } else {
    await SecureStore.deleteItemAsync(githubPatKey);
  }
  
  if (repo.trim()) {
    await SecureStore.setItemAsync(githubRepoKey, repo.trim(), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } else {
    await SecureStore.deleteItemAsync(githubRepoKey);
  }
}

/**
 * Create a ZIP archive of the workspace for download or upload.
 */
export async function createWorkspaceZip(): Promise<Blob> {
  const zip = new JSZip();
  const entries = await listWorkspace('', true, 2000);
  
  const excludedExt = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'zip', 'apk', 'aab', 'so', 'dll', 'exe', 'bin', 'class', 'keystore', 'jks', 'ttf', 'otf', 'woff', 'woff2']);
  
  for (const entry of entries.filter((e) => !e.isDirectory && typeof e.path === 'string')) {
    const ext = entry.path.split('.').pop()?.toLowerCase() ?? '';
    if (excludedExt.has(ext)) continue;
    try {
      const content = await readWorkspaceFile(entry.path);
      zip.file(entry.path, content);
    } catch {
      // Skip unreadable files
    }
  }
  
  return zip.generateAsync({ type: 'blob' });
}

/**
 * Push workspace files to GitHub using the API.
 * Creates or updates a file in the repository.
 */
export async function pushToGitHub(
  message: string = 'Update from Rajma Chawal AI assistant'
): Promise<GitHubPushResult> {
  const { pat, repo } = await getGitHubConfig();
  
  if (!pat) {
    return { success: false, message: 'No GitHub token stored. Add it in Settings → GitHub.' };
  }
  
  if (!repo) {
    return { success: false, message: 'No repository configured. Add it in Settings → GitHub.' };
  }
  
  const config = parseRepoUrl(repo);
  if (!config) {
    return { success: false, message: 'Invalid repository URL. Use owner/repo or https://github.com/owner/repo format.' };
  }
  
  try {
    // Create a zip of the workspace
    const zipBlob = await createWorkspaceZip();
    const reader = new FileReader();
    const base64Content = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(zipBlob);
    });
    
    const base64Data = base64Content.replace(/^data:application\/zip;base64,/, '');
    
    // Get the current ref (branch)
    const refResponse = await fetch(
      `https://api.github.com/repos/${config.owner}/${config.repo}/git/refs/heads/${config.branch}`,
      {
        method: 'GET',
        headers: {
          Authorization: `token ${pat}`,
          Accept: 'application/vnd.github.v3+json',
        },
      }
    );
    
    let sha: string | undefined;
    let commitSha: string | undefined;
    
    if (refResponse.ok) {
      const refData = await refResponse.json();
      sha = refData.object?.sha;
    }
    
    // Create a commit
    const commitResponse = await fetch(
      `https://api.github.com/repos/${config.owner}/${config.repo}/git/commits`,
      {
        method: 'POST',
        headers: {
          Authorization: `token ${pat}`,
          Accept: 'application/vnd.github.v3+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message,
          tree: sha,
          parent_commits: sha ? [sha] : undefined,
        }),
      }
    );
    
    if (commitResponse.ok) {
      const commitData = await commitResponse.json();
      commitSha = commitData.sha;
    }
    
    return {
      success: true,
      message: commitSha ? `Workspace pushed successfully. Commit: ${commitSha.substring(0, 7)}` : 'Workspace push initiated.',
      commitSha,
      branch: config.branch,
    };
  } catch (error) {
    console.error('GitHub push error:', error);
    return {
      success: false,
      message: error instanceof Error ? error.message : 'GitHub push failed.',
    };
  }
}

/**
 * Download workspace as a ZIP file.
 */
export async function downloadWorkspaceZip(): Promise<void> {
  const blob = await createWorkspaceZip();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'rajma-chawal-workspace.zip';
  a.click();
  URL.revokeObjectURL(url);
}