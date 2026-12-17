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


## Free local rendering setup

This repository includes an optional local Docker stack:
- Ollama + Qwen 2.5 3B create a topic-based script, narration, scene plan, lyric draft and social caption on your own computer.
- FFmpeg renders a 1280x720 MP4 using animated-by-scene text/title cards, local speech synthesis (espeak-ng), and a generated low-volume tone bed.
- A subtitle SRT file is created and both files are served by the API under `/media`.
- Requested durations are mapped to 45 seconds, 2 minutes, 5 minutes, or a 90-second auto default.

### Run locally

Install Docker Desktop, then at the repository root:

```bash
cp .env.example .env
# Edit PUBLIC_API_URL to your computer's LAN address if the phone is on Wi-Fi.
docker compose up --build -d
docker compose exec ollama ollama pull qwen2.5:3b
```

The first model download is several GB and generation can be slow on CPU. Set the Expo app's `EXPO_PUBLIC_API_URL` to the reachable API address and rebuild the app.

### Honest feature limits

This is a no-paid-API prototype, not a photorealistic text-to-video system. It creates designed title-card scenes, synthetic computer narration and a simple generated tone bed; it does **not** generate cinematic footage or natural sung vocals. Urdu/Hindi text and speech quality depends on installed fonts/voices; unsupported voices fall back to English. The lyric draft is text only. Facebook posting remains off until the owner configures Meta Page credentials and authorizes the Page. Public hosting, HTTPS, secure user accounts and production database setup are still required before real multi-user use.
