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

## EAS project and Android build

The repository includes an EAS production workflow at `.eas/workflows/production-builds.yml`. It is a manual Android-only workflow and uses the `production` profile from `eas.json`.

Before the first build:

1. Sign in to the Expo account that will own Cine: `npx eas-cli@latest login`.
2. From the repository root, link or create the EAS project: `npx eas-cli@latest init`.
3. Confirm the generated project ID is saved in `app.json` under `expo.extra.eas.projectId`.
4. In the Expo dashboard, connect the EAS project to this GitHub repository: `sindhaidfoundation-blip/Cine-app`.
5. Validate the workflow: `npx eas-cli@latest workflow:validate .eas/workflows/production-builds.yml --non-interactive`.
6. Start the workflow manually from the Expo dashboard after reviewing the EAS plan and build usage.

A production Android build creates an Android App Bundle (AAB) as configured in `eas.json`; the `preview` profile creates an installable APK for device testing. No build artifact exists until EAS successfully completes a build.

## Important content and monetization notes

The catalogue currently contains sample entries and open-film examples. A title being publicly viewable on another website does not automatically grant Cine permission to redistribute or stream it. Add full-length video sources only after verifying the exact video copy, soundtrack, territory, and commercial streaming rights.

Advertising is not active yet. Add the owner's approved ad network app ID and placement IDs before enabling ads. Rewarded ads must unlock in-app viewing perks only; they must not promise cash or payouts.

## Remaining production work

- Verify and add licensed full-length video sources.
- Connect a secure backend for accounts, persistent favourites, catalogue management, and playback access.
- Add owner-provided ad network IDs and test rewarded-ad unlocks.
- Add age ratings, content notices, and regional availability checks.
- Test the app on real Android devices and build/sign the release with EAS.
