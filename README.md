# Cine AI Creator

Cine AI Creator is an Expo / React Native app with a Node.js API and an optional local AI worker. It accepts a topic, creates a script/storyboard with a local language model, renders simple scene cards with synthetic narration, and returns an MP4 plus an SRT caption file.

> **Honest capability note:** the included free/local pipeline is a prototype renderer, not a photorealistic text-to-video generator. It does not create natural sung vocals. The Premium AI provider, paid credits/subscriptions, user accounts, payment checkout and production database are **not implemented** in this repository. Do not advertise those as available until a provider, payment account and secure production services have been integrated and tested.

## Repository map

- `App.js` — Expo mobile app: create a project, choose language/style/duration/music, view project status and approve/publish a finished video.
- `backend/src/server.js` — REST API and project store.
- `worker/src/worker.js` — Ollama script generation, FFmpeg scene-card rendering, speech synthesis and SRT generation.
- `docker-compose.yml` — local API + worker + Ollama stack.
- `.env.example` — root Docker Compose configuration template.
- `backend/.env.example` — standalone API configuration template.

## Quick start: free local pipeline

Requirements: Node.js 20+, Docker Desktop with Compose, and enough RAM/disk for the Ollama model (the first model download is several GB).

1. Clone this repository and copy the environment template:

   ```bash
   cp .env.example .env
   ```

2. Edit `.env`. Set `PUBLIC_API_URL` to an address reachable from your phone, for example `http://192.168.1.20:8080` (use your computer's LAN IP, not `localhost`, when using Expo Go on another device). Generate a unique callback secret:

   ```bash
   # Example only; generate your own random secret and keep it private.
   openssl rand -hex 32
   ```

   Put the generated value in `PIPELINE_CALLBACK_SECRET`.

3. Start the API, worker and Ollama:

   ```bash
   docker compose up --build -d
   docker compose exec ollama ollama pull qwen2.5:3b
   ```

4. Check the API and worker:

   ```bash
   curl http://localhost:8080/health
   curl http://localhost:8090/health
   ```

5. Install the mobile dependencies and run Expo:

   ```bash
   npm install
   EXPO_PUBLIC_API_URL=http://YOUR-LAN-IP:8080 npx expo start
   ```

   Replace `YOUR-LAN-IP` with the computer's LAN address. For a distributable build, configure `EXPO_PUBLIC_API_URL` in the EAS build environment and run an EAS build from a connected Expo project.

6. Open the app, create a topic and check the Projects tab. The first AI model run can take several minutes, especially on CPU.

To stop the stack: `docker compose down`. To also remove downloaded models and generated project/media data: `docker compose down -v` (this permanently deletes those Docker volumes).

## Standalone backend

For API-only development:

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

The API health endpoint is `http://localhost:8080/health`. The standalone API does not start the worker; configure `AI_PIPELINE_WEBHOOK_URL` to point to a running worker if you want asynchronous generation.

## AI assistant setup

The mobile Chat tab now supports general chat, writing and coding modes, plus a web-research action. The backend routes chat to OpenAI, Anthropic Claude or local Ollama. Add provider keys from `backend/.env.example` to your backend deployment only; never put secrets in `EXPO_PUBLIC_` variables. Set `DEFAULT_AI_PROVIDER` to `ollama`, `openai` or `anthropic`. OpenAI and Claude need their own API keys and account billing. Web research needs a Tavily API key. Provider selection does not include free paid-model access or a subscription system. Chat is not yet authenticated or stored per-user; keep this service private until authentication, rate limits and user isolation are implemented.

## Current feature status

| Feature | Status |
|---|---|
| Mobile topic/configuration UI | Implemented |
| Project creation and local JSON persistence | Implemented for local/single-instance use |
| Local Ollama script/storyboard generation | Implemented; model download required |
| FFmpeg title-card scene video and synthetic speech | Implemented; not cinematic footage |
| SRT subtitle file | Implemented; one narration cue in current renderer |
| Real AI video clips / premium provider | Not integrated |
| Natural singing / generated soundtrack | Not integrated; current worker uses a simple tone bed |
| User registration, login and per-user isolation | Not implemented |
| Credits, subscriptions and payment processing | Not implemented |
| Meta OAuth / user Page connection | Not implemented; server currently accepts a manually configured Page token |
| Public production deployment and managed database | Not configured |

## Hybrid Free + Premium roadmap

- **Free tier:** keep the local Ollama + FFmpeg pipeline, with sensible queue and usage limits.
- **Premium tier:** integrate a selected text-to-video and speech/music provider behind a server-side adapter; store provider credentials only as server secrets.
- **Credits and payments:** add authenticated users, a transactional credit ledger, payment-provider checkout/webhooks and idempotent usage deductions before enabling paid generations.
- **Production data:** migrate the JSON store to PostgreSQL (or another managed database), add user authentication/authorization, per-user project ownership, rate limits, private media storage and background job retries.
- **Publishing:** implement Meta OAuth and per-user Page authorization before offering public Facebook publishing.

These are engineering requirements, not features currently available. No payment, premium provider, hosting or Meta account is created automatically by this repository.

## Security and deployment warnings

- The current project API has no user authentication or per-user authorization. Treat it as a local development service only; do not expose it to the public internet.
- The JSON project store is not safe for concurrent multi-instance production use.
- Configure a long random `PIPELINE_CALLBACK_SECRET`; never use the sample value.
- Keep `META_PAGE_ACCESS_TOKEN`, provider API keys and all other secrets on the server. Never add them to Expo public environment variables or commit them.
- Set `APP_ORIGIN` to the exact trusted origin(s) in production; do not leave wildcard CORS.
- Use HTTPS, managed database, private object storage, backups, request limits, monitoring and authentication before inviting public users.
- Facebook publishing stays disabled unless `ENABLE_FACEBOOK_PUBLISHING=true` and a valid Page ID/token are configured. This is not a substitute for a proper Meta OAuth flow.

## CI

GitHub Actions runs Expo config validation, Node syntax checks and backend tests on pushes and pull requests to `main`.
