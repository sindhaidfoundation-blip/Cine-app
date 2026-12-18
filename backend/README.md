# Backend setup

The API uses Node.js 20+, Express and a JSON file for local development.

```bash
cp .env.example .env
npm install
npm run dev
```

Check `GET /health`. Projects are created with `POST /api/projects`, listed with `GET /api/projects`, and read with `GET /api/projects/:id`.

## AI worker callback

Set `AI_PIPELINE_WEBHOOK_URL` to the worker's `/jobs` endpoint and set the same long random `PIPELINE_CALLBACK_SECRET` in the API and worker environments. The API posts a project job to the worker; the worker calls `POST /api/internal/projects/:id/result` with a Bearer token. If `PUBLIC_API_URL` or `API_INTERNAL_URL` is set, the API includes a callback URL in the worker job.

## Important limitations

This API currently has no user authentication, project ownership checks, transactional credits, payment integration or managed database. It is for local/single-user testing only. Do not expose it publicly. Before production, add authentication and authorization, a managed database, per-user quotas, request limits, private media storage and HTTPS. Keep all secrets in the server environment.
