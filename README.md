# 8Up — ID Card Print

Turn front and back ID card photos into print-ready **PDF** and **Word (.docx)** sheets: true CR80 cards tiled **2 × 4 on A4** — eight copies per side — with dashed cut guides.

No server required. The static build runs entirely in the browser; the Android app is a native offline shell around it.

---

## What it does

- **Front + back ID card images** → one print sheet per side, 8 cards each (2 columns × 4 rows on A4).
- **True CR80 geometry** — 85.6 × 53.98 mm cells, so cards cut to size fit standard card holders.
- **Dashed cut guides** between rows and columns (3/3 dash, 0.3 mm).
- **Selectable copies** — 1 to 50, for when you need fewer or more than a full sheet.
- **Optional image tools** — auto edge crop, magic enhance (normalise + sharpen), 90° rotation.
- **Crossing watermark** — diagonal text across the card, with presets ("FOR VERIFICATION ONLY", "FOR EDUCATIONAL RECORD ONLY", …) plus custom text, size, opacity and bold.
- **PDF and Word output** — same grid geometry in both, generated client-side with `pdf-lib` and `docx`.

---

## Three ways to run it

| | Where | What it is |
|---|---|---|
| **Static (recommended)** | `static/` | Browser-only Vite + React app. No backend, no database. |
| **Android** | `android/` | Kotlin + Compose WebView shell that bundles the static build. Offline-first. |
| **Full-stack** | `src/` | Next.js 15 app with SQLite jobs, admin panel, user accounts. |

### Static build (browser only)

```bash
cd static
npm install
npm run dev        # http://localhost:5173
npm run build      # typechecks + outputs dist/
npm run preview
```

Everything — image processing (Canvas), watermarking, PDF and DOCX generation — happens on the device. Uploaded images never leave the browser.

Deploy for free on any static host: build `static/`, publish `dist/`.

| Host | Root | Build command | Output |
|---|---|---|---|
| Cloudflare Pages | `static` | `npm run build` | `dist` |
| Netlify | `static` | `npm run build` | `dist` |
| Vercel | `static` | `npm run build` | `dist` |
| GitHub Pages | `static` | `npm run build` | `dist` |

`vite.config.ts` sets `base: './'`, so `dist/` also works from a subpath or a local folder.

### Android app

Native shell (Kotlin + Jetpack Compose + WebView) that ships the static build inside the APK.

- **Offline-first** — the manifest declares **no `INTERNET` permission**.
- **Native file picker** for front/back photos.
- **Native export bridge** — generated PDF/Word files are written to `Android/data/com.hybridstack.eightup/files/exports/` and handed to the system share sheet.

```bash
cd android
./gradlew assembleDebug     # runs the static build and copies it into the APK
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`. See [`android/README.md`](android/README.md) for SDK requirements (JDK 17, Android platform 37, Node 22).

> The current release workflow attaches the **debug** APK. A release build needs a signing config before `assembleRelease` is useful.

### Full-stack (Next.js)

```bash
npm ci
cp .env.example .env.local     # set ADMIN_USERNAME / ADMIN_PASSWORD
npm run dev                    # http://localhost:3000
```

Adds a job database (SQLite via `node:sqlite`), a staff admin panel, user accounts, and a public upload flow. Requires Node 22+.

```bash
npm run typecheck
npm run smoke                  # pipeline self-test (sharp + pdf-lib + docx)
```

Docker: `Dockerfile` builds a Node 22 image exposing port `3000`; `/api/health` is the health check. Mount `/app/data` and `/app/storage` as persistent volumes or a redeploy wipes jobs and settings. Self-hosting notes for Coolify are in [`COOLIFY.md`](COOLIFY.md).

---

## Install on Android via Obtainium

The app is distributed through GitHub Releases, so it can be tracked with [Obtainium](https://github.com/ImranR98/Obtainium).

Paste this into Obtainium's **Add App → Obtainium export** field:

```json
{"apps":[{"id":"com.hybridstack.eightup","url":"https://github.com/HybridStacks/8Up","author":"HybridStacks","name":"8Up"}]}
```

The full Obtainium export config (with default settings) is in `8up.obtainium.json`; package name is `com.hybridstack.eightup`.

---

## How the sheet is laid out

Both PDF and DOCX builders read the same `GridOptions` from `static/src/lib/document/grid.ts`, so the two outputs match exactly.

| | |
|---|---|
| Page | A4, 595.28 × 841.89 pt |
| Cell | CR80, 85.6 × 53.98 mm = 243.015 × 153.010 pt |
| Grid | 2 columns × 4 rows, 8 cards per side |
| Cut guides | vertical at x = 297.64 pt; horizontal at y = 631.42, 420.95, 210.47 pt |
| Guide style | dashed 3/3, 0.85 pt (≈ 0.3 mm) |

Full design notes, API contracts and security notes: [`BLUEPRINT.md`](BLUEPRINT.md).

---

## Project layout

```
static/      Browser-only app (Vite + React) — the main deliverable
android/     Kotlin + Compose WebView shell
src/         Next.js full-stack version (admin panel, SQLite jobs)
public/      Shared icons, manifest, service worker
scripts/     Smoke tests and layout diagnostics
.github/     CI: Android build + release workflow
```

---

## Tech stack

| Layer | Technology |
|---|---|
| Static app | Vite 6, React 19, TypeScript 5.8, Bootstrap 5.3 |
| Image processing | Canvas (client), `sharp` (full-stack) |
| Documents | `pdf-lib`, `docx` |
| Full-stack | Next.js 15, SQLite (`node:sqlite`) |
| Android | Kotlin, Jetpack Compose, WebView |

---

## License

Proprietary — internal use only.
