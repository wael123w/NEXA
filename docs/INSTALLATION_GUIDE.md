# Installation & Windows Packaging Guide

## End-user Windows installation

1. Run `NEXA-Setup-<version>-x64.exe` and follow the NSIS wizard, or launch `NEXA-Portable-<version>-x64.exe`.
2. NEXA stores settings, SQLite data, and the companion position in Electron's per-user application data folder. Portable mode stores these files in a `NEXA-data` directory beside the portable executable; keep that directory with the EXE when moving the portable copy.
3. Configure Ollama locally in **Settings → AI**, or enter a Gemini API key in the Windows app. The key is encrypted using Electron `safeStorage` / the operating-system credential store and is not written to NEXA's SQLite database or exported backup. If OS credential encryption is unavailable, key saving fails and reports an error.
4. NEXA's local web server binds to loopback only. It rejects non-loopback hosts and cross-origin browser requests.
5. To uninstall an NSIS installation, use Windows **Settings → Apps → Installed apps → NEXA AI Desktop Companion**. User data is kept unless removed separately by the user.

## Building Windows installers

Use Windows 10/11 x64 with Node.js 22.5+ and npm 10+. From a clean checkout:

```powershell
npm ci
npm run check
npm run dist:win
```

The script builds the Vite app, compiles the Electron main/preload/server bundles, then asks electron-builder to create x64 NSIS and portable artifacts in `release/`. `npm run clean` removes build outputs using Node's cross-platform filesystem APIs.

A GitHub Actions workflow in `.github/workflows/windows-build.yml` runs the checks and packaging job on `windows-latest` for pushes to `main`, pull requests, and manual dispatch. Downloadable workflow artifacts are build candidates, not signed production releases.

### Build verification limits

The project can run TypeScript checks, unit tests, frontend builds, and Electron bundle compilation on Linux. Creating the branded Windows executables requires a Windows build machine, or a Linux environment with Wine and compatible resource-editing tools. On platforms without Wine, electron-builder may produce an unpacked app but cannot finish NSIS/EXE resource operations. Do not advertise an installer as released unless the Windows workflow or a Windows build completes successfully and the produced installer is tested on a clean Windows VM.

Before commercial release, additionally verify first run, installation/uninstallation, portable data persistence, startup registration, multi-monitor dragging, battery/event telemetry, Ollama/Gemini connectivity, and explicit repair consent on supported Windows 10/11 systems. At the current revision, `npm audit` still reports six moderate findings in the development packaging dependency chain (`electron-builder`/`minimatch`); no critical or high findings remain. Review and resolve or formally accept the moderate findings before release rather than applying an unverified forced downgrade. Code-signing and the final CodeCanyon listing are separate release steps; this repository does not contain a signing certificate or a published binary. See the [CodeCanyon Release Checklist](CODECANYON_RELEASE_CHECKLIST.md).
