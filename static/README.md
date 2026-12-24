# 8Up — Static (backend-free) build

A standalone, browser-only version of 8Up. Upload ID card front/back images, optionally auto-crop / enhance / add a diagonal crossing watermark, and download print-ready **PDF** and **Word (.docx)** sheets with 8 true-CR80 cards in a 2×4 grid on A4.

**No server, no database, no API.** All image processing (Canvas), crossing, and document generation (`pdf-lib`, `docx`) happen in the browser — uploaded images never leave the device. Theme, brand colour, and crossing presets are saved in `localStorage` via the in-app Settings panel.

## Run locally
```bash
cd static
npm install
npm run dev       # http://localhost:5173
npm run build     # typechecks + outputs static site to dist/
npm run preview   # preview dist/
```

## Deploy for free (any static host)
Point the host at the `static/` directory with:
- **Build command:** `npm install && npm run build`
- **Output directory:** `dist`

| Host | Notes |
|---|---|
| **Cloudflare Pages** | Connect the GitHub repo, set root `static`, free forever, custom domain + HTTPS |
| **Netlify** | Same — base directory `static`, build `npm run build`, publish `dist` |
| **Vercel** | Framework "Vite", root `static`, output `dist` |
| **GitHub Pages** | Build `dist/` and publish via Actions (or commit `dist/`), free |

Because `vite.config.ts` sets `base: './'`, the built `dist/` also works when opened from a subpath or even a local folder.
