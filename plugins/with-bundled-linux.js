const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
const { readFileSync, writeFileSync, existsSync, statSync, copyFileSync } = require('node:fs');

function assertSource(projectRoot, file) {
  const source = path.join(projectRoot, 'assets', 'linux', file);
  if (!existsSync(source) || statSync(source).size === 0) {
    throw new Error(`Bundled Linux asset missing: ${source}`);
  }
}

function ensureLegacyGradlePackaging(projectRoot) {
  const propertiesPath = path.join(projectRoot, 'android', 'gradle.properties');
  if (!existsSync(propertiesPath)) return;

  const line = 'expo.useLegacyPackaging=true';
  const properties = readFileSync(propertiesPath, 'utf8');
  if (/^expo\.useLegacyPackaging=.*$/m.test(properties)) {
    writeFileSync(propertiesPath, properties.replace(/^expo\.useLegacyPackaging=.*$/m, line));
  } else {
    writeFileSync(propertiesPath, `${properties.trimEnd()}\n${line}\n`);
  }
}

function withBundledLinux(config) {
  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const jniDir = path.join(
        config.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'jniLibs',
        'arm64-v8a'
      );
      const assetsDir = path.join(
        config.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'assets',
        'linux'
      );

      assertSource(projectRoot, 'proot');
      assertSource(projectRoot, 'alpine-minirootfs.tar.gz');

      await fs.mkdir(jniDir, { recursive: true });
      await fs.mkdir(assetsDir, { recursive: true });

      // Android only executes native libraries from applicationInfo.nativeLibraryDir,
      // so the proot ELF has to be packaged like a real .so. The name starts with
      // `lib` and ends with `.so` on purpose.
      copyFileSync(
        path.join(projectRoot, 'assets', 'linux', 'proot'),
        path.join(jniDir, 'libproot.so')
      );

      await fs.copyFile(
        path.join(projectRoot, 'assets', 'linux', 'alpine-minirootfs.tar.gz'),
        path.join(assetsDir, 'alpine-minirootfs.tar.gz')
      );

      ensureLegacyGradlePackaging(config.modRequest.projectRoot);

      return config;
    },
  ]);

  return config;
}

module.exports = withBundledLinux;