# NEXA AI Desktop Companion

NEXA AI Desktop Companion is a lightweight, bilingual (English LTR & Arabic RTL) Windows desktop AI companion built with React, TypeScript, Electron, Node.js, SQLite, Tailwind CSS, Zod, Zustand, and Three.js.

## Core Experiences

1. **Floating AI Companion**: Always-on-top draggable desktop character with persistent SQLite coordinates, 2D studio portraits, custom PNG/WebP/GIF upload, and an optional procedural Three.js 3D mode.
2. **Simple Conversation Window**: Multi-turn AI chat with optional image attachment, voice input/output, deep thinking mode (`gemini-4-carbon` with `ThinkingLevel.HIGH`), and automatic English/Arabic RTL switching.
3. **Computer Health Monitoring & Safe Repair Engine**: Real OS telemetry (CPU, RAM, disk free space, network connectivity), multi-reading confirmation to avoid false alarms, cooldown-governed notifications, plain-language Problem Details, and an allowlisted Safe Repair Catalog requiring explicit user approval.
4. **Compact Settings**: Strictly 4 sections (`General`, `Appearance`, `AI`, `Privacy`).

## Quick Start (Web Preview / Full-Stack Server)

```bash
npm install
npm run dev
```

## Automated Tests

```bash
npm test
npm run lint
npm run build
```
