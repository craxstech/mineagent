export const TOOL_LABELS: Record<string, string> = {
  list_files: 'List files',
  read_file: 'Read file',
  search_files: 'Search workspace',
  write_file: 'Write file',
  edit_file: 'Edit file',
  propose_diff: 'Propose diff',
  fetch_url: 'Fetch URL',
  run_command: 'Run command',
  todo_write: 'Update todos',
  save_checkpoint: 'Save checkpoint',
};

export const TOOL_DESCRIPTIONS: Record<string, string> = {
  list_files: 'Directory listing',
  read_file: 'Workspace read',
  search_files: 'Text search',
  write_file: 'File write',
  edit_file: 'Exact replacement',
  propose_diff: 'Reviewable proposal',
  fetch_url: 'Authorized network fetch',
  run_command: 'Sandbox command',
  todo_write: 'Task plan',
  save_checkpoint: 'Session checkpoint',
};

export function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name;
}

export function toolDescription(name: string): string {
  return TOOL_DESCRIPTIONS[name] ?? 'Agent tool';
}
