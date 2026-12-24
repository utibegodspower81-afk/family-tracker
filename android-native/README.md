# FAMILY TRACKER — Direct Android APK Setup Guide

This project is wired to run as **both**:
1. **Web App & PWA** (desktop, Android browser, and iPhone/iPad via Safari → *Add to Home Screen*)
2. **Native Android APK** (Capacitor wrapper with a foreground-service background location tracker, distributed directly over HTTPS—no Google Play Store required)

Both versions share your existing **Firebase Starter Tier** project (`hardy-axe-j9v0l`). No Cloud Functions or Blaze billing upgrade are required.

---

## Why the APK is built in GitHub Actions (not inside this web sandbox)

Compiling a real, signed Android `.apk` requires Java, the Android SDK, Gradle, and a private signing keystore. Those tools are not included in a browser-based web sandbox. Pushing this repo to GitHub lets **GitHub Actions** build the real signed `.apk` for free and host it at a permanent HTTPS link.

---

## One-Time Owner Checklist

### 1. Push this app to GitHub
Sync or push the project to a GitHub repository.

### 2. Generate a private Android signing keystore (on your computer)
Run once locally (keep the keystore file and passwords **private** — never commit them to git):

```bash
keytool -genkey -v -keystore release.keystore -alias familytracker \
  -keyalg RSA -keysize 2048 -validity 10000
```

Print the SHA-1 and SHA-256 fingerprints:

```bash
keytool -list -v -keystore release.keystore -alias familytracker
```

Encode the keystore to Base64 (for GitHub Secrets):
- macOS/Linux: `base64 -i release.keystore | tr -d '\n'`
- Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.keystore"))`

### 3. Register the Android app in Firebase Console (for Google Sign-In)
1. Open **Firebase Console → Project Settings → Your apps → Add app → Android**.
2. Package name: `com.familytracker.app`
3. Paste both your **SHA-1** and **SHA-256** fingerprints from Step 2.
4. Download `google-services.json`, Base64-encode it, and save it as a GitHub Secret (`GOOGLE_SERVICES_JSON`).
*(Email/Password sign-in also works once toggled ON under Authentication → Sign-in method.)*

### 4. Add GitHub Actions Secrets
In your GitHub repository → **Settings → Secrets and variables → Actions**, add:
- `ANDROID_KEYSTORE_BASE64` — Base64 output from `release.keystore`
- `ANDROID_KEYSTORE_PASSWORD` — keystore password
- `ANDROID_KEY_ALIAS` — `familytracker`
- `ANDROID_KEY_PASSWORD` — key password
- `GOOGLE_SERVICES_JSON` — Base64 output from `google-services.json`
- `VITE_GOOGLE_MAPS_API_KEY` — your Google Maps key for the native Live Map

### 5. Tag a release to build & publish `family-tracker.apk`
```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions (`.github/workflows/build-android-apk.yml`) automatically:
- Builds the production web bundle (`dist/`)
- Generates the Capacitor Android project with Android 14/15 background location permissions
- Compiles and signs `family-tracker.apk`
- Attaches `family-tracker.apk` directly to the GitHub Release

Your direct HTTPS download link will be:
```
https://github.com/<your-username>/<your-repo>/releases/latest/download/family-tracker.apk
```

### 6. Activate the Download Android App button in the web app
Set these environment variables in your web app environment and rebuild:

```env
VITE_ANDROID_APK_URL="https://github.com/<your-username>/<your-repo>/releases/latest/download/family-tracker.apk"
VITE_ANDROID_APK_VERSION="1.0.0"
VITE_ANDROID_APK_SIZE="18 MB"
VITE_ANDROID_APK_NOTES="Initial Android release with always-on background location tracking."
```

As soon as `VITE_ANDROID_APK_URL` is set to a valid `https://` URL, the **Download Android App (.apk)** button switches automatically from *Setup pending* to the live one-tap download link.

---

## Family Member Install Steps (Android 10+)
1. Open FAMILY TRACKER in Chrome on Android and tap **Download Android App (.apk)**.
2. Tap the downloaded `.apk` and allow installs from your browser when prompted.
3. Open **FAMILY TRACKER**, sign in, turn on **Live Location Sharing**, and allow:
   - **Notifications** (keeps the required Android foreground status bar indicator visible)
   - **Location → Allow all the time**
   - Optional: **Unrestricted battery** (recommended on Samsung, Xiaomi, Tecno, and Infinix phones so background updates aren't put to sleep)

## What about iPhone & iPad?
Apple does not allow direct `.apk` sideloads. iPhone and iPad members continue using the **web app** and can install it via Safari → **Share → Add to Home Screen**, using **Keep Screen Awake (Trip Mode)** during active drives.
