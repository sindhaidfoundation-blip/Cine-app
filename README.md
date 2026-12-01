# Cine

Cine is an Android-first, dark-themed movie and documentary discovery app built with Expo and React Native.

## Current app features

- Dark streaming-style home screen
- Movie and documentary catalogue with search and category filters
- English / Urdu interface toggle
- Session-only favourites
- Title details and a video-player screen
- Playback remains disabled for titles without a verified, licensed video source

## Build and validate through GitHub

The repository includes two GitHub Actions workflows:

- **Cine Android CI** runs on pushes and pull requests to `main`. It installs dependencies, validates Expo configuration, and exports the Android JavaScript bundle.
- **Cine Android APK** is a manual workflow that requests an EAS project UUID and builds an installable APK using the `preview` profile.

### One-time GitHub setup

1. In your Expo account, create or open the Cine EAS project. GitHub App connection alone does not create the EAS project ID.
2. In the Expo project settings, copy its EAS project UUID.
3. In this GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**.
4. Create a secret named `EXPO_TOKEN` containing an Expo access token generated from your Expo account. Never put the token in source code or commit it.
5. Open **Actions → Cine Android APK → Run workflow**. Paste the EAS project UUID into the input and start the workflow.

The APK is produced by EAS Build and its link appears in the GitHub Actions run logs / Expo build page when the build finishes. EAS build usage may be billable and is subject to the Expo account's plan and limits. The workflow is manual; it will not start a paid build on every commit.

### EAS project linking

The manual APK workflow writes the supplied project UUID into the runner's temporary copy of `app.json` before invoking EAS. It does not commit your project UUID back to the repository. If you prefer a permanently linked local project, add `expo.extra.eas.projectId` to `app.json` using the same UUID.

## Build profiles

- `preview`: internal-distribution Android APK for device testing.
- `production`: Android App Bundle (AAB), intended for Play Store release.

## Content, rights, and monetization

The catalogue contains sample entries and open-film examples. Public availability on another website does not automatically grant Cine permission to redistribute or stream a title. Add full-length video sources only after verifying the exact video copy, soundtrack, territory, and commercial streaming rights.

Advertising is not active yet. Add the owner's approved ad network app ID and placement IDs before enabling ads. Rewarded ads should unlock in-app viewing perks only and must not promise cash or payouts.

## Remaining production work

- Verify and add licensed full-length video sources.
- Connect a secure backend for accounts, persistent favourites, catalogue management, and playback access.
- Add owner-provided ad network IDs and test rewarded-ad unlocks.
- Add age ratings, content notices, and regional availability checks.
- Test on real Android devices and complete release signing and store compliance.
