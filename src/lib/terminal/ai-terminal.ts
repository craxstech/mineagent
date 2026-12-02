/**
 * AI terminal bridge.
 *
 * The agent's `run_command`/`shell_harness` tools use the bundled proot Linux
 * host when the APK provides it (real `/bin/sh`, pipes, redirects and workspace
 * writes) and fall back to the in-app sandbox otherwise. Keeping one bridge
 * avoids the old simulated npm/git/node output, which could make the agent
 * believe a command succeeded when nothing ran on the device.
 */

import { BundledLinuxBackend, InAppShellBackend } from './backend';
import { getBundledLinuxState } from './bundled-linux';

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
 * Execute a command for the agent. Writes are already approval-gated by the
 * `command` permission before this function is reached.
 */
export async function executeForAI(command: string, cwd?: string): Promise<AITerminalResult> {
  const state = await getBundledLinuxState();
  const backend = state.available ? new BundledLinuxBackend() : new InAppShellBackend();
  const result = await backend.run(command, { cwd: cwd ?? '' });
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
    durationMs: result.durationMs,
    backend: result.backend,
  };
}