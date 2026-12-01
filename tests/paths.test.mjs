import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WorkspaceError,
  assertNotSecret,
  isSecretName,
  isTextPath,
  normalizeRelativePath,
} from '../src/lib/storage/paths.ts';

test('normalizes valid workspace-relative paths', () => {
  assert.equal(normalizeRelativePath('src/app.ts'), 'src/app.ts');
  assert.equal(normalizeRelativePath('src\\lib\\db.ts'), 'src/lib/db.ts');
  assert.equal(normalizeRelativePath('./src/./app.ts'), 'src/app.ts');
  assert.equal(normalizeRelativePath('  README.md  '), 'README.md');
  assert.equal(normalizeRelativePath(''), '');
  assert.equal(normalizeRelativePath('.'), '');
  assert.equal(normalizeRelativePath('src//lib///db.ts'), 'src/lib/db.ts');
});

test('rejects absolute and external paths', () => {
  for (const path of [
    '/etc/passwd',
    '\\windows\\system32',
    'C:\\Users\\DeLL\\secret.txt',
    'c:/Users/DeLL/secret.txt',
    'file:///data/data/app/files',
    'content://media/external/file',
  ]) {
    assert.throws(() => normalizeRelativePath(path), WorkspaceError, `expected ${path} to be rejected`);
  }
});

test('rejects every traversal form', () => {
  for (const path of ['..', '../secret', 'src/../../secret', 'src/..', 'src/../lib/../..', 'a/b/../../../c']) {
    assert.throws(() => normalizeRelativePath(path), /traversal/i, `expected ${path} to be rejected`);
  }
});

test('rejects paths nested deeper than 32 segments', () => {
  const deep = Array.from({ length: 33 }, (_, index) => `d${index}`).join('/');
  assert.throws(() => normalizeRelativePath(deep), /deeply nested/i);
});

test('blocks credential-looking file names', () => {
  for (const path of [
    '.env',
    '.env.local',
    'config/.env.production',
    'server.pem',
    'tls/cert.key',
    'release.keystore',
    'android.jks',
    'id_rsa',
    'id_ed25519.pub',
    'secrets.json',
    'credentials.yml',
  ]) {
    assert.throws(() => assertNotSecret(path), /credentials/i, `expected ${path} to be blocked`);
    assert.equal(isSecretName(path.split('/').pop()), true);
  }
});

test('allows ordinary source files that mention secrets in the name', () => {
  for (const path of ['src/env.ts', 'src/secretsManager.ts', 'docs/credentials-guide.md', 'keyboard.ts', 'monkey.json']) {
    assert.doesNotThrow(() => assertNotSecret(path));
  }
});

test('isTextPath accepts source and config files but rejects binaries', () => {
  for (const path of ['app.tsx', 'README', 'package.json', 'Dockerfile', 'script.sh']) {
    assert.equal(isTextPath(path), true, path);
  }
  for (const path of ['icon.png', 'archive.zip', 'app.apk', 'lib.so', 'photo.JPG', 'keystore.jks']) {
    assert.equal(isTextPath(path), false, path);
  }
});
