# NEXA AI Desktop Companion

NEXA is a bilingual (English LTR and Arabic RTL) Windows desktop companion built with React, TypeScript, Electron, Node.js, SQLite, Tailwind CSS, Zod, Zustand, and Three.js.

## Current capabilities

- Separate transparent, frameless, always-on-top Electron window for the draggable 2D/3D companion; chat and settings are opened in the main NEXA window. The overlay's screen position is stored per user.
- A local Express server bound to loopback, with same-origin checks for browser requests and rate limits on AI operations.
- Real CPU, RAM, filesystem, and interface-address readings through Node.js APIs. Windows-only battery, top-memory-process, startup-count, and recent System-event readings are marked unavailable rather than presented as zero when the Windows query fails.
- Gemini Cloud and loopback-only Ollama providers. On Windows, a Gemini API key can be stored using OS-backed Electron safeStorage encryption rather than SQLite or backup JSON.
- Allowlisted actions require explicit user approval. The Windows DNS cache action runs only the fixed `ipconfig /flushdns` command; disk cleanup touches only matching NEXA diagnostic logs older than seven days inside the canonical app data directory. Other catalog entries are read-only audits. Issues remain open until a later measurement confirms recovery.

## Development

```bash
npm ci
npm run dev
```

For optional local Gemini testing, copy `.env.example` to `.env` and add a key you control. Do not commit `.env` or share the key. In the Windows application, use **Settings → AI** to store it with OS-backed encryption.

To verify the source and build the renderer and Electron bundles:

```bash
npm run check
npm run build:electron
```

To package Windows x64 on a Windows build machine:

```powershell
npm run dist:win
```

See [Installation & Windows Packaging Guide](INSTALLATION_GUIDE.md). GitHub Actions performs Windows packaging and uploads EXE build candidates as workflow artifacts; no installer should be described as released until the workflow succeeds and the artifacts are tested on a clean Windows machine.

## Tests

```bash
npm test
npm run lint
npm run build
```
