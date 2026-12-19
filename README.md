# Super AI Agent

Super AI Agent is an Expo / React Native creative studio with a Node.js API and background media worker. It combines local Ollama script/storyboard planning with hosted media generation:

- **Realistic video clips:** fal.ai model adapter, configured by default for Google's Veo 3.1 text-to-video endpoint. Each storyboard scene is generated as an actual MP4 clip and assembled with FFmpeg.
- **Original music and songs:** ElevenLabs Music API creates instrumental scores or original vocal-song generations guided by the script's original lyrics and music direction.
- **Natural AI narration:** ElevenLabs multilingual text-to-speech, with a configurable voice ID and voice model.
- **Captions:** scene-level SRT captions.
- **AI assistant:** OpenAI, Anthropic Claude and local Ollama chat, writing, coding and research modes.
- **Projects:** local JSON project storage, review flow and optional manually configured Facebook Page publishing.

## Important provider and billing requirements

Media generation is not a free local feature. You must create and fund accounts with fal.ai and ElevenLabs, then configure their server-side API credentials. The default Veo 3.1 endpoint is billed by generated video second; fal's published pricing is currently about **$0.20 per second for 720p/1080p without generated audio** (verify current pricing before use). A multi-scene video can therefore cost real money. ElevenLabs music and speech are also subject to your plan/credits. No generation can be run from this repository until valid keys, a voice ID, billing and provider permissions are configured.

This integration does not grant API access, purchase credits, guarantee generation, or deploy the service. Provider safety filters, account limits, model availability, output duration and costs apply. The default Veo model produces short clips (up to about 8 seconds per clip); longer productions require multiple clips and substantial additional spend. Generated videos carry provider/model provenance and may include provider watermarking.

## Repository map

- `App.js` — Expo mobile app.
- `backend/src/server.js` — REST API and project store.
- `worker/src/worker.js` — Ollama planning, fal video jobs, ElevenLabs music/voice, FFmpeg assembly and captions.
- `docker-compose.yml` — API + worker + Ollama stack.
- `.env.example` — local Docker Compose environment template.

## Quick start

Requirements: Node.js 20+, Docker Desktop with Compose, Expo tooling, and provider accounts with active API access.

1. Clone the repository and copy the environment template:

   ```bash
   cp .env.example .env
   ```

2. Configure at minimum:
   - `PIPELINE_CALLBACK_SECRET`: replace with a long random secret used to authenticate worker callbacks.
   - `AI_PIPELINE_WEBHOOK_SECRET`: set a separate long random secret used to authenticate API-to-worker job submissions.
   - `PUBLIC_API_URL`: public HTTPS API URL (or LAN URL for local Expo testing).
   - `FAL_KEY`: fal.ai API key with model request submit/read permissions.
   - `ELEVENLABS_API_KEY`: ElevenLabs API key with Music and Text-to-Speech access.
   - `ELEVENLABS_VOICE_ID`: a voice ID available to your ElevenLabs account.

   Optional model settings: `FAL_VIDEO_MODEL` (default `fal-ai/veo3.1`), `FAL_VIDEO_RESOLUTION` (default `720p`), `ELEVENLABS_TTS_MODEL` (default `eleven_multilingual_v2`), `ELEVENLABS_MUSIC_MODEL` (default `music_v2_5`) and `ELEVENLABS_MUSIC_LENGTH_MS` (default 90000; maximum 600000).

3. Start services (local Docker Compose):

   ```bash
   docker compose up --build -d
   ```

   The worker automatically waits for Ollama and downloads the configured local model if missing. The API and worker must receive the same `AI_PIPELINE_WEBHOOK_SECRET`; the worker rejects unauthenticated job requests. The worker verifies the final MP4 with ffprobe and only reports success when the file contains both audio and video streams and has the requested runtime. Long narration is split into provider-safe chunks and reassembled before muxing. It does not need a manual model pull.

4. Check health:

   ```bash
   curl http://localhost:8080/health
   curl http://localhost:8090/health
   ```

   Worker health reports whether fal video, ElevenLabs music and advanced voice credentials are present. It does not validate account balance or run a paid generation.

5. Install mobile dependencies and start Expo:

   ```bash
   npm install
   EXPO_PUBLIC_API_URL=http://YOUR-LAN-IP:8080 npx expo start
   ```

   Use your computer's LAN IP when testing on a phone. For production, set the Expo build environment to your HTTPS API URL.

6. Create a project in the app and follow its status in Projects. The first script generation and media jobs may take several minutes. Each generated video scene is a paid provider request.

To stop services: `docker compose down`. To also delete generated media, project data and Ollama models: `docker compose down -v`.

## AI assistant setup

The Chat tab supports general chat, writing, coding and web research. Configure `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and/or `TAVILY_API_KEY` in the API environment as needed. Local Ollama is the default assistant provider. Never put provider keys in `EXPO_PUBLIC_*` variables or commit secrets.

## Media generation behavior

1. Ollama creates the script, scene prompts, narration text, original lyrics and music direction.
2. Each scene prompt is sent to the configured fal text-to-video model through fal's asynchronous queue API. The worker polls until the job completes and downloads the resulting MP4.
3. FFmpeg concatenates generated clips into a single video.
4. ElevenLabs generates multilingual narration from the script and original music / song audio from the music direction and lyrics.
5. FFmpeg mixes narration and music into the final MP4; the app exposes the final video, soundtrack/song and SRT captions.

The current worker requires all three media settings (`FAL_KEY`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`) before accepting a project job. It fails clearly rather than silently substituting animated title cards, synthetic beeps or low-quality system speech. The soundtrack file is separately accessible from the project card.

## Feature and production status

| Feature | Status |
|---|---|
| Real AI-generated video clips | Provider integration implemented; requires fal account/key, credits and live end-to-end validation |
| Original instrumental music / vocal song | ElevenLabs Music integration implemented; requires account/credits and live validation |
| Natural multilingual narration | ElevenLabs TTS integration implemented; requires voice ID/account and live validation |
| Scene-level SRT captions | Implemented |
| Local script and storyboard planning | Implemented with Ollama |
| AI chat / writing / coding / research | Implemented with provider configuration |
| User registration and per-user project isolation | Not implemented |
| Credits, subscription plans and payment checkout | Not implemented |
| Production database and private object storage | Not implemented |
| Meta OAuth and per-user Facebook Page connection | Not implemented; current publishing uses a manually configured Page token |

## Security and deployment warnings

- The current project API has no user authentication or per-user authorization. Do not expose it publicly until authentication, ownership checks and rate limits are implemented.
- The JSON project store is intended for local/single-instance use, not concurrent production workloads.
- Use a long random `PIPELINE_CALLBACK_SECRET`; never use the sample value.
- Keep `FAL_KEY`, `ELEVENLABS_API_KEY`, `META_PAGE_ACCESS_TOKEN` and all provider credentials server-side.
- Configure exact trusted origins in `APP_ORIGIN`, use HTTPS, managed database, private media storage, backups, monitoring and request limits.
- Facebook publishing stays disabled unless explicitly enabled with valid server credentials. A manual Page token is not a substitute for Meta OAuth.

## CI and testing

GitHub Actions runs Expo configuration validation, Node syntax checks and backend tests. CI does not call paid fal.ai or ElevenLabs endpoints and cannot prove real generation works. A real paid test is still required after configuring provider keys and a persistent shared `/media` volume. Before public launch, run one short paid end-to-end test per provider, inspect output quality, validate media duration and audio sync, and verify current provider costs and terms.


## Commercial resale readiness (honest status)

The mobile app is branded as **Super AI Agent**. This repository is not yet ready for public resale or production customer accounts. Before accepting customers or payments, implement and independently test: (1) authentication and per-customer project ownership, (2) a production database and private media storage, (3) rate limits, abuse controls and secure account recovery, (4) customer billing/credits and clear provider-cost disclosure, (5) privacy policy, terms, deletion/export workflow and support contact, (6) production monitoring, backups and incident response, and (7) Android release signing, store listing and end-to-end video-rendering tests. The current media pipeline depends on paid fal.ai and ElevenLabs services; do not advertise unlimited free AI video generation. No customer data or payment flow should be enabled until the security work is complete.
