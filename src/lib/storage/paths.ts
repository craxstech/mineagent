export class WorkspaceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceError';
  }
}

const SECRET_PATTERNS = [
  /^\.env(\..*)?$/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.keystore$/i,
  /\.jks$/i,
  /^id_rsa/i,
  /^id_ed25519/i,
  /^secrets?(\..*)?$/i,
  /^credentials?(\..*)?$/i,
];

const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'pdf', 'zip', 'gz', 'tar', '7z', 'rar',
  'mp3', 'mp4', 'mov', 'avi', 'wav', 'ogg', 'ttf', 'otf', 'woff', 'woff2', 'apk', 'aab', 'jar',
  'so', 'dll', 'exe', 'bin', 'class', 'keystore', 'jks',
]);

/**
 * Normalizes a user/agent supplied path and rejects anything that could escape
 * the workspace sandbox. Only forward-slash, relative paths are accepted.
 */
export function normalizeRelativePath(input: string): string {
  const raw = input.replace(/\\/g, '/').trim();
  if (!raw || raw === '.') return '';
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith('/') || raw.startsWith('file:') || raw.startsWith('content:')) {
    throw new WorkspaceError('Absolute and external paths are not allowed. Use workspace-relative paths.');
  }
  const parts = raw.split('/').filter((part) => part.length > 0 && part !== '.');
  if (parts.some((part) => part === '..')) {
    throw new WorkspaceError('Path traversal is not allowed.');
  }
  if (parts.length > 32) {
    throw new WorkspaceError('Path is too deeply nested.');
  }
  return parts.join('/');
}

export function assertNotSecret(relativePath: string): void {
  const fileName = relativePath.split('/').pop() ?? relativePath;
  if (SECRET_PATTERNS.some((pattern) => pattern.test(fileName))) {
    throw new WorkspaceError(
      `Access to "${fileName}" is blocked because it may contain credentials. Move secrets into SecureStore instead.`,
    );
  }
}

export function isSecretName(name: string): boolean {
  return SECRET_PATTERNS.some((pattern) => pattern.test(name));
}

export function isTextPath(relativePath: string): boolean {
  const extension = relativePath.split('.').pop()?.toLowerCase() ?? '';
  return !BINARY_EXTENSIONS.has(extension);
}
