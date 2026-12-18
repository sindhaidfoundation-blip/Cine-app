# Super AI Agent — Gemini setup

The Chat screen now supports Google's Gemini Developer API. The app sends chat requests to the existing backend; the API key must stay on the backend and must never be placed in the Expo app.

## Configure Gemini

1. Create a Gemini API key in Google AI Studio: https://aistudio.google.com/apikey
2. In the backend host's environment/secrets settings, set:
   - `GEMINI_API_KEY` = your key
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
   - `DEFAULT_AI_PROVIDER` = `gemini`
3. Redeploy/restart the backend.
4. Confirm `GET /api/ai/models` reports Gemini as available, then test `POST /api/ai/chat`.

The Gemini API has account/project eligibility and rate limits. A no-cost tier is not guaranteed for every Google account or project. Check the current usage and pricing shown in Google AI Studio before relying on it.

## Important deployment notes

- Do not commit a real API key to GitHub, put it in `.env.example`, or embed it in the Android app.
- The Android app needs `EXPO_PUBLIC_API_URL` set to the public HTTPS URL of the deployed backend at build time.
- The backend in this repository is not deployed by these source changes. A working APK alone will not provide cloud AI until the backend is hosted and configured.
- Basic in-memory throttling is enabled on chat and research: 10 requests per IP per 10 minutes. It resets when the server restarts and is not a security boundary; shared networks may share the same limit.
- There is still no user login or per-user project access control. Anyone who discovers the public API URL can call its endpoints, subject only to the basic AI throttle. Deploy only for your own testing; do not publish the app or use it for customers until proper authentication, authorization, persistent storage, and stronger abuse protection are added.
- The JSON-file project store is suitable only for limited testing. Render's free service filesystem is ephemeral, so project data can disappear on restart/redeploy.
- AI video, music, and narration still require their separate rendering services and credentials. Gemini chat does not enable those media-generation services.
