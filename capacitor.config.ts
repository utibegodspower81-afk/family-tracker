/**
 * Capacitor configuration for wrapping the FAMILY TRACKER web build (`dist/`)
 * into a native Android APK with foreground-service background location.
 *
 * Used by `.github/workflows/build-android-apk.yml` (and optional local Android Studio builds).
 * The web app and PWA continue building and deploying independently without requiring Capacitor.
 */
const config = {
  appId: 'com.familytracker.app',
  appName: 'FAMILY TRACKER',
  webDir: 'dist',
  backgroundColor: '#070D19',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#070D19',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    BackgroundGeolocation: {
      // Android 14/15 foreground service notification copy
      backgroundTitle: 'FAMILY TRACKER · Sharing Live',
      backgroundMessage: 'Your location is actively shared with your approved family circle.',
    },
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
  },
};

export default config;
