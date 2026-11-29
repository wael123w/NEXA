# Installation & Windows Packaging Guide

## End-User Windows Installation

1. Run `NEXA-Setup-<version>-x64.exe` (or `NEXA-Portable-<version>-x64.exe`).
2. Complete the 6-step First-Run Setup Wizard (Welcome, Language, AI Mode, Provider Test or Skip, Character, Finish).
3. To uninstall cleanly, use Windows **Settings > Apps > Installed apps > NEXA AI Desktop Companion**.

## Building Windows Installers (Developers)

1. Install desktop packaging tools on a Windows 10/11 64-bit build machine:
   ```bash
   npm install --save-dev electron electron-builder
   ```
2. Build the Vite frontend and Electron TypeScript bundle:
   ```bash
   npm run build
   npx tsc -p electron/tsconfig.electron.json
   npx electron-builder --config electron/electron-builder.yml --win
   ```
3. Outputs are written to `release/`.
