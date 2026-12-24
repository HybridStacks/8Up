# Snapgrid — Project Blueprint

**Purpose:** Convert ID card images into print-ready documents (PDF/DOCX) with an 8-up 2×4 CR80 grid on A4.

---

## 0. Scope

This document describes the rebuilt Next.js/TypeScript implementation. All design tokens, layout measurements, and API contracts are original work — no third-party source code is included.

---

## 1. Product Summary

**Snapgrid** converts ID card images into print-ready documents.

Core flow: user uploads front + back ID images → optional auto-crop / enhancement / diagonal crossing-text watermark → server renders **8 copies in a 2×4 grid on A4** → downloads `.docx` and/or `.pdf`.

Two audiences:
- **Public** — anonymous users, no auth, job auto-titled `Public Job — <timestamp>`
- **Admin** — authenticated staff, sidebar shell, named jobs, presets, settings

---

## 2. Tech Stack (Rebuild)

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router) | 15.x |
| Language | TypeScript | 5.8 |
| Runtime | Node.js | 22+ |
| Database | SQLite (node:sqlite) | Built-in |
| CSS | Bootstrap + custom tokens | 5.3 |
| Icons | Bootstrap Icons | 1.11 |
| Image processing | sharp | 0.34 |
| PDF generation | pdf-lib | 1.17 |
| DOCX generation | docx | 9.5 |
| Image crop (client) | Cropper.js | 1.6 |

---

## 3. File Map

```
/
├── public/                 # Static assets
├── src/
│   ├── app/                # App Router pages & API routes
│   │   ├── (public)/       # Public pages (/, /login)
│   │   ├── (admin)/        # Admin pages (dashboard, jobs, settings, users)
│   │   └── api/            # Server endpoints
│   ├── components/         # React components
│   │   ├── admin/          # Admin shell, chrome, forms
│   │   ├── converter/      # Upload, crop, crossing controls
│   │   ├── providers/      # Theme, Toast, Loading contexts
│   │   └── ui/             # Reusable UI primitives
│   ├── lib/                # Server-only utilities
│   │   ├── auth.ts         # Session auth, rate limiting
│   │   ├── config.ts       # Paths, limits, types
│   │   ├── db.ts           # SQLite connection, schema, settings
│   │   ├── generate.ts     # Orchestrates image → PDF/DOCX
│   │   ├── image/
│   │   │   ├── pipeline.ts # Image processing (sharp)
│   │   │   └── detect.ts   # Auto-edge crop detection
│   │   ├── document/       # PDF/DOCX builders + grid geometry
│   │   ├── jobs.ts         # Job CRUD, artifact storage
│   │   ├── password.ts     # scrypt hashing, token generation
│   │   ├── api-helpers.ts  # JSON response helpers
│   │   └── color.ts        # Hex → RGB utilities
│   └── styles/             # Global stylesheets
├── scripts/                # Smoke test, e2e, diagnostics
├── storage/                # Runtime data (jobs, logos, tmp, sqlite)
├── package.json
├── tsconfig.json
└── next.config.ts
```

---

## 4. Design System

### 4.1 Tokens (`src/styles/app.css` + `src/styles/port.css`)

```css
:root {
  --primary: #059669;              /* Teal — distinct brand colour */
  --primary-rgb: 5, 150, 105;
  --sidebar-width: 280px;
  --topbar-height: 64px;
  --footer-height: 72px;
  --font-family: 'Inter', system-ui, -apple-system, sans-serif;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --shadow-sm: 0 1px 2px rgba(0,0,0,.05);
  --shadow-md: 0 4px 12px rgba(0,0,0,.1);
  --shadow-lg: 0 8px 24px rgba(0,0,0,.14);
  --transition: .2s ease-out;
}
```

Light/dark themes are defined under `[data-bs-theme="light"]` and `[data-bs-theme="dark"]`.

### 4.2 Component Primitives

| Component | Purpose |
|---|---|
| `.public-topbar` | Sticky public page header with brand + actions |
| `.public-main` | Centred content column (max 960px) |
| `.sidebar-user` | Admin sidebar avatar + name/role |
| `.controls-row` | Two-column converter layout |
| `.opt-bar` | 4-up option toggles (auto-crop, enhance, crossing, rotate) |
| `.crossing-panel` | Text presets, custom text, bold toggle |
| `.opt-actions` | 3×2 generate/download button grid |

---

## 5. Image Pipeline (`src/lib/image/pipeline.ts`)

1. **Decode** – data URL → Buffer, validate base64 & MIME via magic bytes
2. **Normalise** – EXIF rotate, cap long edge at 3000px, flatten to white, JPEG q92
3. **Auto-crop** (optional) – **NEW**: Canny-like edge detection (Sobel + median thresholds) → largest blob → extract bounding box; falls back to `sharp().trim()`
4. **Enhance** (optional) – normalize, modest saturation + sharpen
5. **Crossing** (optional) – diagonal SVG band + text at −24°, composited at 92% quality

All stages are pure server-side; client only does preview & manual crop.

---

## 6. Document Geometry (`src/lib/document/grid.ts`)

True CR80 card (85.6 × 53.98 mm = 243.015 × 153.010 pt) tiled **2 columns × 4 rows** on A4 (595.28 × 841.89 pt).

| Parameter | Value |
|---|---|
| Cell size | 243.015 × 153.010 pt |
| Origin (top-left of first cell) | 27.311 × 28.731 pt |
| Pitch X / Y | 297.638 / 210.472 pt |
| Vertical cut guide | x = 297.638 (full height) |
| Horizontal cut guides | y = 631.418, 420.945, 210.473 (full width) |
| Guide style | Dashed 3/3, 0.85 pt (≈0.3 mm) |

Both PDF (`pdf-lib`) and DOCX (`docx`) builders consume the same `GridOptions` so output matches exactly.

---

## 7. API Contracts

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/upload` | Public* | Upload images → generate job |
| GET | `/api/download/[id]/[kind]` | Public* | Download `.docx` or `.pdf` |
| GET | `/api/preview/[id]` | Public* | Inline PDF preview |
| GET | `/api/image/[id]/[side]` | Staff | Processed clean image |
| POST | `/api/login` | — | Username/password → session cookie |
| POST | `/api/logout` | Session | Delete session |
| POST | `/api/save-theme` | Session | Persist theme preference |
| GET/POST | `/api/settings` | Admin | Site settings + logo upload |
| GET/POST/PATCH/DELETE | `/api/users` | Admin | User management |
| DELETE | `/api/jobs/[id]` | Admin | Delete job + artifacts |

*Public uploads controlled by `allow_public_uploads` setting.

---

## 8. Security Notes (Rebuild)

- Opaque session tokens (UUID + 16 random bytes) stored in SQLite, 7-day TTL
- scrypt (N=16384, r=8, p=1) with `timingSafeEqual` verification
- httpOnly / SameSite=Lax / Secure cookies (configurable for local HTTP)
- Login rate limiting (8 req / 10 min per IP, in-memory)
- Server-side MIME sniffing (magic bytes) — never trust client `Content-Type`
- Path-traversal guards on all artifact reads (`isSafePublicId`)
- Uncapped anonymous uploads mitigated by per-image 12 MB + total 30 MB limits
- CSP-style headers via `next.config.ts`
- Default admin **not seeded with known credentials** — must set `ADMIN_USERNAME`/`ADMIN_PASSWORD` before first boot

---

## 9. Development

```bash
npm ci                # install deps
npm run dev           # dev server (http://localhost:3000)
npm run typecheck     # strict TS check
npm run smoke         # pipeline self-test (sharp + pdf-lib + docx)
# npm run build && npm start  # production
```

Environment (copy `.env.example` → `.env.local`):

```
ADMIN_USERNAME=your_admin
ADMIN_PASSWORD=strong_password
# SESSION_COOKIE_SECURE=0   # only for local HTTP smoke tests
# STORAGE_DIR=./storage
# DATABASE_PATH=./data/idmatrix.db
```

---

## 10. Extension Points

| To change | Edit |
|---|---|
| Brand colour | `config.ts` default or Settings UI → `brand_color` |
| Crossing presets | Settings UI → `crossing_presets` (one per line) |
| Watermark geometry | `src/lib/image/pipeline.ts` → `crossingSvg()` |
| Grid layout | `src/lib/document/grid.ts` → `DEFAULT_GRID` |
| Upload limits | `src/lib/config.ts` → `LIMITS` |
| Job retention | `src/lib/config.ts` → `LIMITS.maxJobsPerUser` |

---

## 11. Known Limitations

- Auto-edge crop works best on flat-background scans; textured backgrounds may fall back to simple trim
- In-process login rate limit resets on deploy (single-instance design)
- No async job queue — generation blocks the upload request
- Docker image requires Node 22+ for `node:sqlite`

---

## 12. License

Proprietary — internal use only.