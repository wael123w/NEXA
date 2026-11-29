# CodeCanyon Release Checklist

This checklist is intentionally not marked complete by source changes alone. Record evidence for each release candidate and test the packaged application on Windows.

## Build and runtime evidence

- [ ] Run `npm ci`, `npm run check`, `npm run build:electron`, and `npm audit`; record exact versions, dates, output, and unresolved findings.
- [ ] Run the Windows GitHub Actions workflow successfully and retain its EXE artifacts; do not publish an artifact until installation and portable smoke tests pass on a clean Windows 10/11 x64 VM.
- [ ] Verify NSIS install, first launch, uninstall, upgrade path, data retention/removal behavior, and portable data persistence.
- [ ] Verify companion transparency, always-on-top behavior, screen-edge/multi-monitor dragging, saved position, tray/window behavior, and exit/relaunch.
- [ ] Verify actual Windows telemetry and clear unavailable states when Windows APIs or permissions are unavailable; confirm no placeholder process or health data is displayed.
- [ ] Verify Ollama with an installed model and Gemini with a valid key; test missing model, offline service, invalid key, timeouts, and provider fallback.
- [ ] Verify each repair on a disposable Windows VM, including cancellation and consent; confirm the exact files/command affected and that denied actions do nothing.
- [ ] Inspect local server binding, Host/Origin rejection, IPC authorization, SQLite integrity/backup restore, and that no API key appears in database or exported backup.

## Customer-facing package

- [ ] Produce a clean ZIP containing only release binaries, installation/user documentation, changelog, third-party notices/licenses, and required marketplace files. Exclude source secrets, local databases, development artifacts, intermediate `release/` folders, and CI logs.
- [ ] Include a concise README with supported Windows versions, hardware/runtime requirements, installation/portable instructions, AI provider setup, data paths, privacy and network behavior, limitations, and support/contact details.
- [ ] Include clear screenshots of the real application and companion; do not use mockups to represent unavailable functionality.
- [ ] Review every bundled dependency's license and required notices; verify the product's declared license and redistribution rights before packaging.
- [ ] Prepare versioned release notes, marketplace description, feature list, compatibility matrix, changelog, support policy, and any required source code under the chosen CodeCanyon license.
- [ ] Document digital-signature status. Unsigned binaries must not be described as signed or publisher-verified.
- [ ] Scan the final ZIP and installers with current security tools, calculate SHA-256 hashes, and preserve a reproducible build record.

## Do not release until

All applicable checks above have recorded evidence, the Windows artifacts install and run on a clean VM, no known critical/high issue remains unexplained, and every moderate audit finding has been fixed or formally assessed and accepted. Marketplace, license, and support materials must also be reviewed. A successful TypeScript check or Linux build does not establish Windows installer readiness.
