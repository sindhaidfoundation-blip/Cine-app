# Cine AI Creator

Cine AI Creator is an Expo / React Native app and Node.js API for building topic-led video productions with soundtrack/song, captions and optional Facebook Page publishing.

## Repository structure

- `App.js` — mobile app UI, project creation, project list, approval and publish actions.
- `backend/` — REST API, durable local project store, AI worker webhook and authenticated result callback.
- `app.json`, `eas.json` — Expo and EAS build configuration.
- `.github/workflows/ci.yml` — basic CI validation.

## Run the mobile app

1. Install Node.js 20+.
2. From the repository root run `npm install`.
3. Start Expo with `npx expo start`.
4. Scan the QR code with Expo Go, or use `npx expo start --android`.

Set `EXPO_PUBLIC_API_URL` to your deployed backend URL in the Expo build environment before creating projects.

## Run the backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Check `http://localhost:8080/health`. See [backend setup and integration instructions](backend/README.md).

## What is implemented

- Topic-based project creation and configurable language, visual style, duration and music.
- Backend project persistence and status API.
- AI worker webhook contract and authenticated render-result callback.
- Finished video and captions links in the mobile Projects screen.
- Facebook Page video publishing endpoint, guarded by server-side configuration.
- Approval-before-publishing and explicit automatic-publishing modes.
- Expo EAS build profiles and GitHub Actions validation.

## What still needs external setup

This repository does not include paid AI generation credits, API credentials, a deployed worker, cloud media storage or a Meta Page token. To make media generation live, connect a real AI worker to the backend webhook and configure the callback secret. To publish on Facebook, complete Meta OAuth/Page authorization and configure the Page ID/token on the server. Do not commit secrets or put them in the mobile app.

The backend JSON store is for local/single-instance use. Use a managed database and add user authentication, rate limits and restricted CORS before public multi-user production deployment.


## Local-first AI starter (no paid API key)

A Docker Compose stack is included for a local development workflow:
- Node API stores project requests.
- Local worker uses Ollama with `qwen2.5:3b` to create a script, narration, scene storyboard, original lyric draft and social caption.
- Worker posts the generated plan back to the API; the Projects tab displays it.

Start it with Docker Desktop and a machine with enough RAM:

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec ollama ollama pull qwen2.5:3b
```

The first model download can be several GB. Configure the mobile app's `EXPO_PUBLIC_API_URL` to an address reachable from your phone (not localhost when using a physical phone).

**Important:** This local starter generates the written production plan only. It does not yet render video clips, synthesize sung vocals or publish to Facebook automatically. Those steps require a compatible video/audio generation model or hosted provider, GPU/storage capacity, and Meta Page authorization. Facebook publishing remains disabled by default.
