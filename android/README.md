# 8Up — Android app

Native Android shell for the 8Up ID Card Print app (Kotlin + Jetpack Compose + WebView).

- **Offline-first**: no `INTERNET` permission. The Vite build from `../static` is bundled into `app/src/main/assets/web`.
- **Native file picker** for choosing the ID card front/back photos (`WebChromeClient.onShowFileChooser`).
- **Native export bridge**: the web app's `triggerDownload()` detects `window.AndroidExport` and hands the generated PDF/Word file to Kotlin, which writes it under `Android/data/com.hybridstack.eightup/files/exports/` and opens the system share sheet.
- **Branded splash + adaptive launcher icon** generated from `public/logo.svg`.

## Requirements

- JDK 17
- Android SDK: platform `android-37.0`, build-tools `36.0.0`
- Node.js 22 (for the web build step)

## Build

```bash
# from repo root
cd android
./gradlew assembleDebug
```

`assembleDebug` automatically runs `npm ci` + `npm run build` in `../static` and copies `static/dist` into `app/src/main/assets/web` (via the `syncWebAssets` task).

Skip the web rebuild if `static/dist` is already fresh:

```bash
./gradlew assembleDebug -PskipWebBuild=true
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`

## Install on a phone

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## CI

`.github/workflows/android.yml` builds the debug APK on every push touching `android/` or `static/` and uploads it as the `8up-debug-apk` artifact.

## Notes

- `local.properties` is machine-specific and git-ignored; CI sets `ANDROID_HOME` via `setup-android`.
- For a Play Store build, add a signing config and build `assembleRelease`.
