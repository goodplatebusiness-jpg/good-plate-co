# Deployment, Reverse Proxy, and Isolated Testing Configuration

## 1. Environment Variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection URL used by Next.js / Prisma runtime (`lib/prisma.ts`, `prisma7.config.ts`). |
| `NODE_ENV` | **Yes (Prod)** | `development` | Must be `"production"` in production so session and claim cookies (`maushuu_session`, `maushuu_req_claim`) set `Secure: true`. |
| `TRUST_PROXY` | **When behind proxy** | `false` | Controls whether `extractClientIp` in `lib/http/responses.ts` reads proxy headers (`X-Forwarded-For` / `X-Real-IP`). |
| `TRUST_PROXY_HOPS` | Optional | `1` | Number of trusted reverse-proxy hops appending to `X-Forwarded-For`. |
| `TEST_DATABASE_URL` | **Yes (Integration tests)** | — | Dedicated isolated PostgreSQL URL for `tests/*-integration.test.ts`. Must contain `test` in the database name and must not match `DATABASE_URL`. |
| `TEST_BASE_URL` | Optional | `http://127.0.0.1:3099` | Base URL targeted by integration tests. |

> Never commit `.env` or real passwords. Use `.env.example` as a template.

---

## 2. Reverse Proxy (`TRUST_PROXY` & `TRUST_PROXY_HOPS`)

### Why It Matters for Rate Limiting
`extractClientIp(request)` in `lib/http/responses.ts` resolves the client IP key used by `checkRateLimit(...)` (`login`, `register`, `requirements`, `requirementInterest`, `adminLeads`) and `AuditLog.ipAddress`:
- **When `TRUST_PROXY` is unset or `"false"`:** Client-supplied `X-Forwarded-For` and `X-Real-IP` headers are **ignored** and `extractClientIp` returns `"local"`. This prevents attackers from spoofing `X-Forwarded-For` when connecting directly to Node.js.
  - **Risk if misconfigured in production behind Nginx / Cloudflare / ALB / Vercel:** All real visitors share the single `"local"` rate-limit bucket, causing legitimate users to receive `429 RATE_LIMIT_EXCEEDED` after 15 total submissions across the whole site!
- **When `TRUST_PROXY="true"`:** `extractClientIp` takes the `TRUST_PROXY_HOPS`-th entry from the **right** of `X-Forwarded-For` (e.g., `parts[parts.length - TRUST_PROXY_HOPS]`), falling back to `X-Real-IP` if valid.
  - **Risk if `TRUST_PROXY="true"` without a proxy stripping/overwriting headers:** Clients can forge the rightmost `X-Forwarded-For` entry and bypass rate limits.
  - **Risk if `TRUST_PROXY_HOPS` is wrong:**
    - `1` hop (e.g., `Client -> Nginx -> Next.js`): set `TRUST_PROXY_HOPS="1"`.
    - `2` hops (e.g., `Client -> Cloudflare -> Nginx -> Next.js` where both append to `X-Forwarded-For`): set `TRUST_PROXY_HOPS="2"` (otherwise `1` selects Cloudflare's edge IP instead of the visitor's IP).

---

## 3. Rate Limiting & Idempotency Store Limitations (Single-Node vs Multi-Instance)

- Current `lib/auth/rate-limit.ts` and the `Idempotency-Key` / in-flight recovery caches in `lib/services/customer-requirements.ts` use **process-local in-memory `Map` stores**.
- **Initial single persistent Node.js server:** Works reliably as long as the app runs as a single Node.js process (`next start`).
- **Multi-instance, horizontal autoscaling, or serverless (e.g., Vercel / multiple containers):** Each worker/instance maintains separate memory, which fragments rate-limit counters and breaks `Idempotency-Key` replay / claim recovery across instances. **Replace both stores with Redis (or Upstash) before deploying across multiple instances or serverless functions.**

---

## 4. Isolated Test Database Setup (`TEST_DATABASE_URL`)

Integration tests (`tests/api-integration.test.ts`, `tests/admin-leads-integration.test.ts`, `tests/hardening-integration.test.ts`) enforce strict isolation via `tests/helpers/test-db.ts`:
- Tests **refuse to run** if `TEST_DATABASE_URL` is missing, targets `meal_service` / `postgres` / `production` / `prod` / `main`, does not include `test` in its database name, or matches `DATABASE_URL`.
- Never silently falls back to `DATABASE_URL`.

### Setup Steps
1. Create an isolated local database (e.g., `CREATE DATABASE meal_service_test;`).
2. Apply migrations and seed it against `TEST_DATABASE_URL` (temporarily setting `DATABASE_URL` for Prisma CLI):
   ```powershell
   $env:DATABASE_URL = $env:TEST_DATABASE_URL
   npx prisma migrate deploy --config prisma7.config.ts
   node prisma/seed.ts
   ```
3. Run the Next.js test server against `TEST_DATABASE_URL`, and execute `node --test tests/*-integration.test.ts` with `TEST_DATABASE_URL` set.

---

## 5. WhatsApp Business Cloud API Configuration (`lib/whatsapp/`)

### 5.1 Server-Side Only & Split Validation
All `WHATSAPP_*` variables are strictly server-side (never `NEXT_PUBLIC_*`).
- When `WHATSAPP_ENABLED` is unset or `"false"`, `loadWhatsAppOutboundConfig()` and `loadWhatsAppWebhookConfig()` return `{ enabled: false, ... }` cleanly and the client fails closed (`WHATSAPP_DISABLED`) without making any network calls.
- **Outbound Validation (`loadWhatsAppOutboundConfig`):** Validates `WHATSAPP_API_VERSION`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_WELCOME_TEMPLATE_NAME`, `WHATSAPP_WELCOME_TEMPLATE_LANG`, `WHATSAPP_CONSENT_POLICY_VERSION`, and optional `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_SENDER_DISPLAY_NUMBER`, `WHATSAPP_API_TIMEOUT_MS`. Does **not** require webhook secrets.
- **Webhook Validation (`loadWhatsAppWebhookConfig`, Phase 4D+):** Strictly requires `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, and `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.

### 5.2 Explicit Meta Graph API Version (`WHATSAPP_API_VERSION`)
- `WHATSAPP_API_VERSION` has **no hardcoded default** and is never silently rewritten.
- When `WHATSAPP_ENABLED="true"`, it must be explicitly set in `v<major>.<minor>` format to a **currently supported Meta Graph API version**.

### 5.3 Test Sender vs. Production Sender Switching
- **Testing:** Configure `WHATSAPP_PHONE_NUMBER_ID` with Meta's free Cloud API test sender number and add the owner's personal WhatsApp number strictly as an **Allowed Test Recipient** in Meta Developer Portal (never register or migrate the personal WhatsApp number as a Cloud API sender).
- **Production Cutover:** Update `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_SENDER_DISPLAY_NUMBER`, `WHATSAPP_ACCESS_TOKEN`, and template settings in environment variables only — zero source-code changes. Existing `WhatsAppConversation` rows preserve their original `phoneNumberId`.

### 5.4 Timeout & Duplicate-Message Safety (Future Retry Workers)
- The Phase 4B client executes a single HTTP request per call with `AbortController` bounded by `WHATSAPP_API_TIMEOUT_MS` (`1000..30000` ms, default `10000` ms) and performs **zero automatic retries**.
- A `TIMEOUT` error (`category: "TIMEOUT"`, `retryable: false`, `deliveryOutcomeUncertain: true`) does **not** prove Meta failed to accept the message. Future retry workers (Phase 4E) must never blindly auto-retry `TIMEOUT` failures without reconciliation/idempotency safeguards to avoid duplicate customer messages.

### 5.5 Configurable Message Copy Overrides
- Optional `WHATSAPP_MSG_*` and `WHATSAPP_BTN_*` variables override wording without source-code changes (`WHATSAPP_BTN_YES_LABEL` default `"Yes, set a time"`, `WHATSAPP_BTN_NO_LABEL` default `"No, anytime is fine"`, both enforced `<= 20` characters for Meta interactive button compliance; `WHATSAPP_MSG_OPT_OUT_ACK` is terminal).
- Updating local text does **not** alter an already approved Meta template; update template copy in Meta WhatsApp Manager and point `WHATSAPP_WELCOME_TEMPLATE_NAME` / `WHATSAPP_WELCOME_TEMPLATE_LANG` to the approved version.

### 5.6 Inbound Webhooks (`/api/webhooks/whatsapp`, Phase 4D)
- **Callback URL:** Configure Meta Developer Portal (`WhatsApp -> Configuration -> Webhook`) to point to `https://<your-domain>/api/webhooks/whatsapp` and subscribe to the `messages` webhook field.
- **Verification (`GET /api/webhooks/whatsapp`):** Validates `hub.mode=subscribe`, verifies `hub.verify_token` against `WHATSAPP_WEBHOOK_VERIFY_TOKEN` in constant time, and responds with `text/plain` `hub.challenge` (`Cache-Control: no-store`).
- **Signature Verification (`POST /api/webhooks/whatsapp`):** Reads exact raw request bytes (`request.arrayBuffer()`), enforces a **256 KB** limit (`413` if exceeded), and verifies `X-Hub-Signature-256` (`HMAC-SHA256` with `WHATSAPP_APP_SECRET`) using `crypto.timingSafeEqual` **before** JSON parsing or database queries.
- **Fail-Closed Behaviour:** If `WHATSAPP_ENABLED` is `"false"` or unset, `GET` and `POST` both return `503 WHATSAPP_DISABLED`. Sub-events whose `metadata.phone_number_id` does not match `WHATSAPP_PHONE_NUMBER_ID` are logged safely as `IGNORED`.
- **Supported Exact Opt-Out Keywords (case-insensitive, punctuation-trimmed):** `STOP`, `STOPALL`, `UNSUBSCRIBE`, `CANCEL`, `END`, `QUIT`, `OPT OUT`, `OPT-OUT`, `OPTOUT`. Substring matches inside normal messages (e.g., `"after I stop work"`) do not trigger opt-out.
- **Manual Handover:** Once `COMPLETED_WITH_TIME` or `COMPLETED_ANYTIME` is reached, any subsequent non-STOP customer reply transitions the conversation to `MANUAL_HANDOFF` (`isActive = true` for audit/STOP continuity) and persists all messages without sending automated replies.

### 5.7 Recovery & Retry Worker (`scripts/whatsapp-recovery-worker.ts`, Phase 4E)
- **PostgreSQL-Only Architecture:** Uses PostgreSQL transactions, `FOR UPDATE SKIP LOCKED`, and `pg_advisory_xact_lock` with zero external queue or Redis dependency.
- **Modes:**
  - Single-pass (OS cron / Windows Task Scheduler / container cron every 1–2 minutes): `node scripts/whatsapp-recovery-worker.ts --once --batch-size=20`
  - Persistent polling loop: `node scripts/whatsapp-recovery-worker.ts --watch --interval-ms=60000 --batch-size=20`
- **Uncertain Delivery Policy:** Timeouts (`TIMEOUT`), mid-flight `NETWORK_ERROR`, `INVALID_API_RESPONSE`, non-JSON intermediary `502`/`503`/`504` gateway errors, and orphaned `QUEUED` sends after process interruption are never blindly resent (`nextRetryAt = null`); they reconcile passively via delayed Meta status webhooks or customer button replies, or expire cleanly after 24 hours.
- **Bounded Temporary Retries:** Only definitively rejected temporary failures (`429 RATE_LIMITED`, structured JSON `5xx TEMPORARY_SERVICE_FAILURE`) schedule retries (max 3 attempts, ~60s / ~300s backoff capped at 900s + small jitter, respecting `Retry-After` up to 1800s). `OPTED_OUT`, `MANUAL_HANDOFF`, expired 24-hour `TEXT` windows, and `stop-ack:*` confirmations are never retried.
