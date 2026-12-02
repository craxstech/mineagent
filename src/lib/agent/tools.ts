import type { NexusSettings, PlanState, TodoItem } from '@/types';
import type { FileDiff } from '@/utils/diff';
import type { ToolPermission } from '@/lib/agent/permissions';

export { decidePermission } from '@/lib/agent/permissions';
export type { PermissionDecision, ToolPermission } from '@/lib/agent/permissions';
import {
  WorkspaceError,
  deleteWorkspaceEntry,
  isTextPath,
  listWorkspace,
  readWorkspaceFile,
  searchWorkspace,
  writeWorkspaceFile,
} from '@/lib/storage/workspace';

import { recordSessionFile } from '@/lib/storage/db';
import { createUnifiedDiff } from '@/utils/diff';
import { uid } from '@/utils/id';

export interface ToolRunResult {
  output: string;
  diff?: FileDiff;
  proposed?: { path: string; content: string; diff: FileDiff; before: string; summary?: string };
  todos?: TodoItem[];
  plan?: PlanState;
}

export interface ToolContext {
  sessionId: string;
  settings: NexusSettings;
  signal?: AbortSignal;
  onProgress?: (text: string) => void;
}

export interface ToolSpec {
  name: string;
  description: string;
  permission: ToolPermission;
  parameters: Record<string, unknown>;
  execute: (args: Record<string, unknown>, context: ToolContext) => Promise<ToolRunResult>;
}

function argString(args: Record<string, unknown>, key: string, fallback = ''): string {
  const value = args[key];
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function argBool(args: Record<string, unknown>, key: string, fallback = false): boolean {
  const value = args[key];
  return typeof value === 'boolean' ? value : fallback;
}

const MAX_CONTENT_BYTES = 512_000;

function truncateOutput(value: string, max = 12_000): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max)}\n… (${value.length - max} characters truncated)`;
}

function assertHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new WorkspaceError('Invalid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new WorkspaceError('Only http and https URLs are allowed.');
  }
  const host = url.hostname.toLowerCase();
  const blockedHost =
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '169.254.169.254' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host);
  if (blockedHost) {
    throw new WorkspaceError('Requests to private, loopback, or link-local addresses are blocked.');
  }
  return url;
}

async function fetchReadable(url: URL, signal?: AbortSignal): Promise<ToolRunResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  const abort = (): void => controller.abort();
  signal?.addEventListener('abort', abort);
  try {
    let current = url;
    let response: Response | null = null;
    for (let hop = 0; hop < 4; hop += 1) {
      const nextResponse = await fetch(current.toString(), {
        method: 'GET',
        headers: { Accept: 'text/html,application/json,text/plain;q=0.9,*/*;q=0.5' },
        redirect: 'manual',
        signal: controller.signal,
      });
      if (nextResponse.status >= 300 && nextResponse.status < 400) {
        const location = nextResponse.headers.get('location');
        if (!location) {
          response = nextResponse;
          break;
        }
        // Re-validate every hop so a public URL cannot redirect into the LAN.
        current = assertHttpUrl(new URL(location, current).toString());
        response = nextResponse;
        continue;
      }
      response = nextResponse;
      break;
    }
    if (!response) return { output: 'Too many redirects (limit 4).' };
    if (response.url) {
      // React Native may follow redirects itself; validate the final URL too.
      assertHttpUrl(response.url);
    }
    if (!response.ok) {
      return { output: `HTTP ${response.status} ${response.statusText}` };
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!/text|json|xml|javascript|typescript/i.test(contentType)) {
      return { output: `Blocked non-text response (${contentType || 'unknown content type'}).` };
    }
    const declaredLength = Number(response.headers.get('content-length') ?? '0');
    if (Number.isFinite(declaredLength) && declaredLength > 2_000_000) {
      return { output: 'Response is larger than the 2MB fetch limit.' };
    }
    const text = (await response.text()).slice(0, 200_000);
    const cleaned = /html/i.test(contentType)
      ? text
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : text;
    return {
      output: truncateOutput(cleaned, 20_000),
    };
  } catch (error) {
    const message = error instanceof Error && error.name === 'AbortError'
      ? 'Request timed out or was cancelled.'
      : error instanceof Error
        ? error.message
        : 'Request failed.';
    return { output: message };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

export const AGENT_TOOLS: ToolSpec[] = [
  {
    name: 'list_files',
    description: 'List files and directories inside the workspace.',
    permission: 'read',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory relative to the workspace root. Empty for root.' },
        recursive: { type: 'boolean', description: 'Recurse into subdirectories.' },
      },
      additionalProperties: false,
    },
    async execute(args) {
      const path = argString(args, 'path');
      const recursive = argBool(args, 'recursive');
      const entries = await listWorkspace(path, recursive, recursive ? 400 : 500);
      if (entries.length === 0) return { output: `(empty) ${path || '/'}` };
      return {
        output: entries
          .map((entry) => `${entry.isDirectory ? 'DIR ' : 'FILE'} ${entry.path}${entry.isDirectory ? '/' : ` (${entry.size} B)`}`)
          .join('\n'),
      };
    },
  },
  {
    name: 'read_file',
    description: 'Read a UTF-8 text file from the workspace.',
    permission: 'read',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative file path.' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    async execute(args) {
      const path = argString(args, 'path');
      if (!isTextPath(path)) throw new WorkspaceError('Binary files cannot be read as text.');
      const content = await readWorkspaceFile(path, MAX_CONTENT_BYTES);
      return { output: truncateOutput(content) };
    },
  },
  {
    name: 'search_files',
    description: 'Search text files in the workspace for a case-insensitive substring.',
    permission: 'read',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Text to search for.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    async execute(args) {
      const query = argString(args, 'query');
      const results = await searchWorkspace(query, 40);
      if (results.length === 0) return { output: `No matches for "${query}".` };
      return {
        output: results.map((result) => `${result.path}:${result.line}: ${result.text}`).join('\n'),
      };
    },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a text file in the workspace. Requires user approval.',
    permission: 'write',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative file path.' },
        content: { type: 'string', description: 'Full file content.' },
      },
      required: ['path', 'content'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const path = argString(args, 'path');
      const content = argString(args, 'content');
      if (BufferByteLength(content) > MAX_CONTENT_BYTES) {
        throw new WorkspaceError('File content exceeds the 512KB write limit.');
      }
      if (!isTextPath(path)) throw new WorkspaceError('Only text files can be written.');
      let before = '';
      try {
        before = await readWorkspaceFile(path, MAX_CONTENT_BYTES);
      } catch {
        before = '';
      }
      await writeWorkspaceFile(path, content);
      await recordSessionFile(context.sessionId, path, before ? 'write' : 'create');
      const diff = createUnifiedDiff(path, before, content);
      return {
        output: `Wrote ${path} (+${diff.additions} -${diff.deletions}).`,
        diff,
      };
    },
  },
  {
    name: 'edit_file',
    description: 'Replace an exact text snippet in a workspace file. Requires user approval.',
    permission: 'write',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative file path.' },
        old_text: { type: 'string', description: 'Exact text to replace.' },
        new_text: { type: 'string', description: 'Replacement text.' },
        replace_all: { type: 'boolean', description: 'Replace every occurrence.' },
      },
      required: ['path', 'old_text', 'new_text'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const path = argString(args, 'path');
      const oldText = argString(args, 'old_text');
      const newText = argString(args, 'new_text');
      const replaceAll = argBool(args, 'replace_all');
      if (!oldText) throw new WorkspaceError('old_text must not be empty.');
      if (!isTextPath(path)) throw new WorkspaceError('Only text files can be edited.');
      const before = await readWorkspaceFile(path, MAX_CONTENT_BYTES);
      const occurrences = before.split(oldText).length - 1;
      if (occurrences === 0) {
        throw new WorkspaceError('old_text was not found in the file. Read the file again and retry.');
      }
      const after = replaceAll
        ? before.split(oldText).join(newText)
        : before.replace(oldText, newText);
      await writeWorkspaceFile(path, after);
      await recordSessionFile(context.sessionId, path, 'edit');
      const diff = createUnifiedDiff(path, before, after);
      return {
        output: `Edited ${path} (${replaceAll ? occurrences : 1} replacement${occurrences === 1 ? '' : 's'}, +${diff.additions} -${diff.deletions}).`,
        diff,
      };
    },
  },
  {
    name: 'propose_diff',
    description:
      'Propose a full-file replacement as a reviewable diff without writing it. The user can approve it in Diff Review.',
    permission: 'none',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative file path.' },
        content: { type: 'string', description: 'Proposed full file content.' },
        summary: { type: 'string', description: 'Short explanation of the change.' },
      },
      required: ['path', 'content'],
      additionalProperties: false,
    },
    async execute(args) {
      const path = argString(args, 'path');
      const content = argString(args, 'content');
      let before = '';
      try {
        before = await readWorkspaceFile(path, MAX_CONTENT_BYTES);
      } catch {
        before = '';
      }
      const diff = createUnifiedDiff(path, before, content);
      return {
        output: `Proposed ${path} (+${diff.additions} -${diff.deletions}). Awaiting review in Diff Inspector.`,
        proposed: {
          path,
          content,
          diff,
          before,
          summary: argString(args, 'summary') || undefined,
        },
      };
    },
  },
  {
    name: 'fetch_url',
    description: 'Fetch a user-authorized public URL as text. Requires network permission.',
    permission: 'network',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public http(s) URL.' },
      },
      required: ['url'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const url = assertHttpUrl(argString(args, 'url'));
      return fetchReadable(url, context.signal);
    },
  },
  {
    name: 'shell_harness',
    description:
      'Run a workspace command through the bundled proot Linux host when the APK provides it (real pipes, redirects and /workspace access), otherwise the in-app sandbox. Returns structured stdout/stderr/exit information. The bundled image provides busybox-style tools, not npm, git or node.',
    permission: 'command',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Command to execute in bundled Linux or sandbox.' },
        cwd: { type: 'string', description: 'Workspace-relative working directory.' },
      },
      required: ['command'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const command = argString(args, 'command');
      const cwd = argString(args, 'cwd');
      
      // Use AI Terminal for full command support
      const { executeForAI } = await import('@/lib/terminal/ai-terminal');
      const result = await executeForAI(command, cwd);
      
      return {
        output: JSON.stringify({
          stdout: result.stdout,
          stderr: result.stderr,
          exitCode: result.exitCode,
          durationMs: result.durationMs,
          backend: result.backend,
        }, null, 2),
      };
    },
  },
  {
    name: 'run_command',
    description:
      'Run a workspace command. Uses the bundled proot Linux host when available, otherwise the in-app sandbox shell. npm, git, node and package installs are not included; use a remote runner for those.',
    permission: 'command',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Command line to execute.' },
        cwd: { type: 'string', description: 'Workspace-relative working directory.' },
        harness: { type: 'boolean', description: 'Return full JSON result for programmatic use.' },
      },
      required: ['command'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const command = argString(args, 'command');
      const cwd = argString(args, 'cwd');
      const harness = argBool(args, 'harness');
      
      // Use AI Terminal for full command support
      const { executeForAI } = await import('@/lib/terminal/ai-terminal');
      const result = await executeForAI(command, cwd);
      
      const parts = [
        `$ ${command}`,
        result.stdout.trimEnd(),
        result.stderr.trimEnd() ? `stderr:\n${result.stderr.trimEnd()}` : '',
        `exit ${result.exitCode} · ${result.durationMs}ms · ${result.backend}`,
      ].filter(Boolean);
      const output = truncateOutput(parts.join('\n'), 16_000);
      
      if (harness) {
        return {
          output: JSON.stringify({
            command,
            stdout: result.stdout,
            stderr: result.stderr,
            exitCode: result.exitCode,
            durationMs: result.durationMs,
            backend: result.backend,
          }, null, 2),
        };
      }
      return { output };
    },
  },
  {
    name: 'todo_write',
    description: 'Replace the current task list for this session.',
    permission: 'none',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'Todo items.',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              status: { type: 'string', enum: ['pending', 'running', 'done', 'cancelled'] },
            },
            required: ['text'],
          },
        },
      },
      required: ['items'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const rawItems = Array.isArray(args.items) ? args.items : [];
      const items: TodoItem[] = rawItems.slice(0, 30).map((raw) => {
        const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
        const statusValue = argString(record, 'status', 'pending');
        const status: TodoItem['status'] =
          statusValue === 'running' || statusValue === 'done' || statusValue === 'cancelled'
            ? statusValue
            : 'pending';
        return {
          id: uid('todo'),
          sessionId: context.sessionId,
          text: argString(record, 'text').slice(0, 240),
          status,
        };
      });
      return {
        output: items.length === 0
          ? 'Todo list cleared.'
          : items.map((item) => `- [${item.status}] ${item.text}`).join('\n'),
        todos: items,
      };
    },
  },
  {
    name: 'export_workspace',
    description:
      'Package the whole workspace as a ZIP and hand it to the Android share sheet so the user can save or send it. Returns the archive size, how many files were included, and any binary files that were skipped.',
    permission: 'write',
    parameters: {
      type: 'object',
      properties: {
        confirm: {
          type: 'boolean',
          description: 'Must be true to build the archive.',
        },
      },
      required: ['confirm'],
      additionalProperties: false,
    },
    async execute(args) {
      if (argBool(args, 'confirm') !== true) {
        return { output: 'Set confirm: true to export the workspace.' };
      }
      try {
        const { downloadWorkspaceZip } = await import('@/lib/export/github');
        const result = await downloadWorkspaceZip();
        const parts = [
          `Workspace archive built (${result.files} file${result.files === 1 ? '' : 's'}, ${Math.round(result.size / 1024)}KB).`,
          `Saved as ${result.uri}`,
          result.skipped.length > 0
            ? `Skipped ${result.skipped.length} binary file(s) because the workspace reader is text-only: ${result.skipped.slice(0, 5).join(', ')}${result.skipped.length > 5 ? ', …' : ''}`
            : 'No files were skipped.',
        ];
        return { output: parts.join('\n') };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Export failed.';
        return { output: `Export failed: ${message}` };
      }
    },
  },
  {
    name: 'push_to_github',
    description:
      'Push the workspace to GitHub as a single commit on the configured branch. Requires a personal access token and a repository set in Settings → GitHub. Secret-looking files are never pushed. Use this when the user asks to publish, back up, or push their code.',
    permission: 'external',
    parameters: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          description: 'Commit message. Defaults to a Rajma Chawal summary.',
        },
      },
      additionalProperties: false,
    },
    async execute(args, context) {
      const message = argString(args, 'message') || 'Update from Rajma Chawal AI assistant';
      try {
        const { pushToGitHub, getGitHubConfig, parseRepoUrl } = await import('@/lib/export/github');
        const config = await getGitHubConfig();
        // Report the missing set-up case as a normal tool result so the model
        // can tell the user which field to fill in instead of failing the turn.
        if (!config.pat) {
          return {
            output:
              'GitHub is not configured: no personal access token is stored. Tell the user to open Settings → GitHub, paste a token with repo write scope, and save. Then retry push_to_github.',
          };
        }
        if (!config.repo) {
          return {
            output:
              'GitHub is not configured: no repository is stored. Tell the user to open Settings → GitHub and enter owner/repo. Then retry push_to_github.',
          };
        }
        if (!parseRepoUrl(config.repo)) {
          return {
            output: `Stored repository "${config.repo}" is not a valid GitHub repository. Ask the user to fix Settings → GitHub (expected owner/repo).`,
          };
        }
        const result = await pushToGitHub(message, {
          onProgress: (progress) => {
            const label =
              progress.stage === 'blobs'
                ? `uploading ${progress.done}/${progress.total}`
                : progress.stage;
            context.onProgress?.(`GitHub ${label}`);
          },
        });
        if (result.success) {
          return {
            output: `${result.message}\nThe commit contains ${result.filesPushed} file(s).`,
          };
        }
        return {
          output: `Push did not complete: ${result.message}\nNothing was changed on the branch.`,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'GitHub push failed.';
        return { output: `Push failed: ${message}` };
      }
    },
  },
  {
    name: 'update_plan',
    description:
      'Create or update the visible implementation plan for this session. Call it at the start of multi-step work, then call it again as steps start and finish so progress stays accurate. Mark exactly one step running at a time.',
    permission: 'none',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short plan title, e.g. "Add OAuth login".' },
        steps: {
          type: 'array',
          description: 'Ordered plan steps. Replaces the previous plan.',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'What this step does.' },
              status: {
                type: 'string',
                enum: ['pending', 'running', 'done', 'failed'],
                description: 'Current step status. Defaults to pending.',
              },
            },
            required: ['title'],
          },
        },
      },
      required: ['steps'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const rawSteps = Array.isArray(args.steps) ? args.steps : [];
      const steps = rawSteps.slice(0, 16).map((raw, index) => {
        const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
        const statusValue = argString(record, 'status', 'pending');
        const status: PlanState['steps'][number]['status'] =
          statusValue === 'running' || statusValue === 'done' || statusValue === 'failed'
            ? statusValue
            : 'pending';
        return {
          id: `plan_${index}_${Date.now().toString(36)}`,
          title: argString(record, 'title').slice(0, 220) || `Step ${index + 1}`,
          status,
        };
      });
      if (steps.length === 0) {
        return { output: 'Plan cleared. Provide at least one step to start a plan.', plan: undefined };
      }
      const plan: PlanState = {
        title: argString(args, 'title', 'Plan').slice(0, 80) || 'Plan',
        steps,
        startedAt: Date.now(),
      };
      const done = steps.filter((step) => step.status === 'done').length;
      const running = steps.find((step) => step.status === 'running');
      return {
        output: [
          `Plan: ${plan.title} (${done}/${steps.length} done)`,
          ...steps.map(
            (step) =>
              `${step.status === 'done' ? '[x]' : step.status === 'running' ? '[>]' : step.status === 'failed' ? '[!]' : '[ ]'} ${step.title}`,
          ),
          running ? `Now running: ${running.title}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        plan,
      };
    },
  },
  {
    name: 'save_checkpoint',
    description: 'Save a checkpoint describing the current workspace and session state.',
    permission: 'none',
    parameters: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Checkpoint label.' },
      },
      required: ['label'],
      additionalProperties: false,
    },
    async execute(args, context) {
      const label = argString(args, 'label', 'Checkpoint');
      const entries = await listWorkspace('', true, 500);
      const snapshot = JSON.stringify({
        label,
        sessionId: context.sessionId,
        createdAt: Date.now(),
        files: entries.map((entry) => ({
          path: entry.path,
          size: entry.size,
          modifiedAt: entry.modifiedAt,
        })),
      });
      return { output: `Checkpoint "${label}" ready (${entries.length} entries). snapshot=${snapshot.length}B` };
    },
  },
];

export const TOOL_BY_NAME: Record<string, ToolSpec> = AGENT_TOOLS.reduce<Record<string, ToolSpec>>(
  (acc, tool) => {
    acc[tool.name] = tool;
    return acc;
  },
  {},
);

export function toolSchemas(): Array<Record<string, unknown>> {
  return AGENT_TOOLS.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

function BufferByteLength(value: string): number {
  let bytes = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}
