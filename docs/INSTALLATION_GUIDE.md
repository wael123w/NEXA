# Installation & Windows Packaging Guide

## End-User Windows Installation

1. Run `NEXA-Setup-<version>-x64.exe` (or `NEXA-Portable-<version>-x64.exe`).
2. Complete the first-run settings shown by the application. Provider keys are entered by the user and are not bundled in the installer.
3. To uninstall cleanly, use Windows **Settings > Apps > Installed apps > NEXA AI Desktop Companion**.

## Building Windows Installers (Developers)

1. Use Node.js 22.5 or newer and npm 10 or newer on a Windows 10/11 x64 build machine. Install dependencies from the lockfile:
   ```bash
   npm ci
   ```
2. Build the Vite frontend and Electron bundles, then create NSIS and Portable x64 artifacts:
   ```bash
   npm run dist:win
   ```
3. Outputs are written to `release/`.

The Linux development environment can run the renderer, server smoke tests, TypeScript checks, unit tests, and Electron bundle compilation. Creating the Windows NSIS executable requires a Windows build machine or a Linux machine with Wine configured; the repository does not claim an installer exists until `npm run dist:win` completes successfully.
