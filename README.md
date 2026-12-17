# Cine AI Creator

Expo / React Native mobile app for an AI-assisted video production workflow.

## Included in this first build

- Topic-first creation flow
- Auto language selection option plus manual language choices
- Visual direction: realistic, cinematic, documentary, animation
- Flexible duration presets
- Background music, full AI song, or both
- Caption generation toggle
- Facebook publishing and approval settings
- Projects and settings screens
- Dark mobile-first interface

## Run the mobile app

1. Install Node.js (LTS).
2. Install dependencies: `npm install`
3. Start Expo: `npx expo start`
4. Scan the QR code with Expo Go, or run `npx expo start --android`.

## Important: connect the AI services

This repository contains the mobile application interface and its integration contract. Actual AI video, music/vocal, caption, storage and Facebook publishing require provider accounts and a secure backend. Those services are not included or activated by the mobile UI alone.

Before enabling generation:
- Deploy a backend API with `POST /api/projects`.
- Set the API URL in `App.js` (`API_URL`).
- Connect an AI video provider, an audio/music and voice provider, and a caption/transcription service in the backend.
- Store provider API keys as server environment variables only. Never put secrets in the app.
- Add secure media storage and job-status polling so long renders can finish in the background.

Before Facebook publishing:
- Create a Meta developer app and configure Facebook Login / Page authorization.
- Request and obtain the permissions required for the Page publishing workflow.
- Store Page tokens securely on the backend.
- Keep approval required by default; only publish automatically when the Page owner has explicitly enabled it.

## Current status

The mobile workflow UI is implemented. The app will show a setup message until `API_URL` is configured. AI rendering and live Facebook posting are not yet operational until the backend and provider credentials are connected and tested.
