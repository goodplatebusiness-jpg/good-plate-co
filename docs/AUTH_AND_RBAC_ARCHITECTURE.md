# Authentication and Role-Based Access Control (RBAC) Architecture

> **Status:** Phase 1.1 Database & RBAC Foundation Implemented (`prisma/schema.prisma`, Migration `20261128083300_unified_auth_and_rbac`, `prisma/seed.ts`). Application authentication APIs, session handlers, and Argon2id hashing will be implemented in subsequent Phase 1 steps.

---

## 1. Unified Authentication Identity

All six user roles authenticate through one unified `User` table:

| Role (`RoleName`) | Account Creation Path | Linked Domain Profile | Purpose |
|---|---|---|---|
| `CUSTOMER` | Public self-registration (immediately `ACTIVE`; verification fields remain `null` until verified) | `CustomerProfile` (1:1) | Subscribers managing addresses, allergies, preferences, subscriptions, orders, and payment history |
| `ADMIN` | Owner bootstrap / Admin-provisioned | `StaffProfile` (1:1) | Full business, staff, menu, financial, and reporting management |
| `KITCHEN` | Admin-provisioned via single-use 24h setup token | `StaffProfile` (1:1) | Daily production, BOM ingredient requirements, allergy alerts, preparation & packing status |
| `DELIVERY` | Admin-provisioned via single-use 24h setup token | `DeliveryPartner` (1:1) + `DeliveryPartnerProfile` (1:1) | Assigned scheduled delivery batches, delivery stops, status updates, proof, and failures |
| `MANAGER` | Admin-provisioned via single-use 24h setup token | `StaffProfile` (1:1) | Daily operations, inventory/procurement, delivery batch coordination, operational reporting |
| `CUSTOMER_SUPPORT` | Admin-provisioned via single-use 24h setup token | `StaffProfile` (1:1) | Customer assistance, complaint tickets, subscription help, refund *requests* (cannot confirm refunds) |

- Legacy `AdminUser` and `AdminSession` tables have been retired and removed.
- Generic `STAFF` role has been retired from `RoleName`.
- `User.email` enforces database-level case-insensitive uniqueness via PostgreSQL `CITEXT` (plus application-level lowercase normalization in future auth services).
- `DeliveryPartner.userId` is required and `@unique` (`onDelete: Restrict`), with duplicate `email`/`phone` removed from `DeliveryPartner` so `User` is the single source of truth.

---

## 2. Database Models Summary

- **`User`:** Common login identity (`email @db.Citext @unique`, `phone? @unique`, nullable `passwordHash` for `PENDING_ACTIVATION` staff, `UserStatus` enum, `mustChangePassword`, `passwordChangedAt`, `lastLoginAt`, `failedLoginAttempts`, `lockedUntil`).
- **`UserSession`:** Unified opaque session storage (`tokenHash @unique` storing SHA-256 hash only, `expiresAt`, `absoluteExpiresAt`, `lastUsedAt`, `revokedAt?`, `ipAddress?`, `userAgent?`, indexes on `userId`, `(userId, revokedAt)`, `expiresAt`).
- **`AccountToken`:** Single-use expiring tokens (`ACCOUNT_SETUP`, `PASSWORD_RESET`, `EMAIL_VERIFICATION`; SHA-256 `tokenHash @unique`, `expiresAt`, `usedAt?`, optional `createdById` FK → `User.id` with `onDelete: SetNull`).
- **`StaffProfile`:** 1:1 profile for `ADMIN`, `KITCHEN`, `MANAGER`, and `CUSTOMER_SUPPORT` (`firstName`, `lastName`, `employeeCode?`, `department?`, `shift?`).
- **`Role`, `Permission`, `UserRole`, `RolePermission`:** Deterministic RBAC with required `Permission.resource`, `@@unique([action, resource])`, `UserRole.assignedById` (`onDelete: SetNull`), and foreign-key indexes.

---

## 3. Canonical Permission-to-Role Mapping (`prisma/seed.ts`)

Deny-by-default authorization: an endpoint grants access only when the authenticated user's roles carry the required `(action, resource)` permission AND server-side ownership/assignment checks pass (`Own` = `session.userId`; `Assigned` = `session.deliveryPartnerId`).

| Role | Granted Permissions (`ACTION:resource`) | Key Restrictions |
|---|---|---|
| `CUSTOMER` | `READ/UPDATE:auth.self`, `READ/UPDATE:customer.profile`, `CREATE/READ/UPDATE/DELETE:customer.addresses`, `CREATE/READ/UPDATE/DELETE:customer.dietary_allergies`, `READ:catalog.plans_menu`, `CREATE/READ/UPDATE:subscriptions`, `READ:orders`, `CREATE:checkout.session`, `READ:payments.history`, `READ:invoices`, `READ:delivery.stops_proof`, `CREATE/READ:support.tickets_feedback`, `READ:notifications.whatsapp` | Cannot create/confirm `Payment` records, cannot access refunds, kitchen, inventory, or other customers' data |
| `KITCHEN` | `READ/UPDATE:auth.self`, `READ:customer.dietary_allergies`, `READ:catalog.plans_menu`, `READ:subscriptions`, `READ/UPDATE:orders`, `READ/UPDATE:kitchen.production`, `CREATE/READ/UPDATE:kitchen.bom_ingredients`, `READ:inventory.procurement`, `READ:delivery.batches`, `READ:reports.operations` | **Zero access** to customer payments, invoices, refunds, or financial reports |
| `DELIVERY` | `READ/UPDATE:auth.self`, `READ:customer.addresses`, `READ:catalog.plans_menu`, `READ:orders`, `READ:kitchen.production`, `READ/UPDATE:delivery.batches`, `CREATE/READ/UPDATE:delivery.stops_proof`, `READ:reports.operations` | Scoped strictly to **assigned** delivery batches/stops and minimum customer address/contact needed for delivery |
| `MANAGER` | `READ/UPDATE:auth.self`, `READ:customer.*`, `READ/UPDATE:catalog.plans_menu`, `READ/UPDATE:subscriptions`, `READ/UPDATE:orders`, `READ:payments.history`, `READ:invoices`, `READ:refunds.request`, `CREATE/READ/UPDATE:kitchen.production`, `READ/UPDATE:kitchen.bom_ingredients`, `CREATE/READ/UPDATE:inventory.procurement`, `CREATE/READ/UPDATE:delivery.batches`, `READ/UPDATE:delivery.stops_proof`, `READ:support.tickets_feedback`, `READ:notifications.whatsapp`, `READ:reports.operations`, `READ:users.staff_roles` | Cannot confirm refunds (`refunds.confirm`), access `reports.finance`, mutate staff roles (`users.staff_roles:MANAGE`), or change system settings |
| `CUSTOMER_SUPPORT` | `READ/UPDATE:auth.self`, `READ/UPDATE:customer.*`, `READ:catalog.plans_menu`, `READ/UPDATE:subscriptions`, `READ:orders`, `READ:payments.history`, `READ:invoices`, `CREATE/READ:refunds.request`, `READ:delivery.batches`, `READ:delivery.stops_proof`, `READ/UPDATE:support.tickets_feedback`, `READ:notifications.whatsapp`, `READ:reports.operations` | Can **request** refunds (`refunds.request`), **cannot** confirm or settle refunds (`refunds.confirm`) or mutate payments |
| `ADMIN` | `READ/UPDATE:auth.self` + `MANAGE` across all 22 domain resources | Protected by last-active-ADMIN advisory lock safeguards |

---

## 4. Last Active `ADMIN` Protection Strategy (Section I)

All future backend operations capable of affecting the active `ADMIN` count must execute inside `prisma.$transaction(async (tx) => { ... })` and acquire a PostgreSQL transaction-scoped advisory lock **before** reading or mutating admin state:

```sql
SELECT pg_advisory_xact_lock(hashtext('rbac:last_active_admin_guard'));
```

### Protected Operations
1. **Creating an `ADMIN`** — Acquires lock before assigning `RoleName.ADMIN` + `UserStatus.ACTIVE` and records `AuditLog`.
2. **Promoting a user to `ADMIN`** — Acquires lock, grants `UserRole(ADMIN)`, revokes existing sessions of the promoted user so new role claims take effect cleanly, and records `AuditLog`.
3. **Removing an `ADMIN` role** — Acquires lock; if target user is currently `ACTIVE` with `RoleName.ADMIN`, counts active `ADMIN` users excluding `targetUserId`. If `count < 1`, aborts transaction (`409 Conflict`, `LAST_ACTIVE_ADMIN_PROTECTED`). Otherwise removes role, revokes sessions, and logs `AuditLog`.
4. **Suspending or deactivating an `ADMIN`** (`SUSPENDED` / `INACTIVE`) — Acquires lock; if target user is an active `ADMIN` and excluding them leaves `< 1` active `ADMIN`, aborts transaction (`409 Conflict`). Otherwise updates status, revokes all active `UserSession` rows, and logs `AuditLog`.
5. **Deleting an `ADMIN` (in any future workflow)** — Acquires lock; applies the exact same `count >= 1` active `ADMIN` check before permitting deletion/archival.

Because `pg_advisory_xact_lock` is serialized by PostgreSQL across all concurrent Node.js workers and automatically released on `COMMIT` or `ROLLBACK`, two concurrent admin requests cannot both pass the count check and leave the system with zero active administrators.

---

## 5. Approved Security & Session Decisions for Later Phases (Section J)

1. **Password Hashing:** `argon2` package using **Argon2id** (`memoryCost: 65536` KiB [64 MiB], `timeCost: 3`, `parallelism: 1`), configured with `serverExternalPackages: ["argon2"]` in `next.config.ts` on the Node.js runtime.
2. **Login Lockout:** **5 consecutive failed login attempts** trigger a **15-minute temporary lockout** (`failedLoginAttempts` / `lockedUntil`).
3. **IP-Based Rate Limiting:** Enforce IP rate limits on authentication endpoints (`/auth/login`, `/auth/register`, `/auth/activate-account`, `/auth/reset-password`, `/auth/forgot-password`).
4. **Argon2 Concurrency Control:** Limit concurrent Argon2id hash/verify operations in the Node.js process (semaphore/queue) to prevent excessive memory exhaustion under burst traffic (64 MiB × concurrency).
5. **Session Architecture:**
   - 256-bit cryptographically random opaque session tokens; store **only** SHA-256 `tokenHash` in `UserSession`.
   - Cookies: `HttpOnly`, `Secure` in production (`NODE_ENV === "production"`), `SameSite=Lax`.
   - **30-day sliding expiry**, silently renewed when `lastUsedAt` is >24h old during active usage (no disruptive countdown popups).
   - **Absolute maximum lifetime:** **180 days** for `CUSTOMER`; **90 days** for employee/admin roles (`ADMIN`, `KITCHEN`, `DELIVERY`, `MANAGER`, `CUSTOMER_SUPPORT`).
   - Password change, password reset, account suspension, or role change revokes active `UserSession` records immediately.
6. **Employee Onboarding (`KITCHEN`, `DELIVERY`, `MANAGER`, `CUSTOMER_SUPPORT`, `ADMIN`):**
   - Admin provisions account (`PENDING_ACTIVATION`, `passwordHash: null`) + `AccountToken` (`ACCOUNT_SETUP`, 24h expiry, SHA-256 hashed).
   - Raw single-use setup link is returned **once** in the authenticated `ADMIN` response (`Cache-Control: no-store`), never stored or logged; later automated via Email/WhatsApp. Employee sets their own password.
7. **Admin-Assisted & Self-Service Password Reset:**
   - **Admin-assisted reset:** `ADMIN`-only endpoint issues a **1-hour, single-use** `PASSWORD_RESET` token. Raw token is returned **once** to the authenticated `ADMIN` (`Cache-Control: no-store`), never stored or logged.
   - **Forgot-password boundary:** Public `forgot-password` responses must **never** reveal whether an account exists, and must never return raw tokens to public callers (email dispatch deferred until transactional email provider is integrated).
   - **Atomic consumption & revocation:** All `AccountToken` redemptions consume `usedAt` atomically (`WHERE tokenHash = $1 AND type = $2 AND usedAt IS NULL AND expiresAt > NOW()`) inside a transaction, and successful password reset revokes all active `UserSession` rows.
8. **Customer Verification & Future Phone OTP:**
   - Customer registration immediately creates `UserStatus.ACTIVE`; `emailVerifiedAt` and `phoneVerifiedAt` remain `NULL` until real verification succeeds.
   - Future phone OTP verification will use a dedicated `PhoneOtpVerification` model with HMAC-hashed OTPs, short TTL (5–10 min), attempt limits (max 5), and resend cooldowns.
9. **Payment Security Boundary:** Customers can initiate checkout (`checkout.session:CREATE`) and view own payment history (`payments.history:READ`) and invoices (`invoices:READ`), but **cannot** directly create or mark `Payment` records as successful; all payment success transitions come strictly from trusted backend services and verified payment-provider webhooks.
10. **Support Refund Boundary:** `CUSTOMER_SUPPORT` may create/read refund requests (`refunds.request`) but **cannot** confirm or settle refunds (`refunds.confirm` is `ADMIN`-only).
11. **Delivery & Kitchen Least Privilege:** `DELIVERY` users access only assigned delivery batches/stops and minimum customer address/contact required for fulfillment; `KITCHEN` users have **zero** access to payment, invoice, or refund information.
