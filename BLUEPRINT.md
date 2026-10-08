# Snapgrid — Complete Blueprint

**Target:** https://idmatrix.apps.gcsmultan.edu.pk
**Captured:** 2026-09-29
**Recovered artifacts:** `mirror/`

---

## 0. Recovery Report — what is and isn't obtainable

| Item | Status |
|---|---|
| `index.php` (public page, rendered) | ✅ Full source, 23,679 B |
| `login.php` (rendered) | ✅ Full source, 4,461 B |
| `assets/css/app.css` | ✅ Byte-exact, 18,232 B |
| `assets/js/app.js` | ✅ Byte-exact, 5,818 B |
| Admin pages (`dashboard.php`, `settings.php`, `logout.php`) | ⛔ Session-gated — HTTP 3xx redirect to login. Not retrieved. |
| `api/*.php` server source | ⛔ PHP executes server-side; source is never emitted over HTTP. **Not retrievable by any means.** |
| `uploads/` | ⛔ HTTP 403 — directory exists, listing denied |
| Unknown paths (`/admin`, `/robots.txt`) | ⚠️ 200 + index.php body → **server has a catch-all rewrite to `index.php`** |

**Important:** the four files above are the *complete* recoverable client-side codebase — the app ships no bundler, no framework, no hashed asset pipeline. All other logic lives in PHP that is executed, not served.

Everything in §7–§10 is **inferred** from observable behavior (DOM structure, request payloads, response schemas, CSS class inventory) and is marked as such.

---

## 1. Product Summary

**Snapgrid** converts ID card images into print-ready documents.

Core flow: user uploads front + back ID images → optional auto-crop / enhancement / diagonal crossing-text watermark → server renders **8 copies in a 4×2 grid on A4** → downloads `.docx` and/or `.pdf`.

Two audiences:
- **Public** — anonymous users, `index.php`, no auth, job auto-titled `Public Job — <timestamp>`
- **Admin** — authenticated staff, sidebar shell, named jobs, presets, settings

---

## 2. Tech Stack (exact, from CDN URLs in source)

| Layer | Technology | Version |
|---|---|---|
| Server | PHP | ≥ 7.x (procedural + jQuery `$.post` style) |
| CSS framework | Bootstrap | 5.3.3 |
| Icons | Bootstrap Icons | 1.11.3 |
| Font | Inter (Google Fonts) | 300–800 |
| JS core | jQuery | 3.7.1 |
| JS bundle | Bootstrap Bundle | 5.3.3 |
| Image crop | Cropper.js + jQuery-Cropper | 1.6.2 / 1.0.1 |
| Theme | Bootstrap `data-bs-theme` + CSS custom properties | — |

**No build step, no npm, no framework.** Plain server-rendered PHP + progressive enhancement. Files are cache-busted with `?v=<unix_ts>`:
- `assets/css/app.css?v=1785937601`
- `assets/js/app.js?v=1778229296`

---

## 3. File Map

```
/
├── index.php                  PUBLIC  — converter UI (theme-light default)
├── login.php                  PUBLIC  — auth form (theme-dark default)
├── dashboard.php              AUTH    — admin landing (inferred)
├── settings.php               AUTH    — theme/brand/presets (inferred)
├── logout.php                 AUTH    — session teardown (inferred)
├── assets/
│   ├── css/app.css            shared master stylesheet (894 lines)
│   └── js/app.js              shared behaviour (137 lines)
├── api/
│   ├── login.php              POST {username,password} -> {success,message}
│   ├── upload_images.php      POST JSON -> {success,message,docx_url,pdf_url,pdf_preview_url}
│   └── save_theme.php         POST {theme_mode} — persists preference
└── uploads/                   HTTP 403 — generated job artifacts + brand logo
```

`app.css` also styles classes **absent from both public pages** — proof of the admin shell's design system (see §4).

---

## 4. Design System

### 4.1 Tokens (`app.css` :root)

```css
--primary:         #4f46e5;   --primary-rgb: 79,70,229;
--sidebar-width:   260px;     --topbar-height: 60px;   --footer-height: 66px;
--font-family:     'Inter', system-ui, -apple-system, sans-serif;
--radius-sm:       8px;       --radius-md:  12px;      --radius-lg: 16px;
--shadow-sm:       0 1px 3px rgba(0,0,0,.08);
--shadow-md:       0 4px 16px rgba(0,0,0,.1);
--shadow-lg:       0 8px 32px rgba(0,0,0,.12);
--transition:      .25s cubic-bezier(.4,0,.2,1);
```

### 4.2 Theme tokens

| Token | Light | Dark |
|---|---|---|
| `--bg-body` | `#f0f2f5` | `#0f1117` |
| `--bg-card` | `#ffffff` | `#1a1d2e` |
| `--bg-sidebar` | `#ffffff` | `#141621` |
| `--bg-topbar` | `rgba(255,255,255,.85)` | `rgba(20,22,33,.9)` |
| `--text-primary` | `#1a1a2e` | `#e2e8f0` |
| `--text-secondary` | `#64748b` | `#94a3b8` |
| `--border-color` | `#e2e8f0` | `#2a2d3e` |
| `--hover-bg` | `rgba(primary,.06)` | `rgba(primary,.12)` |

**Runtime override:** each page re-declares `--primary` in an inline `<style>` block — `index.php` uses `#2563eb` (blue), overriding the stylesheet's `#4f46e5` (indigo). This is how admin theming recolors the whole UI without touching `app.css`. **The `--primary` override is the single most important extension point in the codebase.**

### 4.3 Component inventory

| Component | Class | Notes |
|---|---|---|
| Admin shell | `.top-navbar`, `.sidebar`, `.sidebar-overlay`, `.main-content`, `.content-wrapper`, `.app-footer` | Fixed navbar + fixed sidebar; content offset by `--sidebar-width` / `--topbar-height` |
| Nav item | `.nav-link-item` + `.nav-section-title` | Active state = gradient bg + 3px left indicator via `::before` |
| Page header | `.page-header`, `.page-subtitle` | Icon + title + actions row |
| Stat card | `.stat-card`, `.stat-icon.{purple,green,blue,orange}`, `.stat-info` | Decorative circle via `::after`; hover `translateY(-3px)` |
| Card | `.card`, `.card-header`, `.card-body` | Hover elevates shadow |
| Table | `.table` | Uppercase 0.75rem thead, 2px header rule, row hover tint |
| Button | `.btn-primary`, `.btn-outline-primary` | Hover `translateY(-1px)` + `brightness(1.1)` |
| Form | `.form-control`, `.form-select`, `.form-label` | Focus ring `0 0 0 3px rgba(primary,.15)` |
| Drop zone | `.drop-zone`, `.drag-over` | 2px dashed border, scales 1.01 on drag |
| Image preview | `.image-preview-card` | Checkerboard transparency backdrop (theme-aware) |
| Crossing preview | `.crossing-preview` | See §6.3 |
| Quick action | `.quick-action-card`, `.quick-action-icon` | |
| Color swatch | `.color-swatch`, `.active` | Theme/brand picker |
| Login | `.login-wrapper`, `.login-card` | Fixed dark gradient + 2 radial glows (`::before`/`::after`), glassmorphism card |
| Badge | `.badge` | 6px radius, 0.75rem |
| Overlay | `.loading-overlay.show`, `.spinner-wrap` | `inset:0`, `blur(4px)`, z 9999 |
| Toast | `.toast` | 4px left border color-coded by type |
| Animation | `.animate-in`, `.animate-delay-{1..4}` | `fadeInUp` .4s ease-out |

### 4.4 Responsive breakpoints

| Breakpoint | Behavior |
|---|---|
| `≥ 992px` | Sidebar permanently visible; hamburger hidden; navbar brand pinned to `--sidebar-width - 32px` so actions align with content |
| `≤ 991.98px` | Sidebar `translateX(-100%)`, slides in via `.show`; sibling `.sidebar-overlay` (z 1025) dims page; content/footer margin-left → 0 |
| `≤ 767.98px` | Content padding 16px; page h1 1.3rem; stat-card padding 16px; stat number 1.3rem |

### 4.5 Z-index scale

```
sidebar-overlay 1025 → sidebar 1030 → top-navbar 1040 → loading-overlay 9999
```

---

## 5. `app.js` — Shared Behaviour Module

Plain global functions (no IIFE, no module system). Loaded after jQuery + Bootstrap.

| Function | Responsibility |
|---|---|
| `applyTheme(mode)` | Sets `html[data-bs-theme]` + `body.theme-{mode}` + swaps `#themeIcon` glyph |
| `$('#themeToggleBtn')` | Flips theme, then `POST api/save_theme.php {theme_mode}` — server-persisted |
| `$('#sidebarToggle')` / `$('#sidebarOverlay')` | Mobile sidebar open/close |
| `$('#fullscreenBtn')` | `requestFullscreen()` / `exitFullscreen()` |
| `$('.animate-in').each` | Staggers `animation-delay` by `i * 0.08s` |
| `showToast(message, type)` | Builds a Bootstrap toast, appends to `#toastContainer`, auto-removes on `hidden.bs.toast`, 4000 ms delay |
| `showLoading(text)` / `hideLoading()` | Toggle `.show` on `#loadingOverlay` |
| `initDropZone(zoneSel, inputSel, cb)` | Click→open picker, dragover highlight, drop→assign `input.files`, change→callback |

**Toast colour contract:** `success #22c55e` · `danger #ef4444` · `warning #f59e0b` · `info #3b82f6`, matched icon → `bi-check-circle-fill` / `bi-exclamation-triangle-fill` / `bi-exclamation-circle-fill` / `bi-info-circle-fill`.

`app.js` references `#sidebar`, `#sidebarOverlay`, `#fullscreenBtn`, `#themeToggleBtn`, `#themeIcon` — **none exist on `index.php`**, which carries its own inline equivalents (`.public-topbar`, `#publicThemeToggle`). Confirms two distinct shells sharing one stylesheet.

---

## 6. `index.php` — Public Converter (full anatomy)

### 6.1 Structure

```
.public-topbar (sticky, 60px)
  .brand → <i bi-grid-3x3-gap-fill> + .brand-name (gradient text clip)
  .nav-actions → #publicThemeToggle (#publicThemeIcon) | <a href="login.php">Admin</a>
.public-main (max-width 960px)
  .public-hero — h1 <i bi-printer-fill> ID Card Converter + subtitle
  form#publicJobForm
    .row g-4 → 2 × .col-md-6  (Front Side / Back Side cards, .animate-delay-2/3)
    .card "Processing Options" (.animate-delay-4)
    .d-flex gap-3 → #btnDocx | #btnPdf | #btnBoth
    #resultSection (.d-none) → #resultLinks
.public-footer
#cropperModal (bootstrap modal)
#toastContainer
#loadingOverlay
```

Note the brand logo branch: `<img class="brand-logo">` when an admin-set logo exists, else the `bi-grid-3x3-gap-fill` icon. Both are in the source; the icon is what renders today.

### 6.2 Client state & image pipeline

```js
imageData = { front: null, back: null };   // base64 data URLs
currentCropSide = null;
cropper = null;                            // Cropper.js instance
```

| Operation | Mechanism |
|---|---|
| Upload | `FileReader.readAsDataURL` → `imageData[side] = dataURL`; hides drop zone, shows `.image-preview-card` |
| Remove | Nulls `imageData[side]`, restores drop zone, clears `input.val()` |
| Rotate (preview) | Offscreen canvas: swap w/h, `translate(center)` + `rotate(90°)` + `drawImage(-w/2,-h/2)`, high-quality smoothing → JPEG q1.0 |
| Crop | `#cropperModal` → `new Cropper(img, {aspectRatio: NaN, viewMode: 1, responsive: true})`; modal-footer has ±90° rotate; Apply → `getCroppedCanvas({maxWidth:3000, maxHeight:3000})` → JPEG q1.0 |
| Guard | `file.type.startsWith('image/')` else danger toast |

Crossing state helpers (inline):
- `selectedCrossingText()` — returns `''` unless `#chkCrossing` checked; branches on `__custom__`
- `updateCrossingControls()` — enables/disables preset select, reveals custom input + `.crossing-adjustments`, drives `.crossing-preview.show`
- `updateCrossingAppearance()` — writes `--crossing-scale` (size/100) and `--crossing-opacity` (opacity/100) onto `.crossing-preview`, toggles `.bold`

Wired to `change` on `#chkCrossing`/`#crossingPreset`, `input` on `#customCrossingText`, `input change` on the three sliders/checkbox.

### 6.3 Crossing watermark spec

CSS (`app.css:590-627`):

```css
.crossing-preview { position:absolute; inset:0 0 auto; height:200px;
                     overflow:hidden; pointer-events:none; z-index:2; }
.crossing-preview span {
    position:absolute; top:50%; left:50%; width:115%;
    padding:3px 8px;
    border-top/bottom: 2px solid rgba(0,0,0,var(--crossing-opacity,.7));
    color: rgba(0,0,0,var(--crossing-opacity,.7));
    font-size: clamp(.55rem,1.7vw,.75rem); letter-spacing:.035em;
    text-transform:uppercase; white-space:nowrap;
    transform: translate(-50%,-50%) rotate(-24deg) scale(var(--crossing-scale,1.4));
}
.crossing-preview.bold span { font-weight:700; }
```

A single **−24° diagonal band** with rules top and bottom, drawn over the image centre, clipped by the 200 px preview height. Slider bounds: size `60–200` step 10 (default **140**), opacity `10–100` step 5 (default **70**).

**Presets** (server-rendered `<option>` list, overridable from admin settings):
`FOR VERIFICATION ONLY` · `FOR EDUCATIONAL RECORD ONLY` · `FOR GOVERNMENT RECORD ONLY` · `FOR SALE/PURCHASE OF ELECTRONICS ONLY` · `FOR BANKING PURPOSE ONLY` · `FOR SIM REGISTRATION ONLY` · `FOR OFFICE RECORD ONLY` · `__custom__`

Copy states crossing applies **only to generated Word/PDF — "uploads stay clean."**

### 6.4 Generate request

Client guard: require ≥1 image, else warning toast. Title auto-generated `'Public Job — ' + new Date().toLocaleString()`.

```jsonc
POST api/upload_images.php
Content-Type: application/json

{
  "job_title":       "Public Job — 9/29/2026, 10:15:00 AM",
  "front_image":     "data:image/jpeg;base64,...",   // nullable
  "back_image":      "data:image/jpeg;base64,...",   // nullable
  "generate":        "docx" | "pdf" | "both",
  "auto_crop":       true|false,
  "enhance":         true|false,
  "crossing_enabled":true|false,
  "crossing_text":   "",
  "crossing_size":   140,        // 60–200
  "crossing_opacity":70,        // 10–100
  "crossing_bold":   true|false
}
```

Validation order (client-side): if crossing enabled but text empty → hide loading, warn, focus preset-or-custom input.

Response shape:

```jsonc
{ "success": true,  "message": "...", "docx_url": "...", "pdf_url": "...",
  "pdf_preview_url": "..." }
```

Failure: `{ "success": false, "message": "..." }` → danger toast. HTTP failure → generic `"Server error."`

Non-POST to the endpoint returns **`{"success":false,"message":"Invalid request."}`** (verified live, 46 B).

Result links rendered: Download Word (`download` attr) · Download PDF · PDF Preview (`target=_blank`, `rel=noopener`).

### 6.5 Login

`POST api/login.php {username,password}` → `{success,message}`. Success → `window.location.href = 'dashboard.php'`. Inline button spinner + `#loginError` alert. A commented-out block reveals default creds `admin`/`admin123` — **that comment is in the live source**; treat as a finding, and rotate credentials on any deployment that inherited it.

---

## 7. Inferred Backend Architecture

> Derived from request/response contracts and HTML branch structure. Not source-verified.

```
Front controller (each page self-bootstraps)
  └── requires: config.php → db.php (PDO) → auth.php (session guard) → settings.php
      ├── pages/*.php          thin views, inline <script> per page
      ├── api/*.php            thin JSON endpoints, same includes
      └── lib/
          ├── ImageProcessor   GD or Imagick: autocrop, enhance, rotate, watermark
          ├── DocxBuilder      4×2 grid → .docx
          ├── PdfBuilder       grid → .pdf (DOMPDF/TCPDF/mPDF)
          └── JobRepository    CRUD over jobs
```

Session model: PHP session + `$_SESSION['user_id']`; theme stored server-side (`api/save_theme.php` proves a users/settings column, not localStorage).

---

## 8. Inferred Data Model

```
users      id, username, password_hash, role, theme_mode, created_at
settings   id, key, value                 -- site_title, logo, brand_color,
                                             crossing presets, footer text
jobs       id, user_id?, job_title, created_at, status,
           front_image, back_image,
           auto_crop, enhance,
           crossing_enabled, crossing_text, crossing_size, crossing_opacity, crossing_bold,
           docx_path, pdf_path
```

Notes: `job_title` is client-supplied; `user_id` nullable (public jobs); crossing preset list and footer text come from `settings` (both are server-rendered `<option>`s and a templated string).

---

## 9. Document Generation Pipeline (4×2 A4)

1. Decode base64 data URL → validate MIME → rasterise to file
2. Optional **auto-crop** — scan for uniform border pixels, trim to content bbox
3. Optional **enhance** — contrast + sharpen (CamScanner-like)
4. Normalise both faces to the ID-card aspect ratio (CR80 ≈ 85.60 × 53.98 mm, 1.586:1)
5. Optional **crossing** — rotate −24°, composite band + text at chosen scale/opacity/bold
6. Tile: **4 columns × 2 rows = 8 copies**, centred on A4 (210 × 297 mm) with margins and inter-cell gutter
7. Emit `.docx` (PHPWord) and/or `.pdf` (DOMPDF/TCPDF), plus an HTML preview for `pdf_preview_url`
8. Write artifacts under `uploads/` (403-locked), record paths on the job

Because front and back are separate documents, a full set is typically **2 sheets of 8** (front sheet + back sheet).

---

## 10. Extension Points

| To change | Edit |
|---|---|
| Brand colour | The inline `:root{--primary:...}` block on each page |
| Crossing presets | Settings table rendered into `#crossingPreset` |
| Watermark geometry | `.crossing-preview span` `transform` / `border-*` in `app.css:604` |
| Grid layout | Builder constants in `lib/DocxBuilder` / `lib/PdfBuilder` |
| Upload guard | Client: `previewImage()` MIME check · Server: `api/upload_images.php` |
| Shell navigation | `.sidebar` `.nav-section-title` + `.nav-link-item` markup |
| Cache busting | `?v=` query on `app.css` / `app.js` tags |

---

## 11. Findings

| # | Severity | Finding |
|---|---|---|
| 1 | **High** | Commented-out default credentials `admin`/`admin123` shipped in live `login.php`. If any deployment never rotated them, the admin panel is open. Rotate + force reset. |
| 2 | **High** | `api/login.php` posts username/password with no visible CSRF token. Verify rate limiting and lockout exist server-side. |
| 3 | Medium | Theme toggle **not** persisted on the public page (no `save_theme.php` call, unlike `app.js`) — public users re-pick theme every visit. |
| 4 | Medium | `index.php` declares `data-bs-theme="light"` on `<html>` but `<body class="theme-light">` only — `applyTheme` sets both; the inline handler maintains both, so consistent. Verify no FOUC. |
| 5 | Medium | Catch-all rewrite serves `index.php` for every unknown path → soft-404 everywhere; hurts SEO and masks 404s. Add a real 404 handler. |
| 6 | Medium | `rotateImage` / crop re-encode to JPEG **q1.0** — large base64 payloads in a JSON body. Two full-res cards can push past `post_max_size`. Consider client-side downscale + WebP. |
| 7 | Low | `login.php` `:root{--primary-hover:#2563ebdd}` and index's `#2563eb` are hand-duplicated across pages rather than driven from settings. |
| 8 | Low | `$.ajax` has no timeout — a hung backend leaves the overlay spinning indefinitely. |
| 9 | Low | Toast messages are injected via `.html()` — ensure backend messages are escaped. |
| 10 | Info | Public uploads are anonymous and uncapped; needs rate limiting + storage quota. |

---

## 12. Rebuilt File Layout (for a clean-room rebuild)

```
├── public/
│   ├── index.php  login.php  dashboard.php  settings.php  logout.php
│   ├── assets/css/app.css   assets/js/app.js
│   └── api/{login,upload_images,save_theme}.php
├── src/
│   ├── Core/{Config,Database,Session,Auth,Settings,Response}.php
│   ├── Image/{ImageProcessor,AutoCrop,Enhancer,CrossingRenderer}.php
│   ├── Document/{DocxBuilder,PdfBuilder,GridLayout}.php
│   ├── Repository/JobRepository.php
│   └── Controller/{PageController,ApiController}.php
├── templates/{layout,partials,admin}.php
├── storage/{jobs,logos,tmp}/
├── public/index.php          # single front controller
└── composer.json             # phpoffice/phpword, dompdf/dompdf, vlucas/phpdotenv
```

Hardening to fold in from the start: CSP + security headers on `api/*`, CSRF tokens on state-changing endpoints, login rate limiting, `.htaccess` denying `src/`+`storage/`, server-side MIME sniffing, size caps, and a random job-ID path so `uploads/` URLs are unguessable.
