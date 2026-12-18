# Super AI Agent API — Cloudflare Workers

This folder contains a card-free-plan-compatible serverless API for the app's Gemini chat and optional Tavily research endpoints.

## Deploy from Termux

1. Create a free Cloudflare account at https://dash.cloudflare.com/sign-up (Workers Free is listed at $0; no credit card is required by Cloudflare's Workers product page).
2. In Termux, from the repository root:
   `cd ~/Cine-app`
   `npx wrangler login`
   `npx wrangler deploy --config cloudflare-worker/wrangler.toml`
3. Add the Gemini key as a Worker secret (never commit it):
   `npx wrangler secret put GEMINI_API_KEY --config cloudflare-worker/wrangler.toml`
   Paste the key only into the Termux prompt.
4. Copy the deployed `https://...workers.dev` URL. Set `EXPO_PUBLIC_API_URL` to that URL in the EAS build environment, then build the Android preview APK.

## Current scope and limitations

- `/api/ai/chat` supports Gemini using a server-side secret.
- `/api/ai/models` reports available providers.
- `/api/ai/research` is optional and requires a separate `TAVILY_API_KEY` Worker secret.
- Project listing returns an empty list. Video rendering/project creation is not included because the existing repository requires a separate rendering webhook/worker; this deployment returns a clear 503 for project creation.
- The in-memory per-IP throttle is best-effort only and may reset between Worker isolates. Do not expose this as a public customer service without real authentication and stronger abuse controls.
- Cloudflare Workers Free has daily request and CPU limits; see https://developers.cloudflare.com/workers/platform/limits/.

The API key stays on the server as a Worker secret and is not bundled in the Android app.
