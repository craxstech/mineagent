/**
 * A deliberately small POSIX-ish command-line parser for the in-app sandbox.
 * It understands quoting, escapes, pipelines, `;`, `&&`, `||` and output
 * redirection. It does not expand variables, globs or command substitution —
 * those fail with an explicit error instead of silently doing the wrong thing.
 */

export class ShellParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShellParseError';
  }
}

export type ShellOperator = '|' | ';' | '&&' | '||';

export interface OutputRedirect {
  path: string;
  append: boolean;
}

export interface ParsedCommand {
  argv: string[];
  redirect?: OutputRedirect;
}

export interface CommandChain {
  pipeline: ParsedCommand[];
  /** Operator that joins this chain to the next one. */
  operatorAfter: ShellOperator | null;
}

type Token =
  | { kind: 'word'; value: string }
  | { kind: 'op'; value: ShellOperator | '>' | '>>' };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let current = '';
  let hasWord = false;
  let quote: '"' | "'" | null = null;

  const flush = (): void => {
    if (!hasWord) return;
    tokens.push({ kind: 'word', value: current });
    current = '';
    hasWord = false;
  };

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index] ?? '';
    if (quote) {
      if (char === quote) {
        quote = null;
      } else if (char === '\\' && quote === '"' && index + 1 < input.length) {
        index += 1;
        current += input[index] ?? '';
      } else if (char === '$' && quote === '"') {
        throw new ShellParseError(
          'Variable expansion ($VAR) is not supported in the sandbox. Use literal text or a remote runner.',
        );
      } else {
        current += char;
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      hasWord = true;
      continue;
    }
    if (char === '\\') {
      if (index + 1 >= input.length) throw new ShellParseError('Trailing escape character.');
      index += 1;
      current += input[index] ?? '';
      hasWord = true;
      continue;
    }
    if (/\s/.test(char)) {
      flush();
      continue;
    }
    if (char === '|') {
      flush();
      if (input[index + 1] === '|') {
        tokens.push({ kind: 'op', value: '||' });
        index += 1;
      } else {
        tokens.push({ kind: 'op', value: '|' });
      }
      continue;
    }
    if (char === '&') {
      if (input[index + 1] === '&') {
        flush();
        tokens.push({ kind: 'op', value: '&&' });
        index += 1;
        continue;
      }
      throw new ShellParseError('Background jobs (&) are not supported in the sandbox.');
    }
    if (char === ';') {
      flush();
      tokens.push({ kind: 'op', value: ';' });
      continue;
    }
    if (char === '>') {
      flush();
      if (input[index + 1] === '>') {
        tokens.push({ kind: 'op', value: '>>' });
        index += 1;
      } else {
        tokens.push({ kind: 'op', value: '>' });
      }
      continue;
    }
    if (char === '<') {
      throw new ShellParseError('Input redirection (<) is not supported in the sandbox.');
    }
    if (!hasWord && char === '1' && input[index + 1] === '>') {
      // `1>` is the same as `>`; consume the descriptor and keep parsing.
      if (input[index + 2] === '>') {
        tokens.push({ kind: 'op', value: '>>' });
        index += 2;
      } else {
        tokens.push({ kind: 'op', value: '>' });
        index += 1;
      }
      continue;
    }
    if (!hasWord && char === '2' && input[index + 1] === '>') {
      throw new ShellParseError(
        'File-descriptor redirection (2>) is not supported in the sandbox. Redirect stdout with > or >>.',
      );
    }
    if (char === '`') {
      throw new ShellParseError('Command substitution is not supported in the sandbox.');
    }
    if (char === '$') {
      throw new ShellParseError(
        'Variable expansion ($VAR) is not supported in the sandbox. Use literal text or a remote runner.',
      );
    }
    current += char;
    hasWord = true;
  }

  if (quote) throw new ShellParseError(`Unclosed ${quote === '"' ? 'double' : 'single'} quote.`);
  flush();
  return tokens;
}

function buildCommand(tokens: Token[]): ParsedCommand {
  const argv: string[] = [];
  let redirect: OutputRedirect | undefined;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token) continue;
    if (token.kind === 'op' && (token.value === '>' || token.value === '>>')) {
      if (redirect) throw new ShellParseError('Only one output redirect is supported per command.');
      const target = tokens[index + 1];
      if (!target || target.kind !== 'word' || !target.value) {
        throw new ShellParseError('Output redirect is missing a file path.');
      }
      redirect = { path: target.value, append: token.value === '>>' };
      index += 1;
      continue;
    }
    if (token.kind === 'word') argv.push(token.value);
  }
  if (argv.length === 0) throw new ShellParseError('Missing command before an operator.');
  return redirect ? { argv, redirect } : { argv };
}

/**
 * Parses a full command line into chains of pipelines. Throws ShellParseError
 * for syntax the sandbox cannot honour.
 */
export function parseShell(input: string): CommandChain[] {
  const tokens = tokenize(input);
  const chains: CommandChain[] = [];
  let pipelineTokens: Token[][] = [];
  let commandTokens: Token[] = [];
  let lastOperator: ShellOperator | null = null;

  const flushCommand = (): void => {
    if (commandTokens.length === 0) return;
    pipelineTokens.push(commandTokens);
    commandTokens = [];
  };
  const flushChain = (operatorAfter: ShellOperator | null): void => {
    flushCommand();
    if (pipelineTokens.length === 0) return;
    chains.push({
      pipeline: pipelineTokens.map(buildCommand),
      operatorAfter,
    });
    pipelineTokens = [];
  };

  for (const token of tokens) {
    if (token.kind === 'word') {
      commandTokens.push(token);
      lastOperator = null;
      continue;
    }
    if (token.value === '|') {
      if (commandTokens.length === 0) throw new ShellParseError('Empty pipe segment.');
      flushCommand();
      lastOperator = '|';
      continue;
    }
    if (token.value === '>' || token.value === '>>') {
      commandTokens.push(token);
      continue;
    }
    if (commandTokens.length === 0 && pipelineTokens.length === 0) {
      if (token.value === ';' && chains.length > 0) {
        lastOperator = ';';
        continue;
      }
      throw new ShellParseError(`Missing command before ${token.value}.`);
    }
    flushChain(token.value);
    lastOperator = token.value;
  }
  if (lastOperator && lastOperator !== ';') {
    throw new ShellParseError(`Missing command after ${lastOperator}.`);
  }
  flushChain(null);
  const lastChain = chains[chains.length - 1];
  if (lastChain?.operatorAfter === ';') lastChain.operatorAfter = null;

  return chains;
}
