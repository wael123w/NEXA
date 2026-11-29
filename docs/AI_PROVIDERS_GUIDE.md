# AI Provider Setup Guide

NEXA registers two providers through `src/server/providers/types.ts`: Ollama Local AI and Gemini Cloud. Gemini requests run in the local Node server; Ollama requests are sent only to loopback URLs.

## Providers and modes

- **Local** connects only to `localhost`, numeric IPv4 loopback addresses, or `::1` over HTTP(S). Install and start Ollama yourself, then install the model entered in **Settings → AI**. NEXA does not download models automatically.
- **Online** uses the server-side Gemini provider.
- **Automatic** follows the saved provider preference and can fall back to the other provider when a request fails.

The Gemini choices included in NEXA are `gemini-4-hydrogen`, `gemini-4-carbon`, `gemini-4-neon`, `gemini-4-argon`, `gemini-3.5-flash-lite`, and `gemini-3.1-flash-lite`. These identifiers were checked against [Google AI Studio's current Gemini model catalog](https://aistudio.google.com/docs/models) on 2026-11-29. Model access can differ by API key, region, and account; the connection test sends a real generation request and may incur usage under Google's current terms.

## Gemini API key

In the Windows desktop app, open **Settings → AI**, enter your Gemini API key, and choose **Save encrypted**. The plaintext necessarily exists temporarily in the settings renderer while entered and in Electron's trusted main process while submitted; Electron encrypts it with `safeStorage` before persistence and forwards it to the local server child over IPC. On startup, the decrypted key is supplied to the server child for provider requests. It is not saved in SQLite settings or included in NEXA JSON backups, and the main process does not retain a second environment-variable copy after saving. The key field is cleared after saving. **Remove key** deletes the saved credential and clears it from the running server process.

If OS-backed encryption is unavailable, saving fails rather than writing the key as plaintext. Developers may set `GEMINI_API_KEY` in the server environment for local testing; never commit `.env` files or publish environment secrets. The repository's `.env.example` documents optional local-server variables.

## Connection testing and data handling

**Settings → AI → Test connection and save** tests the selected provider before saving provider preferences. For Ollama, NEXA checks the local model list, confirms that the selected model is installed, and sends a short generation request with a 120-second timeout. For Gemini, it sends a real prompt with a 60-second request timeout. Missing models, invalid keys, and unreachable providers return a failure instead of a false success.

Ollama endpoints are validated to loopback hosts. AI test and chat endpoints have request-rate limits. Image attachments and HTTP JSON requests are size-limited. Conversation history and image retention follow the privacy settings; use **Privacy** settings to disable history where desired. A previously successful test does not guarantee later network availability.
