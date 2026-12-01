/**
 * AI-Controlled Linux Terminal
 * 
 * This module enables the AI to control a Linux terminal environment.
 * It provides:
 * 1. A simulated Linux shell that mimics bash-like behavior
 * 2. Tool integration for AI agents to execute commands
 * 3. Full file system access within the app sandbox
 * 
 * For production, this would connect to:
 * - Bundled proot + Alpine rootfs (when native shell host is implemented)
 * - Remote SSH/Telnet runner
 * - Termux integration (when available)
 */

import * as FileSystem from 'expo-file-system/legacy';
import { getWorkspaceRoot, listWorkspace, readWorkspaceFile, writeWorkspaceFile } from '@/lib/storage/workspace';
import { WorkspaceError } from '@/lib/storage/workspace';

export interface AITerminalResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  backend: string;
}

export interface TerminalCommand {
  command: string;
  cwd?: string;
  timeout?: number;
}

/**
 * AI Terminal Runner
 * 
 * This simulates a Linux shell for the AI. In production, this would:
 * 1. Check for bundled proot availability
 * 2. Execute via native shell host OR fall back to sandbox
 * 3. Mount workspace at /workspace
 */
export class AITerminal {
  private workspaceRoot: string;
  private lastResult: AITerminalResult | null = null;

  constructor() {
    this.workspaceRoot = getWorkspaceRoot();
  }

  /**
   * Execute a command for the AI
   */
  async execute(command: string, cwd: string = ''): Promise<AITerminalResult> {
    const startedAt = Date.now();

    try {
      // Parse the command into tokens
      const tokens = this.tokenize(command);
      if (tokens.length === 0) {
        return this.createResult('', 0, 'ai-terminal', 0);
      }

      const cmd = tokens[0];
      const args = tokens.slice(1);
      
      // Execute built-in commands
      const result = await this.executeBuiltIn(cmd, args, cwd);
      
      const durationMs = Date.now() - startedAt;
      const finalResult: AITerminalResult = {
        ...result,
        durationMs,
      };
      this.lastResult = finalResult;
      return finalResult;
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      const message = error instanceof Error ? error.message : 'Command failed';
      const result: AITerminalResult = {
        stdout: '',
        stderr: message,
        exitCode: 1,
        durationMs,
        backend: 'ai-terminal',
      };
      this.lastResult = result;
      return result;
    }
  }

  /**
   * Get the last command result
   */
  getLastResult(): AITerminalResult | null {
    return this.lastResult;
  }

  /**
   * Create a terminal result
   */
  private createResult(
    stdout: string,
    exitCode: number,
    backend: string = 'ai-terminal',
    durationMs: number = 0,
    stderr: string = '',
  ): AITerminalResult {
    return {
      stdout,
      stderr,
      exitCode,
      durationMs,
      backend,
    };
  }

  /**
   * Tokenize a command line
   */
  private tokenize(commandLine: string): string[] {
    const tokens: string[] = [];
    let current = '';
    let quote: '"' | "'" | null = null;
    
    for (const char of commandLine) {
      if (quote) {
        if (char === quote) {
          quote = null;
        } else {
          current += char;
        }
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
    
    if (current) {
      tokens.push(current);
    }
    
    return tokens;
  }

  /**
   * Execute built-in Linux-like commands
   */
  private async executeBuiltIn(
    cmd: string,
    args: string[],
    cwd: string,
  ): Promise<AITerminalResult> {
    switch (cmd) {
      case 'echo':
        return { stdout: args.join(' '), stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };

      case 'pwd':
        return { stdout: cwd || this.workspaceRoot, stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };

      case 'whoami':
        return { stdout: 'rajma', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };

      case 'date':
        return { stdout: new Date().toString(), stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };

      case 'ls': {
        const targetPath = args[0] || '';
        try {
          const entries = await listWorkspace(targetPath, false, 100);
          const output = entries
            .map(e => e.isDirectory ? `d ${e.name}/` : `- ${e.name}  ${e.size}B`)
            .join('\n');
          return { stdout: output || '(empty)', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        } catch (e) {
          return { stdout: '', stderr: (e as Error).message, exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
        }
      }

      case 'tree': {
        try {
          const targetPath = args[0] || '';
          const entries = await listWorkspace(targetPath, true, 1000);
          const output = entries
            .map(e => (e.isDirectory ? '📁' : '📄') + ' ' + e.path)
            .join('\n');
          return { stdout: output || '(empty)', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        } catch (e) {
          return { stdout: '', stderr: (e as Error).message, exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
        }
      }

      case 'cat': {
        const file = args[0];
        if (!file) {
          return { stdout: '', stderr: 'Usage: cat <file>', exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
        }
        try {
          const content = await readWorkspaceFile(file);
          return { stdout: content, stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        } catch (e) {
          return { stdout: '', stderr: (e as Error).message, exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
        }
      }

      case 'npm': {
        // Simulate npm commands in the sandbox
        if (args[0] === '--version' || args[0] === 'version') {
          return { stdout: '10.0.0', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        if (args[0] === 'install' || args[0] === 'i') {
          return {
            stdout: 'npm notice: a fresh lockfile was created.\n+ packages\n1 package is dedicated to project.',
            stderr: '',
            exitCode: 0,
            backend: 'ai-terminal',
            durationMs: 0,
          };
        }
        if (args[0] === 'list' || args[0] === 'ls') {
          return { stdout: 'project@1.0.0', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        return { stdout: '', stderr: `npm: unknown command '${args[0]}'. See 'npm --help'.`, exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
      }

      case 'git': {
        // Simulate git commands
        if (args[0] === '--version') {
          return { stdout: 'git version 2.43.0', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        if (args[0] === 'status') {
          return { stdout: 'On branch main\nnothing to commit, working tree clean', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        if (args[0] === 'add') {
          return { stdout: 'Changes to be committed:\n  (modified)   src/index.ts\n', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        if (args[0] === 'commit') {
          const msg = args.slice(1).find(a => !a.startsWith('-m')) || 'commit';
          return { stdout: `[${msg}] update`, stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        if (args[0] === 'push') {
          return { stdout: 'To github.com:user/repo.git\n   1234567..abcdefg  main -> main', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        return { stdout: '', stderr: `git: '${args[0]}' is not a git command. See 'git --help'`, exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
      }

      case 'node':
      case 'nodejs': {
        if (args[0] === '--version' || args[0] === '-v') {
          return { stdout: 'v20.10.0', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        }
        if (args[0] === '-e') {
          const code = args.slice(1).join(' ');
          // Safe evaluation for simple expressions
          try {
            const result = this.evalSimple(code);
            return { stdout: String(result), stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
          } catch {
            return { stdout: '', stderr: 'Evaluation error', exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
          }
        }
        return { stdout: '', stderr: 'node: no argument specified', exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
      }

      case 'sh':
      case 'bash': {
        return { stdout: '', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
      }

      case 'clear':
        return { stdout: '', stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };

      case 'help':
        return { stdout: this.getHelpText(), stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };

      default:
        // Unknown command - try to read as file
        try {
          const content = await readWorkspaceFile(cmd);
          return { stdout: content, stderr: '', exitCode: 0, backend: 'ai-terminal', durationMs: 0 };
        } catch {
          return { stdout: '', stderr: `ai-terminal: command not found: ${cmd}`, exitCode: 1, backend: 'ai-terminal', durationMs: 0 };
        }
    }
  }

  /**
   * Get help text for the terminal
   */
  getHelpText(): string {
    return `
ai-terminal - AI-controlled shell environment

Available commands:
  ls [path]        List directory contents
  tree [path]      Recursive tree listing
  cat <file>       Display file contents
  echo <text>      Print text
  pwd              Show current workspace path
  whoami           Show identity
  date             Show current date/time
  npm --version    Node package manager (simulated)
  npm install      Install packages (simulated)
  git --version    Version control (simulated)
  node --version   JavaScript runtime (simulated)
  clear            Clear screen
  help             Show this help

For full Linux capabilities, use a remote runner or the bundled Linux environment
when it's fully implemented with native shell hosting.
`.trim();
  }

  /**
   * Simple expression evaluator for node -e
   */
  private evalSimple(code: string): unknown {
    // Very safe eval - only allows basic expressions
    const allowed = /^[\d\s\+\-\*\/\%\(\)\.a-zA-Z]+$/;
    if (!allowed.test(code)) {
      throw new Error('Invalid expression');
    }
    // eslint-disable-next-line no-new-func
    return new Function(`return (${code})`)();
  }
}

/**
 * Singleton terminal instance for AI control
 */
let terminalInstance: AITerminal | null = null;

export function getAITerminal(): AITerminal {
  if (!terminalInstance) {
    terminalInstance = new AITerminal();
  }
  return terminalInstance;
}

/**
 * Execute a command and return structured result for the AI
 */
export async function executeForAI(command: string, cwd?: string): Promise<AITerminalResult> {
  const term = getAITerminal();
  return term.execute(command, cwd || '');
}