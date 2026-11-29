# AI Provider Setup Guide

NEXA registers three providers through `src/server/providers/types.ts`: Gemini Cloud, CodeCraft API, and Ollama Local AI. Cloud requests run in NEXA's local Node server. Ollama requests are restricted to loopback URLs.

## Providers and modes

- **Local** connects only to `localhost`, numeric IPv4 loopback addresses, or `::1` over HTTP(S). Install and start Ollama yourself, then install the model entered in **Settings → AI**. NEXA does not download models automatically.
- **Online** uses the selected cloud provider (Gemini or CodeCraft).
- **Automatic** tries the saved provider preference, then Gemini and local Ollama when available.

CodeCraft uses its [OpenAI-compatible API](https://codecraftapi.com/docs/getting-started) at `https://codecraftapi.com/v1`, including [`GET /models`](https://codecraftapi.com/docs/models) and [`POST /chat/completions`](https://codecraftapi.com/docs/chat-completions). Enter a model ID available to your API key in **Settings → AI**; `claude-opus-4.8` is the example model in CodeCraft's getting-started documentation. The connection test sends a real generation request and may incur usage.

The Gemini choices included in NEXA are `gemini-4-hydrogen`, `gemini-4-carbon`, `gemini-4-neon`, `gemini-4-argon`, `gemini-3.5-flash-lite`, and `gemini-3.1-flash-lite`. Model access can differ by API key, region, and account.

## API keys

In the Windows desktop app, open **Settings → AI**, select a cloud provider, enter its key, and choose **Save encrypted**. Electron encrypts the CodeCraft and Gemini keys with the OS credential store before persistence. They are kept separately from NEXA's SQLite settings and backups. The keys are supplied only to the local server process for provider requests. **Remove key** deletes the saved credential and clears it from the running process.

If OS-backed encryption is unavailable, saving fails rather than writing a key in plaintext. Developers may set `GEMINI_API_KEY` or `CODECRAFT_API_KEY` in the server environment for local testing; never commit `.env` files or publish environment secrets. The repository's `.env.example` documents optional local-server variables.

## Connection testing and data handling

**Settings → AI → Test connection and save** tests the selected provider before saving provider preferences. For Ollama, NEXA checks the local model list, confirms that the selected model is installed, and sends a generation request. Gemini uses a real generation request. CodeCraft first authenticates against the models endpoint and then sends a short completion request. Invalid keys, unavailable models, and unreachable providers return a failure instead of a false success.

Ollama endpoints are validated to loopback hosts. AI test and chat endpoints have request-rate limits. Image attachments and HTTP JSON requests are size-limited. Conversation history and image retention follow the privacy settings; use **Privacy** settings to disable history where desired. A previously successful test does not guarantee later network availability.
