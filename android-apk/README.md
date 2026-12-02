# Strength and fitness Android APK Packaging Guide

Strength and fitness is configured as a Trusted Web Activity (TWA) Android app (`com.strengthandfitness.app`) so that **Google Sign-In (Firebase Auth)**, **offline Service Worker caching**, and **full-screen Android experience** work without WebView OAuth restrictions.

## Option 1: One-Click Cloud APK via GitHub Actions (No Local Setup)
1. Push this repository to GitHub.
2. Open **Actions → Build Android APK (Strength and fitness) → Run workflow**.
3. Download **`Strength-and-fitness-Android-APK` (`Strength-and-fitness.apk`)** from the workflow artifacts.
4. *(Optional)* Host `Strength-and-fitness.apk` (e.g., GitHub Releases) and set `VITE_ANDROID_APK_URL` in `.env` so the in-app header button downloads the `.apk` directly.

## Option 2: Instant APK via PWABuilder (Browser Only)
1. Open [pwabuilder.com](https://www.pwabuilder.com/) and paste your deployed app URL (`https://ais-pre-7e2sgssjjkgmcy7cowr4ne-708842245069.europe-west3.run.app`).
2. Click **Package for stores → Android → Generate Package** to download a ready-to-install `.apk` + `.aab`.

## Option 3: Local Build via Bubblewrap CLI
Requires **JDK 17** and **Android SDK**:
```bash
cd android-apk
npm install -g @bubblewrap/cli
npx @bubblewrap/cli build
```
The signed package is generated at `android-apk/app-release-signed.apk`.
