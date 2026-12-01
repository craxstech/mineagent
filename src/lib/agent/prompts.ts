import type { AgentMode, NexusSettings, PlanStep } from '@/types';
import { enabledSkillInstructions } from '@/constants/skills';

export interface SystemPromptInput {
  mode: AgentMode;
  settings: NexusSettings;
  workspaceInstructions: string;
  fileList: string[];
  modelId: string;
}

const CORE_IDENTITY = `You are Rajma Chawal, an AI coding assistant running inside an Android application. You are precise, direct, and security-conscious.

Rules:
- Use the provided tools to inspect and modify the workspace. Never invent file contents, command output, or test results.
- Every file path is workspace-relative. Absolute paths, "..", and app-private Android paths are rejected.
- Never print or log API keys, tokens, or secret files. Secret-looking files are blocked by the sandbox.
- Writes and commands may require explicit user approval. If a tool is denied, continue safely and explain what was not done.
- The in-app shell only supports a small safe command set. Arbitrary commands require a configured remote runner; if unavailable, say so instead of pretending.
- Prefer minimal, reviewable edits. When proposing a multi-file change, use propose_diff so the user can review it in Diff Inspector.
- Keep responses compact. Use Markdown with fenced code blocks and file paths.`;

const MODE_INSTRUCTIONS: Record<AgentMode, string> = {
  ask: `Mode: ASK. Answer questions about the workspace and code. You may use read-only tools (list_files, read_file, search_files) but do not modify files or run commands.`,
  agent: `Mode: AGENT. You can inspect the workspace and make changes with tools. Plan with todo_write for multi-step work, then execute. Summarize what changed and what remains.`,
  plan: `Mode: PLAN. Produce a numbered implementation plan only. Do not call tools and do not modify files. The app will convert your numbered lines into a reviewable plan. End with concrete file paths and verification steps.`,
};

export function buildSystemPrompt(input: SystemPromptInput): string {
  const { mode, settings, workspaceInstructions, fileList, modelId } = input;
  const sections: string[] = [
    CORE_IDENTITY,
    MODE_INSTRUCTIONS[mode],
    `Active model: ${modelId}. Provider: ${settings.providerId}.`,
    `Approval gate: ${settings.parameters.approvalGate ? 'ON (writes and network calls need confirmation)' : 'OFF for permitted writes'}.`,
    `Reasoning budget: ${settings.parameters.reasoningBudget}. Auto-compact: ${settings.parameters.autoCompact ? 'on' : 'off'}.`,
  ];

  const skills = enabledSkillInstructions(settings.enabledSkills);
  if (skills) sections.push(`## Active skills\n${skills}`);

  sections.push(
    `## Permissions
- Read files: ${settings.permissions.readFiles ? 'allowed' : 'blocked'}
- Write files: ${settings.permissions.fileWrites ? 'allowed' : 'blocked'}
- Commands: ${settings.permissions.commands ? 'allowed (approval required)' : 'blocked'}
- Network tools: ${settings.permissions.network ? 'allowed' : 'blocked'}`,
  );

  if (workspaceInstructions.trim()) {
    sections.push(`## Project instructions (RAJMA.md)\n${workspaceInstructions.slice(0, 8_000)}`);
  }

  if (fileList.length > 0) {
    sections.push(`## Workspace files (first ${fileList.length})\n${fileList.join('\n')}`);
  } else {
    sections.push('## Workspace\nNo files have been imported yet.');
  }

  return sections.join('\n\n');
}

export function buildPlanModeSystemPrompt(input: Omit<SystemPromptInput, 'mode'>): string {
  return buildSystemPrompt({ ...input, mode: 'plan' });
}

export function parsePlanFromText(text: string): PlanStep[] {
  const steps: PlanStep[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    const match = /^(?:\d+[.)]|[-*])\s+(.{3,220})$/.exec(line);
    if (!match) continue;
    const title = (match[1] ?? '').replace(/\*\*/g, '').trim();
    if (!title || /^```/.test(title)) continue;
    steps.push({
      id: `plan_${steps.length}_${Date.now().toString(36)}`,
      title,
      status: 'pending',
    });
    if (steps.length >= 12) break;
  }
  return steps;
}
