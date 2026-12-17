# Cine AI backend API

Node.js 20+ service for project creation, status storage, AI-worker callbacks and guarded Facebook Page video publishing.

## Run locally

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Health: `GET /health`

## API

- `POST /api/projects` — create a project and dispatch it to the AI webhook if configured.
- `GET /api/projects` — list projects.
- `GET /api/projects/:id` — get project status and output URLs.
- `POST /api/projects/:id/approve` — approve a finished video.
- `POST /api/projects/:id/publish` — publish a finished, eligible video to the configured Facebook Page.
- `POST /api/internal/projects/:id/result` — authenticated AI worker callback.

## AI provider workflow

Set `AI_PIPELINE_WEBHOOK_URL` to your private worker/automation endpoint. It receives an event `cine.project.created` and the project options. Your worker must:
1. Generate a script and storyboard from the topic.
2. Generate video clips using a video-generation provider.
3. Generate instrumental music or original lyrics and vocals as requested.
4. Render captions and a social caption.
5. Combine the assets and upload the final MP4 to HTTPS object storage.
6. POST the output to the callback URL with `Authorization: Bearer PIPELINE_CALLBACK_SECRET`.

Callback example:

```json
{
  "status": "ready_for_review",
  "videoUrl": "https://your-storage.example/video.mp4",
  "musicUrl": "https://your-storage.example/music.mp3",
  "captionsUrl": "https://your-storage.example/captions.srt",
  "postCaption": "Your generated Facebook caption"
}
```

The backend is provider-neutral: it does not pretend to generate AI media until a real provider worker is connected. Keep all provider credentials in the worker's server-side environment.

## Facebook Page publishing

Configure Meta OAuth/Page authorization, required Page permissions, Page ID, Page access token and Graph API version on the server. Set `ENABLE_FACEBOOK_PUBLISHING=true` only after validating the Page token and permission scope. Never put Meta tokens in the mobile app.

For approval mode, a completed video must be approved then explicitly published. For auto-post mode, set `autoPost=true` and `requireApproval=false`; the worker callback attempts to publish when the finished HTTPS video arrives. Facebook publishing errors are saved as a project status.

## Production notes

The included JSON file store is suitable for local development and a single persistent server instance. For multiple instances or ephemeral hosting, replace it with PostgreSQL or another durable shared database. Restrict `APP_ORIGIN`, use HTTPS, configure rate limiting and add user authentication before public production use.


## Local AI starter using Ollama

At repository root, run `docker compose up --build -d`, then download the model with `docker compose exec ollama ollama pull qwen2.5:3b`. The worker uses this local model to produce a written script, narration, storyboard, lyric draft and social caption, then posts that plan back to the project API.

This is a no-paid-provider starting point, but it is **not a video renderer**: generated video files, sung audio and automatic Facebook publishing still need a video/audio rendering provider or local GPU models, plus Meta Page authorization. See the root README for the current scope.
