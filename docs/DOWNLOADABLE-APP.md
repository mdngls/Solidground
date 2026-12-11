# Downloadable customer app

Customers get Solid Ground three ways, all from this repo:

1. **PWA install (fastest, no store)** — deploy `apps/web` over HTTPS; users tap
   Install (Android/Chrome) or Share → Add to Home Screen (iOS). Offline shell,
   standalone window, home-screen icon. Live data still needs the API.
2. **Android APK/AAB** — GitHub Actions workflow `android.yml` builds an installable
   debug APK artifact on demand/tag. For Play Store: add signing secrets in repo
   settings (never commit a keystore), build `bundleRelease`, upload the AAB.
3. **iOS** — requires macOS + Xcode + Apple Developer account: `npx cap add ios`,
   open in Xcode, sign, distribute via TestFlight, then App Store. CI for iOS needs
   a macOS runner and signing certificates stored as encrypted secrets.

The native wrappers (Capacitor) reuse the exact web build — one codebase,
three download paths.
