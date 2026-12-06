# Strength and fitness — Google Play (.aab) & Android (.apk) Packaging Guide

**Package ID:** `com.strengthandfitness.app`  
**Version:** `2.0.1` (`versionCode: 201`)  
**Production Host:** `https://ais-pre-7e2sgssjjkgmcy7cowr4ne-708842245069.europe-west3.run.app`

Strength and fitness uses a **Trusted Web Activity (TWA)** wrapper so **Google Sign-In (Firebase Auth)**, **offline Service Worker caching**, and **full-screen Chrome Custom Tabs** work reliably on Android without WebView OAuth restrictions.

---

## Step 1: Generate the Signed Google Play App Bundle (`.aab`)

### Option A: One-Click Cloud Build via GitHub Actions (Recommended)
1. Push this repository to GitHub.
2. *(Recommended for future Play Store updates)* Save a persistent release keystore in GitHub Repository Secrets:
   - `ANDROID_KEYSTORE_BASE64`: Base64-encoded `.keystore` file (`base64 -w0 strength-fitness-release.keystore`)
   - `KEYSTORE_ALIAS`: `strengthfitness`
   - `KEYSTORE_PASSWORD` & `KEY_PASSWORD`: your keystore passwords
3. Open **GitHub → Actions → Build Google Play AAB & Android APK (Strength and fitness) → Run workflow**.
4. Download:
   - **`Strength-and-fitness-PlayStore-AAB`** (`Strength-and-fitness-PlayStore.aab`) → Upload this to **Google Play Console**.
   - **`Strength-and-fitness-Android-APK`** (`Strength-and-fitness.apk`) → For direct device testing/sideloading.

### Option B: Browser Build via PWABuilder
1. Open [pwabuilder.com](https://www.pwabuilder.com/) and enter:
   `https://ais-pre-7e2sgssjjkgmcy7cowr4ne-708842245069.europe-west3.run.app`
2. Choose **Package for stores → Android → Generate Package** (check `com.strengthandfitness.app`, versionCode `201`) to download `.aab` + `.apk`.

### Option C: Local Build via Bubblewrap CLI
Requires **JDK 17** and **Android SDK**:
```bash
cd android-apk
npm install -g @bubblewrap/cli
npx @bubblewrap/cli build
```
Outputs `android-apk/app-release-bundle.aab` (Google Play) and `android-apk/app-release-signed.apk`.

---

## Step 2: Verify Digital Asset Links (Removes Browser Address Bar)

When **Play App Signing** is enabled in Google Play Console:
1. Upload `Strength-and-fitness-PlayStore.aab` to a **Closed Testing** or **Internal Testing** track first.
2. In Play Console, open **Test and release → Setup → App integrity → App signing** and copy the **SHA-256 certificate fingerprint** of the **App signing key certificate**.
3. Set `ANDROID_SHA256_FINGERPRINTS` in your server environment variables (or add it to `public/.well-known/assetlinks.json`).
4. Verify `https://<your-domain>/.well-known/assetlinks.json` includes that SHA-256 fingerprint under `com.strengthandfitness.app`.

---

## Step 3: Google Play Console Store Listing & Compliance Checklist

- **App Icon (512 × 512 PNG):** `public/pwa-512x512.png`
- **Feature Graphic (1024 × 500 PNG):** `public/play-store-feature.png`
- **Privacy Policy URL:** `<your-domain>/privacy-policy`
- **Account Deletion URL (Data Safety form):** `<your-domain>/delete-account`
- **Support Email:** `support@strengthandfitness.app`
- **App Category:** Health & Fitness
- **Data Safety Disclosures:**
  - Personal info (Name & verified Email via optional Google Sign-In)
  - Health & fitness metrics (Workout logs, calorie/macro targets, bodyweight — optional cloud sync for Coach/Trainee accounts)
  - Approximate/Precise Location (optional GPS during Run Tracker sessions only)
  - Encrypted in transit; self-service account & data deletion available in-app and at `/delete-account`
- **Billing Note for Google Play Distribution:** Ensure any digital subscription purchase flow presented inside the Android Play Store build complies with Google Play's Payments policy for your distribution region (e.g., Google Play Billing Library or Play-compliant external billing programs where eligible).
