# Cine

Cine is an Android-first, dark-themed movie and documentary discovery app built with Expo and React Native.

## Current starter features

- Dark streaming-style home screen
- Movie and documentary catalogue with search and category filters
- English / Urdu interface toggle
- Favourites saved during the current app session
- Title details and a video-player screen
- Clear placeholders for licensed playback sources and owner-supplied ad IDs

## Run locally

1. Install Node.js LTS.
2. Install dependencies: `npm install`
3. Start Expo: `npx expo start`
4. Install Expo Go on an Android phone and scan the QR code, or press `a` to open an Android emulator.

## Important content and monetization notes

The catalogue currently contains sample entries and open-film examples. A title being publicly viewable on another website does not automatically grant Cine permission to redistribute or stream it. Add full-length video sources only after verifying the exact video copy, soundtrack, territory, and commercial streaming rights.

Advertising is not active yet. Add the owner's approved ad network app ID and placement IDs before enabling ads. Rewarded ads must unlock in-app viewing perks only; they must not promise cash or payouts.

## Next production steps

- Verify and add licensed full-length video sources.
- Connect a secure backend for accounts, favourites, catalogue management, and playback access.
- Add owner-provided ad network IDs and test rewarded-ad unlocks.
- Add age ratings, content notices, and regional availability checks.
- Build and sign the Android APK/AAB with EAS Build after testing.
