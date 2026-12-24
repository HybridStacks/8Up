# Deploying 8Up (full-stack) on Coolify

Coolify is a self-hosted PaaS — ideal for this app because it gives **Node 22** and **persistent volumes** on your own VPS (e.g. Oracle Cloud Always Free Ampere A1 or any $4–6/mo box), plus auto Let's Encrypt HTTPS and Git-push deploys.

## 1. Prerequisites
- A VPS with Coolify installed (`curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash`), Ubuntu 24.04, ≥2 GB RAM.
- This repo connected to Coolify as a **Git source** (GitHub App / deploy key).

## 2. Create the resource
In Coolify: **New → Application → Git** → pick `HybridStack/8Up`, branch `main`.
- **Build Pack:** `Dockerfile` (auto-detected at repo root)
- **Port:** `3000`
- **Health check path:** `/api/health`

## 3. Persistent storage (CRITICAL)
The app stores its SQLite DB and generated files on local disk. Add two **Persistent Volumes** in Coolify's resource → "Persistent Storage" tab:

| Container path | Purpose |
|---|---|
| `/app/data` | SQLite database (`8up.db`) |
| `/app/storage` | Generated PDF/DOCX, clean images, logos |

Without these, a redeploy wipes all jobs and settings.

## 4. Environment variables
Set in Coolify → "Environment Variables":

```
ADMIN_USERNAME=your_admin
ADMIN_PASSWORD=strong_password_here
SESSION_COOKIE_SECURE=1
```

`ADMIN_USERNAME` / `ADMIN_PASSWORD` seed the first admin **only on first boot** when the DB has no users. Use a strong password (≥12 chars). Coolify's HTTPS proxy terminates TLS, so keep `SESSION_COOKIE_SECURE=1`.

## 5. Deploy
Click **Deploy**. Coolify builds the Dockerfile (Node 22 + `sharp`), starts `npm run start`, and provisions HTTPS. Visit your assigned domain → `/api/health` should return `{"status":"ok","app":"8Up"}`.

## Notes
- `next/font/google` fetches Inter at build time — the build needs internet (Coolify has it).
- The in-process login rate limit resets on restart; for multi-instance scale, move it to a shared store.
- To update: push to `main`, Coolify auto-redeploys; volumes keep your data.
- Backup: copy `/app/data/8up.db` and `/app/storage` from the host.
