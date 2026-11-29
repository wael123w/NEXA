# AI Provider Setup Guide

NEXA implements a unified `IAiProvider` interface (`src/server/providers/types.ts`) with `sendMessage()`, `analyzeImage()`, `testConnection()`, `getModels()`, and `checkAvailability()`.

## Modes

- **Automatic**: Uses configured preferences, probes local Ollama availability if selected, uses Gemini Cloud (`gemini-4-hydrogen` / `gemini-4-carbon`), and falls back automatically to `gemini-4-hydrogen` if a specialized model quota or permission check fails.
- **Online**: Uses server-side Gemini Cloud (`@google/genai`).
- **Local**: Connects only to loopback endpoints (`127.0.0.1` / `localhost`, e.g., Ollama on port `11434`).

## Connection Validation

Settings > AI validates provider connectivity via `/api/ai/test` before saving provider preferences.
