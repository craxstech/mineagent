#!/usr/bin/env node
/**
 * React Native skips JS bundling for the debug variant by default, which makes
 * `app-debug.apk` depend on a running Metro server. CI artifacts must be
 * installable offline, so this opts the debug variant into JS bundling.
 *
 * Run after `npx expo prebuild --platform android`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const buildGradle = 'android/app/build.gradle';

if (!existsSync(buildGradle)) {
  console.error(`Missing ${buildGradle}. Run "npx expo prebuild --platform android --no-install" first.`);
  process.exit(1);
}

const source = readFileSync(buildGradle, 'utf8');

if (source.includes('debuggableVariants = []')) {
  console.log('Debug JS bundling is already enabled.');
  process.exit(0);
}

const marker = 'react {';
const index = source.indexOf(marker);
if (index === -1) {
  console.error('Could not locate the React Native Gradle "react" block.');
  process.exit(1);
}

const patched =
  source.slice(0, index + marker.length) +
  '\n    // Injected by scripts/enable-standalone-debug.mjs so debug APKs embed the JS bundle.\n    debuggableVariants = []' +
  source.slice(index + marker.length);

writeFileSync(buildGradle, patched);
console.log('Enabled JS bundling for the debug variant (debuggableVariants = []).');
