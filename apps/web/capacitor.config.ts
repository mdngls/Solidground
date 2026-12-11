import type { CapacitorConfig } from "@capacitor/cli";
/** Downloadable customer app: same web build wrapped natively.
 *  Android: `npx cap add android` then build APK/AAB (see docs/DOWNLOADABLE-APP.md).
 *  iOS: `npx cap add ios` on macOS with Xcode; distribute via TestFlight/App Store. */
const config: CapacitorConfig = {
  appId: "co.solidground.app",
  appName: "Solid Ground",
  webDir: "dist",
};
export default config;
