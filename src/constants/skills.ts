import type { SkillDefinition } from '@/types';

export const BUILT_IN_SKILLS: SkillDefinition[] = [
  {
    id: 'code-review',
    name: 'Code review',
    description: 'Review changes for correctness, edge cases and regressions.',
    builtIn: true,
    instructions:
      'When reviewing code: identify correctness bugs first, then security issues, then maintainability. Cite concrete file and line references. Propose minimal patches.',
  },
  {
    id: 'test-author',
    name: 'Test author',
    description: 'Write focused unit tests and explain how to run them.',
    builtIn: true,
    instructions:
      'When writing tests: cover happy paths, boundary conditions and failure modes. Prefer deterministic tests. Never claim tests passed unless a command actually ran.',
  },
  {
    id: 'refactor',
    name: 'Refactor',
    description: 'Restructure code without changing behavior.',
    builtIn: true,
    instructions:
      'When refactoring: preserve behavior, keep diffs reviewable, and explain each structural change. Do not mix refactors with feature changes.',
  },
  {
    id: 'docs',
    name: 'Documentation',
    description: 'Produce concise README and inline documentation.',
    builtIn: true,
    instructions:
      'When documenting: lead with usage examples, then configuration, then architecture notes. Keep prose tight and avoid marketing language.',
  },
  {
    id: 'security',
    name: 'Security audit',
    description: 'Check secrets handling, input validation and sandbox boundaries.',
    builtIn: true,
    instructions:
      'When auditing security: check credential storage, path traversal, command injection, SSRF, and data exfiltration paths. Report severity and remediation.',
  },
];

export function enabledSkillInstructions(enabledIds: string[]): string {
  const enabled = BUILT_IN_SKILLS.filter((skill) => enabledIds.includes(skill.id));
  if (enabled.length === 0) return '';
  return enabled.map((skill) => `### Skill: ${skill.name}\n${skill.instructions}`).join('\n\n');
}
