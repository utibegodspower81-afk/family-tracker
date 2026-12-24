# FAMILY TRACKER — Phone-Only Android APK Guide

This project automatically builds and publishes a direct-download **`family-tracker.apk`** on GitHub whenever you push to **`main`**—with **zero secrets, zero keystore setup, and no computer required** for your first working build.

Both versions share your existing **Firebase Starter Tier** database (`hardy-axe-j9v0l`). No Cloud Functions or Blaze billing upgrade are needed.

---

## Quick Start (Phone Only — 3 Steps)

### 1. Push to a Public GitHub Repository
Tap the **GitHub** button in AI Studio and push to a **Public** repository so family members can download directly without signing into GitHub.

### 2. Wait for the Automatic Build (~3–5 minutes)
Pushing to **`main`** automatically starts **Actions → Build & Publish Android APK**:
- Uses Bun (matching `bun.lock`) so dependency installs succeed cleanly.
- Strips stray studio screenshots before syncing into Android.
- Builds a pinned **Capacitor 7** Android wrapper (Java 21) with Android 14/15 background location permissions.
- Publishes **`family-tracker.apk`** automatically to your repository's **Latest Release**.

### 3. Share or Wire Your Permanent HTTPS Link
Your permanent direct download link is:

```text
https://github.com/<your-username>/<your-repo>/releases/latest/download/family-tracker.apk
```

Add that URL to **`VITE_ANDROID_APK_URL`** in your web app environment (or send it back in chat and it will be wired in for you), with optional metadata:

```env
VITE_ANDROID_APK_URL="https://github.com/<your-username>/<your-repo>/releases/latest/download/family-tracker.apk"
VITE_ANDROID_APK_VERSION="1.0.0"
VITE_ANDROID_APK_NOTES="Direct Android APK with always-on background location tracking."
```

> **First Build Note:** With zero secrets set, GitHub produces an installable **debug-signed** APK immediately. Use **Email/Password** sign-in (toggle ON in **Firebase Console → Authentication → Sign-in method**). Web and iPhone/iPad users continue using the web app and Safari *Add to Home Screen (PWA)*.

---

## Optional Later Upgrades (Add Secrets Anytime)

In your GitHub repository → **Settings → Secrets and variables → Actions**, you can optionally add:

| Secret | Purpose |
| --- | --- |
| `VITE_GOOGLE_MAPS_API_KEY` | Shows dark Google Maps tiles directly inside the APK (without it, coordinate cards and *Open in Maps* links still work). |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Switches future builds automatically to a **permanent release-signed APK** so updates install cleanly without uninstalling first. You can generate a keystore right from your phone using **GitHub Codespaces** (`Code → Codespaces`). |
| `GOOGLE_SERVICES_JSON` | Base64-encoded Firebase Android config (`com.familytracker.app`) with your SHA-1/SHA-256 fingerprints — unlocks **native Google Sign-In** inside the APK automatically on the next build. |

---

## Family Member Install Steps (Android 10+)
1. Open FAMILY TRACKER in Chrome on Android and tap **Download Android App (.apk)**.
2. Tap the downloaded file and allow installs from your browser when prompted.
3. Open **FAMILY TRACKER**, sign in, turn on **Live Location Sharing**, and allow:
   - **Notifications** (keeps the required Android foreground status notification visible)
   - **Location → Allow all the time**
   - Optional: **Unrestricted battery** on Samsung, Xiaomi, Tecno, or Infinix devices

## iPhone & iPad
Apple does not allow direct `.apk` sideloading. iPhone and iPad members stay on the **web app** and tap Safari's **Share → Add to Home Screen**, using **Keep Screen Awake (Trip Mode)** during active drives.
