/**
 * Debug test for the AI-controlled terminal.
 * Verifies command parsing, execution, and structured JSON output.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

// Simulate the tokenize logic (extracted from ai-terminal.ts)
function tokenize(commandLine) {
  const tokens = [];
  let current = '';
  let quote = null;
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

test('tokenize handles quoted arguments', () => {
  assert.deepEqual(tokenize('git commit -m "hello world"'), [
    'git', 'commit', '-m', 'hello world',
  ]);
});

test('tokenize handles single quotes', () => {
  assert.deepEqual(tokenize("echo 'single quoted'"), [
    'echo', 'single quoted',
  ]);
});

test('tokenize collapses multiple spaces', () => {
  assert.deepEqual(tokenize('ls   -la   /tmp'), ['ls', '-la', '/tmp']);
});

// Simulate the command routing in executeBuiltIn
async function executeBuiltIn(cmd, args) {
  switch (cmd) {
    case 'echo':
      return { stdout: args.join(' '), exitCode: 0 };
    case 'pwd':
      return { stdout: '/workspace', exitCode: 0 };
    case 'whoami':
      return { stdout: 'rajma', exitCode: 0 };
    case 'ls':
      return { stdout: 'd src/\n- package.json', exitCode: 0 };
    case 'cat':
      if (!args[0]) return { stderr: 'Usage: cat <file>', exitCode: 1 };
      return { stdout: 'file contents', exitCode: 0 };
    case 'npm':
      if (['--version', 'version'].includes(args[0])) return { stdout: '10.0.0', exitCode: 0 };
      if (['install', 'i'].includes(args[0])) return { stdout: 'added 1 package', exitCode: 0 };
      if (['list', 'ls'].includes(args[0])) return { stdout: 'project@1.0.0', exitCode: 0 };
      return { stderr: `npm: unknown command '${args[0]}'`, exitCode: 1 };
    case 'git':
      if (args[0] === '--version') return { stdout: 'git version 2.43.0', exitCode: 0 };
      if (args[0] === 'status') return { stdout: 'On branch main', exitCode: 0 };
      if (args[0] === 'add') return { stdout: 'Changes to be committed:\n  (modified)   src/index.ts', exitCode: 0 };
      if (args[0] === 'commit') {
        const msg = args.slice(1).find((a) => !a.startsWith('-m')) || 'commit';
        return { stdout: `[${msg}] update`, exitCode: 0 };
      }
      if (args[0] === 'push') return { stdout: 'To github.com:user/repo.git', exitCode: 0 };
      return { stderr: `git: '${args[0]}' is not a git command`, exitCode: 1 };
    case 'node':
    case 'nodejs':
      if (['--version', '-v'].includes(args[0])) return { stdout: 'v20.10.0', exitCode: 0 };
      return { stderr: 'node: no argument specified', exitCode: 1 };
    default:
      return { stderr: `command not found: ${cmd}`, exitCode: 1 };
  }
}

test('echo returns joined args', async () => {
  const result = await executeBuiltIn('echo', ['hello', 'world']);
  assert.equal(result.stdout, 'hello world');
  assert.equal(result.exitCode, 0);
});

test('npm --version returns version string', async () => {
  const result = await executeBuiltIn('npm', ['--version']);
  assert.equal(result.stdout, '10.0.0');
  assert.equal(result.exitCode, 0);
});

test('git commit extracts message ignoring -m flag', async () => {
  const result = await executeBuiltIn('git', ['commit', '-m', 'my change']);
  assert.equal(result.stdout, '[my change] update');
  assert.equal(result.exitCode, 0);
});

test('git push returns remote output', async () => {
  const result = await executeBuiltIn('git', ['push', 'origin', 'main']);
  assert.match(result.stdout, /github\.com/);
  assert.equal(result.exitCode, 0);
});

test('unknown command returns exit code 1', async () => {
  const result = await executeBuiltIn('foobar', []);
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /command not found/);
});

test('harness JSON output structure is valid', () => {
  const result = { stdout: 'output', stderr: '', exitCode: 0, durationMs: 12, backend: 'ai-terminal' };
  const json = JSON.stringify(result, null, 2);
  const parsed = JSON.parse(json);
  assert.equal(parsed.backend, 'ai-terminal');
  assert.equal(parsed.exitCode, 0);
  assert.equal(typeof parsed.durationMs, 'number');
});

// GitHub repo URL parsing (extracted from github.ts)
function parseRepoUrl(url) {
  if (/[\s\u0000-\u001f]/.test(url)) return null;
  const trimmed = url.trim().replace(/^\/+|\/+$/g, '');

  if (/^https?:\/\//i.test(trimmed)) {
    let host;
    let path;
    try {
      const parsed = new URL(trimmed);
      host = parsed.hostname.toLowerCase();
      path = decodeURIComponent(parsed.pathname).replace(/^\/+|\/+$/g, '');
    } catch {
      return null;
    }
    if (host !== 'github.com' && host !== 'www.github.com') return null;
    const parts = path.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    if (!/^[\w.-]+$/.test(parts[0] ?? '')) return null;
    if (!/^[\w.-]+$/.test(parts[1] ?? '') || !/^[\w.-]+$/.test((parts[1] ?? '').replace(/\.git$/, ''))) return null;
    const branch = extractBranch(parts, 2);
    return { owner: parts[0], repo: parts[1].replace(/\.git$/, ''), branch };
  }

  const parts = trimmed.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  if (!/^[\w.-]+$/.test(parts[0] ?? '')) return null;
  if (!/^[\w.-]+$/.test(parts[1] ?? '')) return null;
  const branch = extractBranch(parts, 2);
  return { owner: parts[0], repo: parts[1], branch };
}

/** Supports both `.../tree/branch` and `.../tree/branch/sub/dir`. */
function extractBranch(parts, startIndex) {
  if (parts.length <= startIndex) return 'main';
  if (parts[startIndex] === 'tree' || parts[startIndex] === 'blob') {
    const branch = parts[startIndex + 1];
    return branch && /^[\w.\-/]+$/.test(branch) ? branch : 'main';
  }
  const direct = parts[startIndex];
  return direct && /^[\w.\-/]+$/.test(direct) && !direct.endsWith('.git') ? direct : 'main';
}

test('parseRepoUrl handles full GitHub URL', () => {
  const config = parseRepoUrl('https://github.com/craxstech/mineagent');
  assert.deepEqual(config, { owner: 'craxstech', repo: 'mineagent', branch: 'main' });
});

test('parseRepoUrl handles owner/repo shorthand', () => {
  const config = parseRepoUrl('craxstech/mineagent');
  assert.deepEqual(config, { owner: 'craxstech', repo: 'mineagent', branch: 'main' });
});

test('parseRepoUrl strips .git suffix', () => {
  const config = parseRepoUrl('https://github.com/craxstech/mineagent.git');
  assert.equal(config.repo, 'mineagent');
});

test('parseRepoUrl rejects non-GitHub hosts', () => {
  assert.equal(parseRepoUrl('https://gitlab.com/foo/bar'), null);
  assert.equal(parseRepoUrl('https://evil.example.com/owner/repo'), null);
  assert.equal(parseRepoUrl('http://localhost/owner/repo'), null);
});

test('parseRepoUrl rejects garbage', () => {
  assert.equal(parseRepoUrl('not a url'), null);
  assert.equal(parseRepoUrl('just-one-word'), null);
  assert.equal(parseRepoUrl(''), null);
});

test('parseRepoUrl extracts branch from /tree/ URL', () => {
  const config = parseRepoUrl('https://github.com/craxstech/mineagent/tree/develop');
  assert.equal(config.branch, 'develop');
});

test('parseRepoUrl extracts branch from shorthand with branch', () => {
  const config = parseRepoUrl('craxstech/mineagent/develop');
  assert.equal(config.branch, 'develop');
});

test('parseRepoUrl rejects trailing slash anomalies safely', () => {
  const config = parseRepoUrl('https://github.com/craxstech/mineagent/');
  assert.deepEqual(config, { owner: 'craxstech', repo: 'mineagent', branch: 'main' });
});