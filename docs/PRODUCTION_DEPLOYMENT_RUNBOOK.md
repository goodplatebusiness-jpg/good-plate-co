# GOOD PLATE CO. — Production Deployment Runbook

## 1. Architecture & Reverse Proxy Requirements
The frontend is a Vite/React static SPA (`dist/`) that calls relative `/api/*` endpoints. The backend is a Next.js App Router server (`next start -p 3000`).

In production, both **must be served on the same HTTPS origin** (e.g., `https://goodplate.co`):
- **`/api/*`** → Reverse-proxied to Next.js (`http://127.0.0.1:3000`) with `Host`, `X-Forwarded-For`, `X-Forwarded-Proto` headers preserved.
- **Static assets (`/assets/*`, `/images/*`, `/textures/*`)** → Served with `Cache-Control: public, max-age=31536000, immutable` (for hashed `/assets/*`) and `max-age=86400` for `/images/*`.
- **SPA fallback (`/*`)** → Serve `dist/index.html` (`Cache-Control: no-cache`) so direct loads/refreshes on `/assessment`, `/nutrition-profile`, and `/confirmation` succeed.
- **HTTPS** → Required for `HttpOnly; Secure; SameSite=Lax` cookies (`NODE_ENV=production`), HSTS, and Meta WhatsApp webhook (`https://<domain>/api/webhooks/whatsapp`).

### Example Nginx Server Block (Hosting-Provider Agnostic)
```nginx
server {
    listen 443 ssl http2;
    server_name goodplate.co www.goodplate.co;

    root /var/www/good-plate-co-frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 2. Safe Production Database Migration Procedure (`meal_service`)
1. **Verify backup:** Ensure a fresh `pg_dump -Fc` backup of `meal_service` exists (already created at `GOOD_PLATE_CO_BACKUP_BEFORE_FINAL_PREDEPLOYMENT_2026-12-01\database\meal_service.backup`).
2. **Confirm pending migrations:** `node node_modules/prisma/build/index.js migrate status`
3. **Apply migrations (non-destructive):**
   ```bash
   node node_modules/prisma/build/index.js migrate deploy
   ```
   Applies in chronological order:
   1. `20261129061200_add_whatsapp_schema`
   2. `20261129062500_add_whatsapp_consent_history_and_attempts`
   3. `20261129062501_add_whatsapp_cancelled_message_no_retry_guard`
   4. `20261129063200_enforce_whatsapp_consent_event_immutability`
   5. `20261130081500_add_frontend_assessment_fields_and_bmi`
4. **Verify:** Re-run `migrate status` and confirm `"Database schema is up to date!"`.

## 3. Production Environment Variables (`.env`)
- `NODE_ENV="production"`
- `DATABASE_URL` → Production `meal_service` PostgreSQL connection string
- `SESSION_SECRET` → Strong random 32+ byte secret
- `EMAIL_ENABLED="true"`, `SMTP_HOST="smtp.gmail.com"`, `SMTP_PORT="465"`, `SMTP_SECURE="true"`, `SMTP_USER`, `SMTP_PASSWORD` (16-char App Password), `EMAIL_FROM`, `BUSINESS_NOTIFICATION_TO`
- `WHATSAPP_ENABLED="false"` (keep disabled until Meta template & tokens are configured)

## 4. Scheduled Email Recovery Cron
Run `scripts/run-email-recovery.ts` every 2–5 minutes via host cron / Windows Task Scheduler (never expose as an unauthenticated HTTP route):
```bash
node scripts/run-email-recovery.ts
```
