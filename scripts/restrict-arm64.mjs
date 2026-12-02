#!/usr/bin/env node
/**
 * Restricts the generated Android project to arm64-v8a.
 *
 * The app ships aarch64 proot/Alpine assets and targets modern phones, so
 * building four ABIs only bloats the APK. Run after `expo prebuild`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const propertiesPath = 'android/gradle.properties';
const buildGradlePath = 'android/app/build.gradle';

if (!existsSync(propertiesPath) || !existsSync(buildGradlePath)) {
  console.error(
    'Missing android/gradle.properties or android/app/build.gradle. Run "npx expo prebuild --platform android --no-install" first.',
  );
  process.exit(1);
}

const properties = readFileSync(propertiesPath, 'utf8');
const architectureLine = 'reactNativeArchitectures=arm64-v8a';
const nextProperties = /^reactNativeArchitectures=.*$/m.test(properties)
  ? properties.replace(/^reactNativeArchitectures=.*$/m, architectureLine)
  : `${properties.trimEnd()}\n${architectureLine}\n`;
writeFileSync(propertiesPath, nextProperties);
console.log('Set reactNativeArchitectures=arm64-v8a.');

const buildGradle = readFileSync(buildGradlePath, 'utf8');
if (buildGradle.includes('abiFilters "arm64-v8a"')) {
  console.log('arm64-v8a abiFilters already present.');
  process.exit(0);
}

const marker = 'defaultConfig {';
const index = buildGradle.indexOf(marker);
if (index === -1) {
  console.error('Could not locate defaultConfig in android/app/build.gradle.');
  process.exit(1);
}

const injected = `${marker}\n        ndk {\n            // Injected by scripts/restrict-arm64.mjs: one ABI keeps the APK small.\n            abiFilters "arm64-v8a"\n        }`;
const patched = buildGradle.slice(0, index) + injected + buildGradle.slice(index + marker.length);
writeFileSync(buildGradlePath, patched);
console.log('Added arm64-v8a abiFilters to defaultConfig.');
