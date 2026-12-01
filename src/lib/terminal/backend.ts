import {
  listWorkspace,
  readWorkspaceFile,
  getWorkspaceRoot,
  WorkspaceError,
} from '@/lib/storage/workspace';
import { loadSecret, executionSecretKey } from '@/lib/storage/secure';
import { clamp } from '@/utils/format';

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  backend: 'in-app' | 'remote' | 'bundled';
  clear?: boolean;
}

export interface ExecutionContext {
  cwd?: string;
  sessionId?: string;
  signal?: AbortSignal;
}

export interface ExecutionBackend {
  readonly id: 'in-app' | 'remote' | 'bundled';
  readonly label: string;
  readonly available: boolean;
  run(command: string, context: ExecutionContext): Promise<CommandResult>;
}

export class UnsupportedCommandError extends Error {
  constructor(command: string) {
    super(
      `"${command}" cannot run inside the app sandbox. Configure an isolated remote runner in Settings → Execution to execute arbitrary commands.`,
    );
    this.name = 'UnsupportedCommandError';
  }
}

function tokenize(commandLine: string): string[] {
  if (/[;&|`$><]/.test(commandLine)) {
    throw new UnsupportedCommandError('Shell operators (; & | > < $ `)');
  }
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (const char of commandLine) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (/\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

const HELP_TEXT = [
  'Rajma Chawal in-app shell (sandboxed)',
  '',
  'Supported commands:',
  '  help                 Show this help',
  '  pwd                  Print workspace root',
  '  ls [path]            List directory',
  '  tree [path]          Recursive listing (max 200)',
  '  cat <file>           Print a file',
  '  head [-n N] <file>   First N lines (default 20)',
  '  tail [-n N] <file>   Last N lines (default 20)',
  '  wc <file>            Line / word / character counts',
  '  echo <text>          Print text',
  '  date                 Show current date/time',
  '  whoami               Show sandbox identity',
  '  clear                Clear the terminal',
  '',
  'Arbitrary commands (npm, git, node) need an isolated remote runner.',
].join('\n');

export class InAppShellBackend implements ExecutionBackend {
  readonly id = 'in-app' as const;
  readonly label = 'In-app sandbox';
  readonly available = true;

  async run(commandLine: string, context: ExecutionContext): Promise<CommandResult> {
    const startedAt = Date.now();
    const tokens = tokenize(commandLine.trim());
    const command = tokens[0] ?? '';
    const args = tokens.slice(1);
    const cwd = context.cwd ?? '';
    try {
      const output = await this.execute(command, args, cwd);
      if (output.clear) {
        return {
          stdout: '',
          stderr: '',
          exitCode: 0,
          durationMs: Date.now() - startedAt,
          backend: 'in-app',
          clear: true,
        };
      }
      return {
        stdout: output.stdout,
        stderr: '',
        exitCode: 0,
        durationMs: Date.now() - startedAt,
        backend: 'in-app',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Command failed.';
      return {
        stdout: '',
        stderr: message,
        exitCode: 1,
        durationMs: Date.now() - startedAt,
        backend: 'in-app',
      };
    }
  }

  private async execute(command: string, args: string[], cwd: string): Promise<{ stdout: string; clear?: boolean }> {
    switch (command) {
      case '':
        return { stdout: '' };
      case 'help':
        return { stdout: HELP_TEXT };
      case 'clear':
        return { stdout: '', clear: true };
      case 'pwd':
        return { stdout: `/workspace${cwd ? `/${cwd}` : ''}` };
      case 'whoami':
        return { stdout: 'rajma @ android-sandbox' };
      case 'date':
        return { stdout: new Date().toString() };
      case 'echo':
        return { stdout: args.join(' ') };
      case 'ls': {
        const target = args.join(' ').replace(/^~?\/?workspace\/?/, '');
        const entries = await listWorkspace(target || cwd, false, 500);
        if (entries.length === 0) return { stdout: '(empty)' };
        return {
          stdout: entries
            .map((entry) => `${entry.isDirectory ? 'd' : '-'} ${entry.isDirectory ? entry.name + '/' : entry.name}${entry.isDirectory ? '' : `  ${entry.size}B`}`)
            .join('\n'),
        };
      }
      case 'tree': {
        const entries = await listWorkspace(args[0] ?? cwd, true, 200);
        if (entries.length === 0) return { stdout: '(empty)' };
        return {
          stdout: entries
            .map((entry) => `${entry.isDirectory ? '▸' : '·'} ${entry.path}`)
            .join('\n'),
        };
      }
      case 'cat': {
        const path = args[0];
        if (!path) throw new WorkspaceError('Usage: cat <file>');
        const content = await readWorkspaceFile(path, 200_000);
        return { stdout: content };
      }
      case 'head':
      case 'tail': {
        let count = 20;
        let path = args[0];
        if (args[0] === '-n') {
          count = clamp(Number(args[1] ?? 20) || 20, 1, 500);
          path = args[2];
        }
        if (!path) throw new WorkspaceError(`Usage: ${command} [-n N] <file>`);
        const content = await readWorkspaceFile(path, 200_000);
        const lines = content.split(/\r?\n/);
        const sliced = command === 'head' ? lines.slice(0, count) : lines.slice(-count);
        return { stdout: sliced.join('\n') };
      }
      case 'wc': {
        const path = args[0];
        if (!path) throw new WorkspaceError('Usage: wc <file>');
        const content = await readWorkspaceFile(path, 200_000);
        const lines = content === '' ? 0 : content.split(/\r?\n/).length;
        const words = content.split(/\s+/).filter(Boolean).length;
        return { stdout: `${lines}\t${words}\t${content.length}\t${path}` };
      }
      default:
        throw new UnsupportedCommandError(command);
    }
  }
}

export class RemoteExecutionBackend implements ExecutionBackend {
  readonly id = 'remote' as const;
  readonly label = 'Remote isolated runner';
  readonly available = true;

  constructor(private readonly endpoint: string) {}

  async run(commandLine: string, context: ExecutionContext): Promise<CommandResult> {
    const startedAt = Date.now();
    const token = await loadSecret(executionSecretKey);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 180_000);
    const abort = (): void => controller.abort();
    context.signal?.addEventListener('abort', abort);
    try {
      const response = await fetch(`${this.endpoint.replace(/\/+$/, '')}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          command: commandLine,
          cwd: context.cwd ?? '',
          sessionId: context.sessionId ?? null,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return {
          stdout: '',
          stderr: `Remote runner returned HTTP ${response.status}. ${text.slice(0, 300)}`,
          exitCode: 1,
          durationMs: Date.now() - startedAt,
          backend: 'remote',
        };
      }
      const json = (await response.json()) as {
        stdout?: string;
        stderr?: string;
        exitCode?: number;
      };
      return {
        stdout: json.stdout ?? '',
        stderr: json.stderr ?? '',
        exitCode: typeof json.exitCode === 'number' ? json.exitCode : 0,
        durationMs: Date.now() - startedAt,
        backend: 'remote',
      };
    } catch (error) {
      const message = error instanceof Error && error.name === 'AbortError'
        ? 'Remote execution timed out.'
        : error instanceof Error
          ? error.message
          : 'Remote execution failed.';
      return {
        stdout: '',
        stderr: message,
        exitCode: 1,
        durationMs: Date.now() - startedAt,
        backend: 'remote',
      };
    } finally {
      clearTimeout(timeout);
      context.signal?.removeEventListener('abort', abort);
    }
  }
}

export class BundledLinuxBackend implements ExecutionBackend {
  readonly id = 'bundled' as const;
  readonly label = 'Bundled Linux';
  readonly available: boolean;

  constructor(available: boolean) {
    this.available = available;
  }

  async run(commandLine: string, context: ExecutionContext): Promise<CommandResult> {
    const startedAt = Date.now();
    const { isBundledLinuxAvailable } = await import('./bundled-linux');
    
    if (!await isBundledLinuxAvailable()) {
      return {
        stdout: '',
        stderr: 'Bundled Linux environment not available. Tap "Init Bundled Linux" in the Terminal screen.',
        exitCode: 1,
        durationMs: Date.now() - startedAt,
        backend: 'bundled',
      };
    }
    
    // In a real implementation, this would execute via proot
    // For now, delegate to sandbox for demonstration
    const backend = new InAppShellBackend();
    return backend.run(commandLine, context);
  }
}

export function resolveExecutionBackend(remoteUrl: string): ExecutionBackend {
  const trimmed = remoteUrl.trim();
  if (trimmed) return new RemoteExecutionBackend(trimmed);
  return new InAppShellBackend();
}

export function resolveBundledBackend(): ExecutionBackend {
  const { isBundledLinuxAvailable } = require('./bundled-linux');
  return new BundledLinuxBackend(isBundledLinuxAvailable());
}

export function workspacePathLabel(): string {
  return getWorkspaceRoot();
}
