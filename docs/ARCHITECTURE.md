# Architecture Overview

## Security Boundaries

- **Electron Secure Defaults** (`electron/main.ts`, `electron/preload.ts`):
  - `contextIsolation: true`
  - `nodeIntegration: false`
  - `sandbox: true`
  - Restricted `contextBridge` API (`window.nexaDesktop`)
  - Zod validation on every IPC handler
- **Credential Storage** (`electron/credentialStore.ts`):
  - Standalone Electron builds store provider credentials using Electron `safeStorage` (Windows DPAPI) in `nexa.credentials.enc.json`, never in plain SQLite columns.
  - Web deployments manage `GEMINI_API_KEY` exclusively on the server via `process.env`.
- **Safe Repair Engine** (`src/shared/repairCatalog.ts`, `src/server/repairEngine.ts`):
  - AI responses are treated as untrusted text and are never evaluated as shell, CMD, or PowerShell commands.
  - Only strictly allowlisted repair IDs from `SAFE_REPAIR_CATALOG` can be executed after explicit user approval.

## SQLite Persistence (`src/server/db.ts`)

Uses versioned migrations (`schema_migrations`) across 9 tables:
- `app_settings`
- `avatars`
- `ai_providers`
- `conversations`
- `messages`
- `system_snapshots`
- `diagnostic_issues`
- `repair_history`
- `notifications`
