import * as FileSystem from 'expo-file-system/legacy';
import {
  getWorkspaceRoot,
  listWorkspace,
  normalizeRelativePath,
  readWorkspaceFile,
  resolveWorkspacePath,
  WorkspaceError,
  writeWorkspaceFile,
} from '@/lib/storage/workspace';
import { isTextPath } from '@/lib/storage/paths';
import { cleanWorkspaceArtifacts } from '@/lib/storage/maintenance';
import { loadSecret, executionSecretKey } from '@/lib/storage/secure';
import { clamp, formatBytes } from '@/utils/format';
import { parseShell, ShellParseError, type ParsedCommand } from './shell-parser';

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
      `"${command}" is not available in the in-app sandbox. npm, git, node and arbitrary binaries need the Bundled Linux backend (which ships a minimal Alpine rootfs, not npm/git/node) or an isolated remote runner in Settings → Execution.`,
    );
    this.name = 'UnsupportedCommandError';
  }
}

const HELP_TEXT = [
  'Rajma Chawal in-app shell (sandboxed)',
  '',
  'Files and text:',
  '  ls [-l] [path]          List a directory',
  '  tree [path]             Recursive listing (max 2000)',
  '  cat [file ...]          Print files (or stdin)',
  '  head [-n N] [file]      First N lines (default 20)',
  '  tail [-n N] [file]      Last N lines (default 20)',
  '  wc [-l] [-w] [-c] [file]  Line / word / byte counts',
  '  stat <path>             Type, size and modification time',
  '  grep [-i] [-n] [-v] [-c] <pattern> [path ...]',
  '                          Search files; directories recurse',
  '  find [path] [-name glob] [-type f|d]',
  '  du [-s] [-h] [-a] [path]  Disk usage',
  '  sort [-r] [-n] [-u] [file]  Sort lines',
  '  uniq [-c] [file]        Collapse repeated lines',
  '',
  'Writes (approval-gated when used by the agent):',
  '  mkdir [-p] <dir ...>    Create directories',
  '  touch <file ...>        Create empty files',
  '  cp [-r] <src> <dest>    Copy files or directories',
  '  mv <src> <dest>         Move or rename',
  '  rm [-r] [-f] <path ...> Remove files or directories',
  '  clean                   Delete node_modules, .git, build, dist, …',
  '  echo <text>             Print text',
  '',
  'Shell features:',
  '  cmd1 | cmd2             Pipe stdout',
  '  cmd > file, cmd >> file Redirect stdout (overwrite / append)',
  '  cmd1 && cmd2, cmd1 || cmd2, cmd1 ; cmd2',
  '',
  'Other: pwd, date, whoami, uname, true, false, help, clear',
  '',
  'Not available here: npm, git, node, python, package installs, background',
  'jobs, input redirection, variable expansion and command substitution.',
  'The bundled Alpine rootfs adds busybox-style tools but does not ship npm,',
  'git or node; those need the remote runner.',
].join('\n');

interface ShellOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  clear?: boolean;
}

function displayPath(relative: string): string {
  return relative ? `/workspace/${relative}` : '/workspace';
}

function joinLines(lines: string[]): string {
  return lines.join('\n');
}

function globToRegExp(pattern: string): RegExp {
  let source = '^';
  for (const char of pattern) {
    if (char === '*') source += '.*';
    else if (char === '?') source += '.';
    else source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`${source}$`);
}

export class InAppShellBackend implements ExecutionBackend {
  readonly id = 'in-app' as const;
  readonly label = 'In-app sandbox';
  readonly available = true;

  async run(commandLine: string, context: ExecutionContext): Promise<CommandResult> {
    const startedAt = Date.now();
    const trimmed = commandLine.trim();
    if (!trimmed) {
      return {
        stdout: '',
        stderr: '',
        exitCode: 0,
        durationMs: Date.now() - startedAt,
        backend: 'in-app',
      };
    }

    let chains;
    try {
      chains = parseShell(trimmed);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not parse the command.';
      return {
        stdout: '',
        stderr: message,
        exitCode: 2,
        durationMs: Date.now() - startedAt,
        backend: 'in-app',
      };
    }

    const cwd = this.normalizeCwd(context.cwd ?? '');
    let stdout = '';
    let stderr = '';
    let exitCode = 0;
    let clear = false;
    let runNext = true;

    for (const chain of chains) {
      if (runNext) {
        const result = await this.runPipeline(chain.pipeline, cwd);
        stdout += result.stdout;
        if (result.stderr) stderr += `${stderr ? '\n' : ''}${result.stderr}`;
        exitCode = result.exitCode;
        clear = clear || result.clear === true;
      }
      const operator = chain.operatorAfter;
      if (operator === '&&') runNext = exitCode === 0;
      else if (operator === '||') runNext = exitCode !== 0;
      else runNext = true;
    }

    return {
      stdout,
      stderr,
      exitCode,
      durationMs: Date.now() - startedAt,
      backend: 'in-app',
      clear: clear || undefined,
    };
  }

  private normalizeCwd(value: string): string {
    try {
      let cleaned = value.trim().replace(/^~\/?/, '');
      if (cleaned === '/workspace' || cleaned === '/') return '';
      if (cleaned.startsWith('/workspace/')) cleaned = cleaned.slice('/workspace/'.length);
      else if (cleaned.startsWith('/')) cleaned = cleaned.slice(1);
      return normalizeRelativePath(cleaned);
    } catch {
      return '';
    }
  }

  private toRelative(input: string | undefined, cwd: string): string {
    const raw = (input ?? '').trim();
    if (!raw || raw === '.') return cwd;
    const absolute = raw.startsWith('/') || raw.startsWith('~/');
    let cleaned = raw.replace(/^~\/?/, '');
    if (cleaned === '/workspace') cleaned = '';
    else if (cleaned.startsWith('/workspace/')) cleaned = cleaned.slice('/workspace/'.length);
    else if (cleaned.startsWith('/')) cleaned = cleaned.slice(1);
    if (!cleaned) return absolute ? '' : cwd;
    return normalizeRelativePath(absolute ? cleaned : cwd ? `${cwd}/${cleaned}` : cleaned);
  }

  private async runPipeline(pipeline: ParsedCommand[], cwd: string): Promise<ShellOutput> {
    let stdin = '';
    let stderr = '';
    let exitCode = 0;
    let clear = false;

    for (const command of pipeline) {
      const result = await this.runCommand(command, stdin, cwd);
      if (result.stderr) stderr += `${stderr ? '\n' : ''}${result.stderr}`;
      exitCode = result.exitCode;
      clear = clear || result.clear === true;
      stdin = result.stdout;
      if (command.redirect) {
        try {
          await this.redirectOutput(command, stdin, cwd);
          stdin = '';
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Redirect failed.';
          stderr += `${stderr ? '\n' : ''}${message}`;
          exitCode = 1;
          stdin = '';
        }
      }
    }

    return { stdout: stdin, stderr, exitCode, clear };
  }

  private async redirectOutput(command: ParsedCommand, output: string, cwd: string): Promise<void> {
    const redirect = command.redirect;
    if (!redirect) return;
    const relative = this.toRelative(redirect.path, cwd);
    if (!relative) throw new WorkspaceError('Refusing to redirect output to the workspace root.');
    if (redirect.append) {
      let existing = '';
      try {
        existing = await readWorkspaceFile(relative, 2_000_000);
      } catch {
        existing = '';
      }
      await writeWorkspaceFile(relative, `${existing}${output}`);
    } else {
      await writeWorkspaceFile(relative, output);
    }
  }

  private async runCommand(command: ParsedCommand, stdin: string, cwd: string): Promise<ShellOutput> {
    try {
      return await this.execute(command.argv, stdin, cwd);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Command failed.';
      return { stdout: '', stderr: message, exitCode: 1 };
    }
  }

  private async execute(argv: string[], stdin: string, cwd: string): Promise<ShellOutput> {
    const command = argv[0] ?? '';
    const args = argv.slice(1);
    const ok = (stdout: string): ShellOutput => ({ stdout, stderr: '', exitCode: 0 });
    const fail = (stderr: string, exitCode = 1): ShellOutput => ({
      stdout: '',
      stderr,
      exitCode,
    });

    switch (command) {
      case '':
        return ok('');
      case 'help':
        return ok(HELP_TEXT);
      case 'clear':
        return { stdout: '', stderr: '', exitCode: 0, clear: true };
      case 'pwd':
        return ok(displayPath(cwd));
      case 'whoami':
        return ok('rajma @ android-sandbox');
      case 'date':
        return ok(new Date().toString());
      case 'uname':
        return ok('Android sandbox (Rajma Chawal) aarch64');
      case 'true':
        return ok('');
      case 'false':
        return fail('', 1);
      case 'echo': {
        const noNewline = args[0] === '-n';
        const text = (noNewline ? args.slice(1) : args).join(' ');
        return ok(noNewline ? text : `${text}\n`);
      }
      case 'ls': {
        const flags = args.filter((arg) => arg.startsWith('-'));
        const targetArg = args.find((arg) => !arg.startsWith('-'));
        const target = this.toRelative(targetArg, cwd);
        const entries = await listWorkspace(target, false, 500);
        if (entries.length === 0) return ok('(empty)');
        if (flags.includes('-l')) {
          return ok(
            entries
              .map((entry) => {
                const date = entry.modifiedAt
                  ? new Date(entry.modifiedAt).toISOString().slice(0, 16).replace('T', ' ')
                  : '—';
                return `${entry.isDirectory ? 'd' : '-'} ${String(entry.isDirectory ? 0 : entry.size).padStart(8)} ${date} ${entry.name}${entry.isDirectory ? '/' : ''}`;
              })
              .join('\n'),
          );
        }
        return ok(entries.map((entry) => `${entry.name}${entry.isDirectory ? '/' : ''}`).join('\n'));
      }
      case 'tree': {
        const targetArg = args.find((arg) => !arg.startsWith('-'));
        const target = this.toRelative(targetArg, cwd);
        const entries = await listWorkspace(target, true, 2000);
        if (entries.length === 0) return ok('(empty)');
        const prefixLength = target ? target.length + 1 : 0;
        const lines = entries.map((entry) => {
          const relative = entry.path.slice(prefixLength);
          const depth = relative.split('/').length - 1;
          return `${'  '.repeat(depth)}${entry.name}${entry.isDirectory ? '/' : ''}`;
        });
        return ok(lines.join('\n'));
      }
      case 'cat': {
        if (args.length === 0 || args.includes('-')) return ok(stdin);
        const contents: string[] = [];
        for (const arg of args) {
          contents.push(await readWorkspaceFile(this.toRelative(arg, cwd), 500_000));
        }
        return ok(contents.join(''));
      }
      case 'head':
      case 'tail': {
        const parsed = this.parseCount(args);
        const source = parsed.path
          ? await readWorkspaceFile(this.toRelative(parsed.path, cwd), 500_000)
          : stdin;
        const lines = source.split(/\r?\n/);
        if (source.endsWith('\n')) lines.pop();
        const sliced = command === 'head' ? lines.slice(0, parsed.count) : lines.slice(-parsed.count);
        return ok(sliced.join('\n'));
      }
      case 'wc': {
        const flags = args.filter((arg) => arg.startsWith('-'));
        const targetArg = args.find((arg) => !arg.startsWith('-'));
        const source = targetArg
          ? await readWorkspaceFile(this.toRelative(targetArg, cwd), 500_000)
          : stdin;
        const lines = source === '' ? 0 : source.split(/\r?\n/).length - (source.endsWith('\n') ? 1 : 0);
        const words = source.split(/\s+/).filter(Boolean).length;
        const bytes = source.length;
        const requested = flags.some((flag) => /[lwc]/.test(flag));
        const parts: string[] = [];
        if (!requested || flags.some((flag) => flag.includes('l'))) parts.push(String(lines));
        if (!requested || flags.some((flag) => flag.includes('w'))) parts.push(String(words));
        if (!requested || flags.some((flag) => flag.includes('c'))) parts.push(String(bytes));
        return ok(`${parts.join('\t')}${targetArg ? `\t${targetArg}` : ''}`);
      }
      case 'stat': {
        const target = args[0];
        if (!target) return fail('Usage: stat <path>');
        const relative = this.toRelative(target, cwd);
        const info = await FileSystem.getInfoAsync(resolveWorkspacePath(relative));
        if (!info.exists) return fail(`stat: ${target}: no such file or directory`);
        const modified = info.modificationTime
          ? new Date(info.modificationTime * 1000).toISOString()
          : 'unknown';
        return ok(
          [
            `File: ${displayPath(relative)}`,
            `Type: ${info.isDirectory ? 'directory' : 'file'}`,
            `Size: ${info.isDirectory ? 0 : (info.size ?? 0)} bytes`,
            `Modified: ${modified}`,
          ].join('\n'),
        );
      }
      case 'mkdir': {
        const paths = args.filter((arg) => !arg.startsWith('-'));
        if (paths.length === 0) return fail('Usage: mkdir [-p] <dir ...>');
        for (const path of paths) {
          const relative = this.toRelative(path, cwd);
          if (!relative) return fail('mkdir: refusing to create the workspace root');
          const uri = resolveWorkspacePath(relative);
          const existing = await FileSystem.getInfoAsync(uri);
          if (existing.exists && !existing.isDirectory) {
            return fail(`mkdir: ${path}: file exists`);
          }
          await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
        }
        return ok('');
      }
      case 'touch': {
        if (args.length === 0) return fail('Usage: touch <file ...>');
        for (const path of args) {
          const relative = this.toRelative(path, cwd);
          if (!relative) return fail('touch: refusing to touch the workspace root');
          const uri = resolveWorkspacePath(relative);
          const info = await FileSystem.getInfoAsync(uri);
          if (info.exists) {
            if (info.isDirectory) return fail(`touch: ${path}: is a directory`);
            continue;
          }
          await writeWorkspaceFile(relative, '');
        }
        return ok('');
      }
      case 'rm': {
        const recursive = args.some((arg) => /^-[a-z]*r/i.test(arg));
        const force = args.some((arg) => /^-[a-z]*f/i.test(arg));
        const paths = args.filter((arg) => !arg.startsWith('-'));
        if (paths.length === 0) return fail('Usage: rm [-r] [-f] <path ...>');
        for (const path of paths) {
          const relative = this.toRelative(path, cwd);
          if (!relative) return fail('rm: refusing to remove the workspace root');
          const uri = resolveWorkspacePath(relative);
          const info = await FileSystem.getInfoAsync(uri);
          if (!info.exists) {
            if (force) continue;
            return fail(`rm: ${path}: no such file or directory`);
          }
          if (info.isDirectory && !recursive) {
            return fail(`rm: ${path}: is a directory (use rm -r)`);
          }
          await FileSystem.deleteAsync(uri, { idempotent: true });
        }
        return ok('');
      }
      case 'cp':
      case 'mv': {
        const recursive = args.some((arg) => /^-[a-z]*r/i.test(arg));
        const paths = args.filter((arg) => !arg.startsWith('-'));
        if (paths.length !== 2) return fail(`Usage: ${command} ${command === 'cp' ? '[-r] ' : ''}<src> <dest>`);
        const source = this.toRelative(paths[0], cwd);
        if (!source) return fail(`${command}: refusing to use the workspace root as source`);
        const sourceUri = resolveWorkspacePath(source);
        const sourceInfo = await FileSystem.getInfoAsync(sourceUri);
        if (!sourceInfo.exists) return fail(`${command}: ${paths[0]}: no such file or directory`);
        if (sourceInfo.isDirectory && command === 'cp' && !recursive) {
          return fail(`cp: ${paths[0]}: is a directory (use cp -r)`);
        }
        let destination = this.toRelative(paths[1], cwd);
        if (!destination) return fail(`${command}: refusing to overwrite the workspace root`);
        const destinationUri = resolveWorkspacePath(destination);
        const destinationInfo = await FileSystem.getInfoAsync(destinationUri);
        if (destinationInfo.exists && destinationInfo.isDirectory) {
          const base = source.split('/').pop() ?? source;
          destination = destination ? `${destination}/${base}` : base;
        }
        if (destination === source) {
          return fail(`${command}: source and destination are the same`);
        }
        if (sourceInfo.isDirectory && destination.startsWith(`${source}/`)) {
          return fail(`${command}: cannot ${command} a directory into itself`);
        }
        const parent = destination.includes('/')
          ? destination.slice(0, destination.lastIndexOf('/'))
          : '';
        if (parent) {
          await FileSystem.makeDirectoryAsync(resolveWorkspacePath(parent), { intermediates: true });
        }
        if (command === 'cp') {
          await FileSystem.copyAsync({ from: sourceUri, to: resolveWorkspacePath(destination) });
        } else {
          await FileSystem.moveAsync({ from: sourceUri, to: resolveWorkspacePath(destination) });
        }
        return ok('');
      }
      case 'clean': {
        if (args.includes('--help')) {
          return ok('clean removes node_modules, .git, .expo, build, dist, android, ios and similar generated folders from the workspace. Source files are kept.');
        }
        const result = await cleanWorkspaceArtifacts();
        if (result.removed.length === 0) return ok('Nothing to clean.');
        return ok(
          `Removed ${result.removed.join(', ')} (${formatBytes(result.bytes)} freed).`,
        );
      }
      case 'grep': {
        const flags = args.filter((arg) => arg.startsWith('-'));
        const rest = args.filter((arg) => !arg.startsWith('-'));
        const pattern = rest[0];
        if (!pattern) return fail('Usage: grep [-i] [-n] [-v] [-c] <pattern> [path ...]');
        const ignoreCase = flags.some((flag) => flag.includes('i'));
        const showLine = flags.some((flag) => flag.includes('n'));
        const invert = flags.some((flag) => flag.includes('v'));
        const countOnly = flags.some((flag) => flag.includes('c'));
        const regex = new RegExp(
          pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
          ignoreCase ? 'i' : '',
        );
        const targets = rest.slice(1);
        const files: string[] = [];
        let searchedDirectory = false;
        if (targets.length === 0) {
          files.push('-');
        } else {
          for (const target of targets) {
            const relative = this.toRelative(target, cwd);
            const info = await FileSystem.getInfoAsync(resolveWorkspacePath(relative));
            if (!info.exists) return fail(`grep: ${target}: no such file or directory`);
            if (info.isDirectory) {
              searchedDirectory = true;
              const entries = await listWorkspace(relative, true, 2000);
              for (const entry of entries) {
                if (!entry.isDirectory && isTextPath(entry.path) && entry.size <= 500_000) {
                  files.push(entry.path);
                }
              }
            } else {
              files.push(relative);
            }
          }
        }
        const multiple = files.length > 1 || searchedDirectory;
        const output: string[] = [];
        let matches = 0;
        for (const file of files) {
          let content = '';
          if (file === '-') content = stdin;
          else {
            try {
              content = await readWorkspaceFile(file, 500_000);
            } catch {
              continue;
            }
          }
          const lines = content.split(/\r?\n/);
          let fileMatches = 0;
          for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index] ?? '';
            const hit = regex.test(line);
            if (hit === invert) continue;
            fileMatches += 1;
            matches += 1;
            if (countOnly) continue;
            if (output.length >= 1000) break;
            const prefix = [
              multiple && file !== '-' ? file : '',
              showLine ? String(index + 1) : '',
            ].filter(Boolean).join(':');
            output.push(prefix ? `${prefix}:${line}` : line);
          }
          if (countOnly) {
            output.push(`${multiple && file !== '-' ? `${file}:` : ''}${fileMatches}`);
          }
          if (output.length >= 1000) break;
        }
        if (matches === 0) {
          return countOnly
            ? { stdout: output.join('\n'), stderr: '', exitCode: 1 }
            : fail('', 1);
        }
        return ok(output.join('\n'));
      }
      case 'find': {
        let targetArg = '';
        let namePattern: string | null = null;
        let typeFilter: 'f' | 'd' | null = null;
        for (let index = 0; index < args.length; index += 1) {
          const arg = args[index] ?? '';
          if (arg === '-name') {
            namePattern = args[index + 1] ?? null;
            index += 1;
          } else if (arg === '-type') {
            const value = args[index + 1];
            typeFilter = value === 'd' ? 'd' : value === 'f' ? 'f' : null;
            index += 1;
          } else if (!arg.startsWith('-')) {
            targetArg = arg;
          }
        }
        const target = this.toRelative(targetArg, cwd);
        const entries = await listWorkspace(target, true, 2000);
        const matcher = namePattern ? globToRegExp(namePattern) : null;
        const matches = entries.filter((entry) => {
          if (typeFilter === 'f' && entry.isDirectory) return false;
          if (typeFilter === 'd' && !entry.isDirectory) return false;
          if (!matcher) return true;
          return matcher.test(entry.name);
        });
        return ok(matches.map((entry) => displayPath(entry.path)).join('\n'));
      }
      case 'du': {
        const summary = args.some((arg) => arg.startsWith('-') && arg.includes('s'));
        const human = args.some((arg) => arg.startsWith('-') && arg.includes('h'));
        const all = args.some((arg) => arg.startsWith('-') && arg.includes('a'));
        const targetArg = args.find((arg) => !arg.startsWith('-'));
        const target = this.toRelative(targetArg, cwd);
        const targetUri = resolveWorkspacePath(target);
        const info = await FileSystem.getInfoAsync(targetUri);
        if (!info.exists) return fail(`du: ${targetArg ?? target}: no such file or directory`);
        if (!info.isDirectory) {
          const size = info.size ?? 0;
          return ok(`${human ? formatBytes(size) : size}\t${displayPath(target)}`);
        }
        const entries = await listWorkspace(target, true, 5000);
        const files = entries.filter((entry) => !entry.isDirectory);
        const total = files.reduce((sum, entry) => sum + entry.size, 0);
        if (summary) return ok(`${human ? formatBytes(total) : total}\t${displayPath(target)}`);
        const groups = new Map<string, number>();
        for (const file of files) {
          const relative = target ? file.path.slice(target.length + 1) : file.path;
          const key = all ? relative : (relative.split('/')[0] ?? relative);
          groups.set(key, (groups.get(key) ?? 0) + file.size);
        }
        const lines = Array.from(groups.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([key, size]) => `${human ? formatBytes(size) : size}\t${key}`);
        lines.push(`${human ? formatBytes(total) : total}\ttotal`);
        return ok(lines.join('\n'));
      }
      case 'sort': {
        const flags = args.filter((arg) => arg.startsWith('-'));
        const targetArg = args.find((arg) => !arg.startsWith('-'));
        const source = targetArg
          ? await readWorkspaceFile(this.toRelative(targetArg, cwd), 500_000)
          : stdin;
        const lines = source.split(/\r?\n/);
        if (source.endsWith('\n')) lines.pop();
        const reverse = flags.some((flag) => flag.includes('r'));
        const numeric = flags.some((flag) => flag.includes('n'));
        const unique = flags.some((flag) => flag.includes('u'));
        lines.sort((a, b) => {
          const comparison = numeric ? Number(a) - Number(b) : a.localeCompare(b);
          return reverse ? -comparison : comparison;
        });
        const result = unique ? Array.from(new Set(lines)) : lines;
        return ok(result.join('\n'));
      }
      case 'uniq': {
        const flags = args.filter((arg) => arg.startsWith('-'));
        const targetArg = args.find((arg) => !arg.startsWith('-'));
        const source = targetArg
          ? await readWorkspaceFile(this.toRelative(targetArg, cwd), 500_000)
          : stdin;
        if (source === '') return ok('');
        const lines = source.split(/\r?\n/);
        if (source.endsWith('\n')) lines.pop();
        const counts = flags.some((flag) => flag.includes('c'));
        const output: string[] = [];
        let previous: string | null = null;
        let count = 0;
        const flush = (): void => {
          if (previous === null) return;
          output.push(counts ? `${String(count).padStart(7)} ${previous}` : previous);
        };
        for (const line of lines) {
          if (line === previous) {
            count += 1;
            continue;
          }
          flush();
          previous = line;
          count = 1;
        }
        flush();
        return ok(output.join('\n'));
      }
      case 'sh':
      case 'bash': {
        if (args[0] === '-c' && args[1]) {
          const nested = await this.run(args.slice(1).join(' '), { cwd });
          return {
            stdout: nested.stdout,
            stderr: nested.stderr,
            exitCode: nested.exitCode,
          };
        }
        return fail(`${command}: only "${command} -c '<command>'" is supported in the sandbox.`);
      }
      case 'cd':
        return fail(
          'cd does not persist between sandbox commands. Pass a path to the command instead, or use the cwd parameter when the agent runs a command.',
        );
      case 'npm':
      case 'npx':
      case 'yarn':
      case 'pnpm':
      case 'git':
      case 'node':
      case 'python':
      case 'python3':
      case 'pip':
      case 'bash.exe':
        throw new UnsupportedCommandError(command);
      default:
        throw new UnsupportedCommandError(command);
    }
  }

  private parseCount(args: string[]): { count: number; path: string | null } {
    let count = 20;
    let index = 0;
    if (args[0] === '-n') {
      count = clamp(Number(args[1] ?? 20) || 20, 1, 500);
      index = 2;
    } else if (args[0] && /^-\d+$/.test(args[0])) {
      count = clamp(Number(args[0].slice(1)) || 20, 1, 500);
      index = 1;
    }
    return { count, path: args[index] ?? null };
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

/**
 * Bundled Linux backend.
 *
 * The Alpine rootfs and proot binary ship inside the APK, but they cannot be
 * spawned from the JavaScript runtime on their own — that needs a native shell
 * host (or a remote runner). Until one is wired up this backend reports the
 * limitation honestly and falls back to the in-app sandbox so the terminal
 * stays usable. `available` is resolved per call, not at construction, because
 * availability is an async filesystem check.
 */
export class BundledLinuxBackend implements ExecutionBackend {
  readonly id = 'bundled' as const;
  readonly label = 'Bundled Linux';
  readonly available = true;

  async run(commandLine: string, context: ExecutionContext): Promise<CommandResult> {
    const startedAt = Date.now();
    try {
      const { getBundledLinuxState, executeInBundledLinux } = await import('./bundled-linux');
      const state = await getBundledLinuxState();
      if (!state.available) {
        return {
          stdout: '',
          stderr:
            state.reason ??
            'The bundled Alpine image ships in the APK, but no native shell host is linked in this build. Configure a remote runner for npm, git and node.',
          exitCode: 1,
          durationMs: Date.now() - startedAt,
          backend: 'bundled',
        };
      }

      const result = await executeInBundledLinux(commandLine, context.cwd ?? '', 120_000);
      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        durationMs: result.durationMs,
        backend: 'bundled',
      };
    } catch (error) {
      return {
        stdout: '',
        stderr: error instanceof Error ? error.message : 'Bundled Linux execution failed.',
        exitCode: 1,
        durationMs: Date.now() - startedAt,
        backend: 'bundled',
      };
    }
  }
}

export function resolveExecutionBackend(remoteUrl: string): ExecutionBackend {
  const trimmed = remoteUrl.trim();
  if (trimmed) return new RemoteExecutionBackend(trimmed);
  return new InAppShellBackend();
}

export async function resolveBundledBackend(): Promise<ExecutionBackend> {
  return new BundledLinuxBackend();
}

export function workspacePathLabel(): string {
  return getWorkspaceRoot();
}
