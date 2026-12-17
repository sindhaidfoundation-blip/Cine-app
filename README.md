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
