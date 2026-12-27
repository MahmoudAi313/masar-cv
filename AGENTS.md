# AGENTS.md — مسار CV (`MahmoudAi313/masar-cv`)

Short handoff guide for any developer or AI coding agent working on this repository.

## Canonical Repo & Live Site
- **Sole active repository:** `MahmoudAi313/masar-cv` (deploys automatically from `main` via Cloudflare Pages).
- **Live URL:** `https://masar-cv-eg.pages.dev/`
- **Legacy repo:** `MahmoudAi313/cv-ats-analyzer` is **merged, redirected, and archived (read-only)**. Never edit it.
- **Google Drive assets (promo video, poster, backups):** folder `النسخة الجديدة - ديسمبر 2026` (`1hi_PR4Nrg-UkkA6kS55cQCHUXbPVFhKk`).

## Architecture — Do Not Break These
1. **Cloudflare D1 visitor counter & stats:**
   - `functions/api/hit.js`, `functions/api/stats.js`, `functions/api/private/stats.js`
   - `schema.sql`, `_routes.json`, `stats/index.html` (Cairo timezone)
   - Keep `sendHit(...)` and `COUNTER_HOOK` working when editing `app.js`.
2. **100% client-side privacy:**
   - Resume parsing runs strictly in the browser via local copies in `assets/vendor/` (`pdf.min.js`, `pdf.worker.min.js`, `mammoth.browser.min.js`). Never upload CV text or PII to any server.
3. **Local fonts & theme:**
   - Cairo `.woff2` fonts in `assets/fonts/`.
   - Winter theme in `winter.css?v=2` and `winter.js?v=2` (snow behind cards, subtle hero/offer glow, auto-expires automatically after `2027-01-31` Cairo time).
4. **Scoring invariant in `app.js`:**
   - Every scored check uses `record(id, category, weight, earned, finding)` so impact badges sum to `100 - score`.
   - Use `note(id, category, finding)` for informational/privacy/integrity alerts (Arabic PDF integrity, National ID 14-digit check, religion warning, military status, `ITI/NTI/DEPI/ALX`) so the invariant stays intact.
5. **Arabic RTL safety:**
   - Wrap Latin pairs/ranges properly (`<bdi dir="ltr">Word + PDF</bdi>`, `dir="ltr"` on `#playerTimer`, natural Arabic ranges like `48 إلى 72 ساعة` and `3 إلى 5 نقاط`).
   - Do not put emojis in `wa.me` links (causes replacement characters on some clients).
6. **Cache-busting & version beacon (mandatory on every UI/code edit):**
   - Update `version.txt` (e.g. `YYYY-MM-DD-N`).
   - Update `var V = '...'` in `index.html` to the **exact same value**.
   - Bump `?v=` on `styles.css?v=...` and `app.js?v=...` in `index.html`.
7. **WhatsApp / OG preview:**
   - Active image: `assets/og-preview.jpg` (`1200×630`). Keep `assets/og-poster.png` on disk so older cached links do not 404.
   - Official WhatsApp: `01282972300` (`201282972300`).

## Local Verification Before Merging
```bash
node --check app.js
python3 -m http.server 8000
# Open http://localhost:8000 and verify desktop (1280px) + mobile (390px) RTL layout.
# Note: /api/stats and /api/hit return 404/501 locally because Cloudflare Functions do not run in Python's static server.
```
