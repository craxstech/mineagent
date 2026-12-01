export interface SSEEvent {
  event?: string;
  data: string;
}

/**
 * Incremental Server-Sent Events parser compatible with OpenAI-style streaming.
 * Handles CRLF, multi-line data fields and comment lines.
 */
export class SSEParser {
  private buffer = '';

  push(chunk: string): SSEEvent[] {
    this.buffer += chunk;
    const events: SSEEvent[] = [];
    let boundary = this.findBoundary();
    while (boundary >= 0) {
      const raw = this.buffer.slice(0, boundary);
      this.buffer = this.buffer.slice(boundary + (this.buffer.startsWith('\r\n\r\n', boundary) ? 4 : 2));
      const parsed = this.parseBlock(raw);
      if (parsed) events.push(parsed);
      boundary = this.findBoundary();
    }
    return events;
  }

  flush(): SSEEvent[] {
    if (!this.buffer.trim()) {
      this.buffer = '';
      return [];
    }
    const parsed = this.parseBlock(this.buffer);
    this.buffer = '';
    return parsed ? [parsed] : [];
  }

  private findBoundary(): number {
    const lf = this.buffer.indexOf('\n\n');
    const crlf = this.buffer.indexOf('\r\n\r\n');
    if (lf === -1) return crlf;
    if (crlf === -1) return lf;
    return Math.min(lf, crlf);
  }

  private parseBlock(raw: string): SSEEvent | null {
    let event: string | undefined;
    const dataLines: string[] = [];
    for (const line of raw.split(/\r?\n/)) {
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).replace(/^ /, ''));
      }
    }
    if (dataLines.length === 0) return null;
    return { event, data: dataLines.join('\n') };
  }
}

export function decodeChunkFactory(): (chunk: Uint8Array) => string {
  if (typeof TextDecoder !== 'undefined') {
    const decoder = new TextDecoder();
    return (chunk: Uint8Array) => decoder.decode(chunk, { stream: true });
  }
  return (chunk: Uint8Array) => {
    let text = '';
    for (let i = 0; i < chunk.length; i += 1) {
      text += String.fromCharCode(chunk[i] ?? 0);
    }
    return text;
  };
}
