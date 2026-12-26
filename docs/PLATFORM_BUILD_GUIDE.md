# Platform Build Guide & Environment Validation

## Inspected Local Toolchain (Windows)
- `node`: Available (`C:/Users/lucky/.gemini/antigravity/bin/node.bat`)
- `npm`: Available (`C:/Users/lucky/.gemini/antigravity/bin/npm.bat`)
- `rustc` / `cargo`: **Not installed** (blocks local Tauri binary compilation)
- `javac` / `gradle` / `adb`: **Not installed** (blocks local Android APK/AAB compilation)
- `xcodebuild`: **Unavailable** (requires macOS + Xcode for iOS and macOS builds)

## Build Commands (when toolchains are provisioned)
- Web Production Build: `npm run build`
- Desktop (Tauri 2): `cd apps/desktop && npx tauri build`
- Mobile (Capacitor): `cd apps/mobile && npx cap sync` followed by Android Studio / Xcode build.
