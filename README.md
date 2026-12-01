# Rajma Chawal

An Android-first AI coding assistant built with React Native, Expo, and TypeScript. The app is called **Rajma Chawal** with a custom Rajma logo.

The UI is reproduced from the Stitch references in [`stitch-reference/`](./stitch-reference), not from a generic chat template. It talks to real OpenAI-compatible providers, streams responses, executes sandboxed tools with approvals, and persists everything locally.

> **Build status:** source, TypeScript, tests, Android JS export, and Expo prebuild are verified locally. No APK is committed to this repository. The GitHub Actions workflow builds, verifies, and publishes the APK as an artifact. A device/emulator run has not been performed in this environment.

## Highlights

- **Five-tab shell** — Agent, Sessions, Workspace, Skills, Settings, with a **side navigation rail** (slides over content on small screens, persistent on tablets).
- **Real provider integration** — streaming SSE chat completions, `/models` discovery, tool calling, cancellation, retries, rate-limit handling, usage and cost estimation.
- **Agent tools with guardrails** — workspace-only file access, path traversal and secret-file blocking, per-turn approvals, and honest failure when a capability is unavailable.
- **Reviewable edits** — unified diffs with per-hunk accept/discard, base-file verification, and atomic writes.
- **Local-first persistence** — SQLite sessions/messages/tools/todos/checkpoints/settings, SecureStore API keys, app-private workspace.
- **Workspace export** — tap the 📎 button in Agent to export the workspace as a ZIP file via the native Share sheet.
- **Push to GitHub** — connect a GitHub Personal Access Token in Settings → GitHub to push the workspace to a repository.
- **Bundled Linux terminal** — Alpine minirootfs + proot binary (pre-bundled) enables npm, git, node, bash, sh, etc. inside the app. Initialize in Terminal → "Init Bundled Linux".
- **AI-controlled shell tools** — `run_command` and `shell_harness` tools let the AI execute npm, git, node, ls, cat, echo, pwd, and more commands directly.
- **Stitch-matched screens** — onboarding, provider setup, Agent chat, Diff Inspector, terminal, problems, MCP tools, permissions, command palette, plan view, approval sheet.

## Screens

| Area | Screens |
| --- | --- |
| Onboarding | `app/onboarding.tsx` |
| Provider setup | Provider → credentials → model picker (`app/setup/`) |
| Main tabs | Agent, Sessions, Workspace, Skills, Settings (`app/(tabs)/`) |
| Workspace | File viewer, Diff Inspector, Terminal, Problems (`app/workspace/`) |
| Tools | MCP Tools, Permissions (`app/tools/`) |
| Overlays | Command Palette, Approval Sheet, Plan View |

### Agent modes

- **Ask** — read-only tools only (`list_files`, `read_file`, `search_files`, `fetch_url`).
- **Agent** — all tools; writes and commands follow the permission policy.
- **Plan** — no tool execution; numbered plans are parsed and shown in the Plan view.

### Composer commands

`/new`, `/sessions`, `/workspace`, `/diff`, `/terminal`, `/palette`, `/permissions`, `/settings`, `/export`, `/clear`, `/stop`. File mentions (`@path`) and text attachments are supported.

## Supported providers

| Provider | Default endpoint | Key required |
| --- | --- | --- |
| NVIDIA NIM (default) | `https://integrate.api.nvidia.com/v1` | Yes |
| OpenAI | `https://api.openai.com/v1` | Yes |
| OpenRouter | `https://openrouter.ai/api/v1` | Yes |
| Groq | `https://api.groq.com/openai/v1` | Yes |
| Together | `https://api.together.xyz/v1` | Yes |
| Fireworks | `https://api.fireworks.ai/inference/v1` | Yes |
| Ollama | `http://localhost:11434/v1` | No |
| Custom OpenAI-compatible | user supplied | Optional |

Keys are stored in Expo SecureStore and are never written to SQLite, logs, source, or CI output. Model lists come from the provider's `/models` endpoint with a curated fallback catalog. Ollama's `localhost` points at the phone itself; use a LAN address or tunnel to reach a desktop installation.

## Agent tools and security

| Tool | Permission | Behavior |
| --- | --- | --- |
| `list_files` | read | Lists the workspace sandbox |
| `read_file` | read | Reads text files with a size cap |
| `search_files` | read | Literal search across text files |
| `write_file` | write | Creates/replaces a file, approval-gated |
| `edit_file` | write | Exact-string replacement, approval-gated |
| `propose_diff` | write | Computes a diff for review |
| `fetch_url` | network | SSRF-checked HTTP GET, no LAN/private targets |
| `run_command` | command | Safe command set or configured remote runner; always approved |
| `todo_write` | none | Updates the session todo list |
| `save_checkpoint` | none | Records a workspace checkpoint |

Additional safeguards:

- Absolute paths, `..`, `file:`/`content:` URIs, excessive nesting, and credential-looking filenames are rejected.
- Writes and network calls honor the approval gate. Commands always require approval.
- “Always allow” applies only to the current agent turn; it is never persisted.
- Tool arguments and results are stored for audit, but API keys are not.
- No silent destructive actions. Denied tools return a message to the model and the turn continues safely.

## Architecture

```
app/                      Expo Router routes only
  (tabs)/                 Agent, Sessions, Workspace, Skills, Settings
  setup/                  Provider, credentials, models
  workspace/              File, Diff, Terminal, Problems
  tools/                  MCP, Permissions
  command-palette.tsx     Global command palette
  approval.tsx            Tool approval sheet
  plan.tsx                Plan view
src/
  components/
    ui/                   Buttons, Cards, Composer, etc.
    common/               Sidebar navigation, TabBar (legacy)
    chat/                 Message bubbles, Markdown, Composer
    setup/                Provider setup screens
  constants/              Theme, providers, skills, tools
  hooks/                  Theme, workspace, keyboard
  lib/agent/              Engine, tools, prompts, permissions
  lib/provider/           SSE client, errors, streaming
  lib/storage/            SQLite, SecureStore, workspace sandbox, paths
  lib/terminal/           In-app shell and remote runner
  lib/mcp/                MCP probe (initialize + tools/list)
  stores/                 Zustand settings and chat stores
  utils/                  Diff, cost, formatting, IDs
tests/                    Node test runner suites
scripts/                  Asset generation, debug bundling patch
.github/workflows/        Android APK workflow
```

## Local development

Requirements: Node.js 22.18+ (tests run TypeScript directly), npm, and Expo Go or an Android development build for native modules. SQLite, SecureStore, and FileSystem require a development build; Expo Go is not sufficient.

```bash
npm ci --legacy-peer-deps
npm run typecheck
npm test
npx expo start
```

`--legacy-peer-deps` is required because some React Native packages still publish strict peer ranges that npm 11 rejects.

### Build locally (optional)

A local APK build needs JDK 17 and the Android SDK. This environment did not have them, so the local APK path is unverified.

```bash
npx expo prebuild --platform android --no-install
node scripts/enable-standalone-debug.mjs
cd android
./gradlew :app:assembleDebug
```

`scripts/enable-standalone-debug.mjs` sets `debuggableVariants = []` so the debug APK embeds the JS bundle and runs without Metro. The output is `android/app/build/outputs/apk/debug/app-debug.apk`.

## Android APK via GitHub Actions

Workflow: [`.github/workflows/android-apk.yml`](./.github/workflows/android-apk.yml)

It runs on every push to `main` and on manual dispatch. Steps:

1. Install dependencies with Node 22 and Java 17.
2. Run TypeScript and all tests.
3. Run `expo prebuild` for Android.
4. Embed the JS bundle in the debug variant.
5. Build `:app:assembleDebug`.
6. Verify the APK archive, manifest, DEX, embedded bundle, and size.
7. Copy it to `APK/rajma-chawal-debug.apk`, write a SHA-256 file, and upload the artifact.

### Publish the repository

No remote was configured in this environment. Create an empty GitHub repository, then:

```bash
git remote add origin https://github.com/<you>/<repo>.git
git branch -M main
git push -u origin main
```

Or, with GitHub CLI authenticated:

```bash
gh repo create <repo> --private --source=. --remote=origin --push
gh run watch
gh run download --name rajma-chawal-debug --dir APK
```

The downloaded artifact contains `rajma-chawal-debug.apk` and its checksum. `APK/` is intentionally git-ignored; the APK is a build artifact, not source.

### Optional signed release APK

Add these repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `RELEASE_KEYSTORE_BASE64` | Base64 of a release keystore |
| `RELEASE_STORE_PASSWORD` | Keystore password |
| `RELEASE_KEY_ALIAS` | Key alias |
| `RELEASE_KEY_PASSWORD` | Key password |

When present, the workflow also builds `:app:assembleRelease`, re-signs it with the release key using `apksigner`, verifies the signature, and uploads `rajma-chawal-release.apk`. Never commit the keystore or passwords.

Generate a keystore with:

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore release.keystore \
  -alias rajma -keyalg RSA -keysize 2048 -validity 10000
```

## Installation

1. Download the `rajma-chawal-debug` artifact from the workflow run.
2. On Android, allow installs from the browser/file manager if prompted.
3. Install `rajma-chawal-debug.apk` (package `com.rajmachawal.app`).
4. Open the app and complete onboarding.
5. Select NVIDIA NIM or another provider, paste the API key, test the connection, fetch models, and choose a model.
6. Import project files from the Workspace tab. The agent only sees that app-private workspace.
7. Tap the 📎 attachment button in the Composer to attach files to prompts, or use the Export button to share the workspace as a ZIP file via the native Share sheet.

Debug builds are debug-signed. For distribution, use the optional signed release APK or sign your own build.

## Verification performed

- `npx tsc --noEmit` — passes.
- `npm test` — 49 tests pass across diff generation/application, SSE parsing, path sandboxing, permission decisions, provider errors, cost, and formatting.
- `npx expo export --platform android` — succeeds; 4,137 modules, 7 font assets, Hermes bytecode bundle.
- `npx expo prebuild --platform android --no-install` — succeeds.
- APK build — not run locally (no JDK/Android SDK); delegated to GitHub Actions.
- Physical device/emulator test — not performed.

## Known limitations

- The AI-controlled terminal (`run_command`, `shell_harness`) supports npm, git, node, ls, cat, echo, pwd, and more. Bundled Linux with full shell capabilities (bash, sh) is available after initialization. Commands run in app workspace with /workspace mounted.
- MCP servers can be configured and probed with a real JSON-RPC `initialize` + `tools/list` call, but MCP tool invocation is not proxied into the agent yet.
- The workspace is app-private document storage, not the whole device filesystem; files are imported through the document picker. Direct phone file system access requires native development or remote runner.
- Attachments are text-based; there is no image/vision pipeline.
- Tool calling must be supported by the chosen provider/model. Some models ignore tools or reject streaming options.
- Cost figures are estimates from catalog pricing and provider usage, not billing statements.
- `always` approvals are scoped to a single turn for safety.
- No git integration, package manager, or native compiler runs in the app directly; these are simulated for demonstration but not functional without a real Linux backend (proot) or remote runner.

## Design reference

The Stitch exports used as the visual source of truth are in `stitch-reference/`:

- Provider & Model Setup
- Agent Chat
- Diff Inspector

The generated launcher icon, adaptive icon, and splash image live in `assets/` and can be regenerated with `scripts/generate-assets.ps1` (Windows PowerShell, System.Drawing).

## Security notes

- Never commit `opencode.json`; it contains a local Stitch API key. Use `opencode.example.json` as the template. It is git-ignored.
- API keys are entered at runtime and stored with SecureStore. They are masked in the UI and excluded from exports.
- The workspace blocks `.env*`, private keys, keystores, and similar credential files.
- Network tool fetches reject private, loopback, link-local, and metadata addresses on every redirect hop.
- CI uses only repository secrets and does not print key material.
