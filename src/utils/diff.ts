export type DiffLineType = 'context' | 'add' | 'del';

export interface DiffLine {
  type: DiffLineType;
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: DiffLine[];
}

export interface FileDiff {
  path: string;
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
}

interface Op {
  type: DiffLineType;
  text: string;
  oldLine?: number;
  newLine?: number;
}

function splitLines(text: string): string[] {
  if (text === '') return [];
  return text.replace(/\r\n/g, '\n').split('\n');
}

function buildOps(before: string[], after: string[]): Op[] {
  const n = before.length;
  const m = after.length;

  // Guard memory: fall back to a coarse replacement for very large files.
  if (n * m > 4_000_000) {
    return [
      ...before.map((text) => ({ type: 'del' as const, text })),
      ...after.map((text) => ({ type: 'add' as const, text })),
    ];
  }

  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    const row = dp[i];
    const next = dp[i + 1];
    if (!row || !next) continue;
    for (let j = m - 1; j >= 0; j -= 1) {
      row[j] = before[i] === after[j] ? (next[j + 1] ?? 0) + 1 : Math.max(next[j] ?? 0, row[j + 1] ?? 0);
    }
  }

  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      ops.push({ type: 'context', text: before[i] ?? '' });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      ops.push({ type: 'del', text: before[i] ?? '' });
      i += 1;
    } else {
      ops.push({ type: 'add', text: after[j] ?? '' });
      j += 1;
    }
  }
  while (i < n) {
    ops.push({ type: 'del', text: before[i] ?? '' });
    i += 1;
  }
  while (j < m) {
    ops.push({ type: 'add', text: after[j] ?? '' });
    j += 1;
  }
  return ops;
}

export function createUnifiedDiff(
  path: string,
  beforeText: string,
  afterText: string,
  contextLines = 3,
): FileDiff {
  const before = splitLines(beforeText);
  const after = splitLines(afterText);
  const rawOps = buildOps(before, after);

  let oldNo = 1;
  let newNo = 1;
  const ops: Op[] = rawOps.map((op) => {
    const result: Op = {
      type: op.type,
      text: op.text,
      oldLine: op.type === 'add' ? undefined : oldNo,
      newLine: op.type === 'del' ? undefined : newNo,
    };
    if (op.type !== 'add') oldNo += 1;
    if (op.type !== 'del') newNo += 1;
    return result;
  });

  const additions = ops.filter((op) => op.type === 'add').length;
  const deletions = ops.filter((op) => op.type === 'del').length;
  const changedIndexes = ops
    .map((op, index) => (op.type === 'context' ? -1 : index))
    .filter((index) => index >= 0);

  if (changedIndexes.length === 0) {
    return { path, additions: 0, deletions: 0, hunks: [] };
  }

  const ranges: Array<{ start: number; end: number }> = [];
  for (const index of changedIndexes) {
    const start = Math.max(0, index - contextLines);
    const end = Math.min(ops.length, index + contextLines + 1);
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end) {
      last.end = Math.max(last.end, end);
    } else {
      ranges.push({ start, end });
    }
  }

  const hunks: DiffHunk[] = ranges.map((range) => {
    const lines = ops.slice(range.start, range.end);
    const oldLines = lines.filter((line) => line.type !== 'add');
    const newLines = lines.filter((line) => line.type !== 'del');
    const oldStart = oldLines[0]?.oldLine ?? Math.max(1, oldNo);
    const newStart = newLines[0]?.newLine ?? Math.max(1, newNo);
    return {
      header: `@@ -${oldStart},${oldLines.length} +${newStart},${newLines.length} @@`,
      oldStart,
      oldCount: oldLines.length,
      newStart,
      newCount: newLines.length,
      lines,
    };
  });

  return { path, additions, deletions, hunks };
}

export function summarizeDiff(diff: FileDiff): string {
  return `${diff.path} +${diff.additions} -${diff.deletions}`;
}

/**
 * Applies only the selected hunks to the current file contents.
 * Hunks are spliced from the bottom up so earlier line offsets stay valid.
 * Callers should verify that the file has not changed since the diff was created.
 */
export function applySelectedHunks(
  currentText: string,
  diff: FileDiff,
  selectedHunkIndexes: number[],
): string {
  const lines = currentText === '' ? [] : currentText.replace(/\r\n/g, '\n').split('\n');
  const selected = new Set(selectedHunkIndexes);
  const hunks = diff.hunks
    .map((hunk, index) => ({ hunk, index }))
    .filter((entry) => selected.has(entry.index))
    .sort((a, b) => b.hunk.oldStart - a.hunk.oldStart);

  for (const { hunk } of hunks) {
    const replacement = hunk.lines
      .filter((line) => line.type !== 'del')
      .map((line) => line.text);
    const start = Math.max(0, hunk.oldStart - 1);
    lines.splice(start, hunk.oldCount, ...replacement);
  }

  return lines.join('\n');
}

