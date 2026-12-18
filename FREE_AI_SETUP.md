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
- The current JSON-file project store is suitable only for limited testing; use a persistent database and add user authentication, request limits, and abuse protection before public production deployment.
- AI video, music, and narration still require their separate rendering services and credentials. Gemini chat does not enable those media-generation services.
