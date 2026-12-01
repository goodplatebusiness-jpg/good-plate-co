# Project Documentation

> **Note:** This is a living document. Every important architectural, database, backend, frontend, authentication, payment, kitchen, notification, or navigation change should be reflected here. It is written in simple language for beginners.

---

## 1. Project Purpose

The application is a **meal subscription/service website**.  A typical customer flow will be:

```
Visitor → Home Page → Browse meal plans → Select a plan → Create/Login → Personal info → Delivery address → Allergies/dietary restrictions → Choose/customise meals → Checkout → Payment → Success → Home/Customer page → Order visible to backend → Kitchen sees what to prepare → Kitchen sees quantities & special requirements → Notifications (WhatsApp) sent to customer
```

Meal data is **not finalised yet** – we will add meals later.  Different customers can pick different meals even under the same plan.  The kitchen must know:
- what meal to prepare
- how many
- for which date
- any allergies or special instructions

The database must be flexible to handle new meals and customisations without hard‑coding today’s choices.

---

## 2. Current Architecture

### Frontend
- **Next.js** – the framework that renders pages and also provides API routes (server‑side code).
- **React** – library for building UI components.
- **TypeScript** – adds static types to JavaScript, making code safer and easier to understand.
- **Tailwind CSS** – utility‑first CSS for quick, consistent styling (you can replace it later if you wish).

### Backend (still part of the Next.js app)
- **API routes** – functions that run on the server, handle data, and talk to the database.
- **Prisma ORM** – object‑relational mapper; lets us read/write the database using TypeScript objects instead of raw SQL.

### Database
- **PostgreSQL** – relational database that stores all permanent data.
- **Local PostgreSQL server** – runs on your machine during development.
- **Database name:** `meal_service`
- **Host:** `localhost`
- **Port:** `5432`

### ORM Stack
- **Prisma 7.10.0** – core Prisma package.
- **@prisma/client 7.10.0** – generated client we import in code.
- **@prisma/adapter-pg** & **pg** – low‑level PostgreSQL driver Prisma uses under the hood.

---

## 3. Database Architecture

```
meal_service/            ← PostgreSQL server
│
├─ prisma/schema.prisma   ← Prisma schema (our source‑of‑truth for tables)
├─ prisma/migrations/    ← Migration scripts generated from the schema
└─ app/generated/prisma/ ← Generated client (TypeScript code to talk to DB)
```

**Prisma schema** – a `.prisma` file where we declare models (tables), fields, relations, enums, and constraints.

**PostgreSQL database** – the actual engine that stores the tables and rows.

**Prisma migration** – when we change the schema, Prisma creates a migration that translates those changes into SQL and applies them to PostgreSQL.

**Generated Prisma Client** – TypeScript library that mirrors the schema; we import it (`import { prisma } from '@/lib/prisma'`) and call methods like `prisma.user.findUnique()`.

> **Why we use Prisma first:** Designing the schema in Prisma lets us avoid writing raw SQL. Prisma then generates the necessary SQL for us via migrations.

---

## 4. Current Database Models

| Model | What it Represents | Important Fields | Why it Exists | Relations |
|------|-------------------|------------------|--------------|-----------|
| **User** | Authentication record (login) | `id` (UUID), `email` (unique), `passwordHash` | Core identity for everyone using the system | One‑to‑one → `CustomerProfile`; One‑to‑many → `Address`; One‑to‑many → `CustomerAllergy` |
| **CustomerProfile** | Extra profile data not needed for login | `id`, `userId`, `firstName`, `lastName`, `phone` (optional, unique) | Stores personal details separate from auth credentials | Belongs to `User` (one‑to‑one) |
| **Address** | Delivery address for a user | `id`, `userId`, `line1`, `city`, `state`, `zip` | Users can have many delivery locations | Belongs to `User` (many) |
| **Allergen** | Master list of possible allergens (e.g., peanuts) | `id`, `name` | Centralised list so we don’t repeat strings | Used by `CustomerAllergy` |
| **CustomerAllergy** | Links a user to an allergen and records severity | `id`, `userId`, `allergenId`, `severity` | Enables kitchen to see each customer’s restrictions | Many‑to‑one to `User`; Many‑to‑one to `Allergen` |

### Example
```
User: John Doe (email john@example.com)
Allergen: Peanuts
CustomerAllergy: John → Peanuts → SEVERE
```
The kitchen can look up John’s order and see he must not receive peanuts.

---

## 5. Important Database Design Decisions

| Decision | Reason |
|----------|--------|
| **UUID primary keys** | Hard to guess, globally unique, works well across distributed systems. |
| **Unique email** | Guarantees each login belongs to one person. |
| **Optional unique phone** | Some users give a phone; if they do, it must also be unique. |
| **One‑to‑one CustomerProfile ↔ User** | Keeps auth fields separate from personal profile data. |
| **User can have many Addresses** | A customer may have home, work, or secondary locations. |
| **User can have many Allergies** | A person can be allergic to multiple items. |
| **`@@unique([userId, allergenId])`** on `CustomerAllergy` | Prevents the same allergen being recorded twice for the same user. |
| **Enum `AccountStatus`** (e.g., ACTIVE, SUSPENDED) | Easy, type‑safe status handling. |
| **Enum `AllergySeverity`** (MILD, MODERATE, SEVERE) | Lets kitchen prioritize precautions. |
| **Foreign‑key cascade rules** | Deleting a user removes related profiles, addresses, and allergies automatically, keeping the DB clean. |

---

## 6. What We Have Done So Far (Chronological)

1. Created the Next.js app with `create-next-app`.
2. Installed Prisma (`prisma`, `@prisma/client`) and locked versions to **7.10.0**.
3. Ran `npx prisma init` – created `prisma/` folder and `.env`.
4. Set `DATABASE_URL` in `.env` to point to local PostgreSQL.
5. Ran `npx prisma db pull` – database was empty, so no tables were imported.
6. Designed the initial schema (User, CustomerProfile, Address, Allergen, CustomerAllergy, plus enums).
7. Generated client with `npx prisma generate`.
8. Validated schema (`npx prisma validate`).
9. Created and applied first migration: `npx prisma migrate dev --name init_user_customer`.
10. Installed PostgreSQL adapter packages: `@prisma/adapter-pg` and `pg`.
11. Added helper `lib/prisma.ts` to export a single PrismaClient instance.
12. Fixed project structure (moved `lib/prisma.ts` out of the `prisma/` folder) to:
```
meal_service/
├─ app/
│  └─ generated/
│     └─ prisma/
├─ lib/
│  └─ prisma.ts
├─ prisma/
│  ├─ migrations/
│  └─ schema.prisma
├─ public/
├─ docs/
│  └─ PROJECT_DOCUMENTATION.md  <-- (this file)
├─ .env
└─ package.json
```

---

## 7. Current Prisma Connection (`lib/prisma.ts`)

- **Purpose:** Provides a **single reusable PrismaClient** for the whole app.
- **How it works:** The file imports `PrismaClient` from `@prisma/client`, creates an instance (`export const prisma = new PrismaClient();`), and re‑exports it.
- **Why we need it:** Creating a new client for every request would open many DB connections and exhaust resources. A shared instance re‑uses the same connection pool.
- **DATABASE_URL:** Read from `process.env.DATABASE_URL` (defined in `.env`). This variable tells Prisma *where* the PostgreSQL server lives. **Never** put the actual URL, username, or password into the documentation.
- **Adapter (`@prisma/adapter-pg`)** and **driver (`pg`)** are the low‑level pieces that let Prisma speak PostgreSQL.

---

## 8. Important Architectural Flow

```
CUSTOMER (browser)
   ↓  (HTTPS requests)
NEXT.JS FRONTEND (React pages)
   ↓  (API calls)
NEXT.JS SERVER / BACKEND LOGIC (API routes)
   ↓  (Prisma ORM)
PRISMA CLIENT
   ↓  (PostgreSQL adapter)
POSTGRESQL DATABASE
```
*The browser never talks directly to PostgreSQL.*

**Admin / Kitchen** follow the same flow but use different UI pages that call the backend APIs.  Permissions will later restrict what each role can do.

---

## 9. Future System Architecture (High‑Level Areas)

A. Customer/User system
B. Authentication
C. Customer profile
D. Address management
E. Allergy / dietary information
F. Meal plans
G. Meals (catalog)
H. Customer meal selections
I. Subscriptions / orders
J. Payments
K. Kitchen preparation system
L. Admin system
M. WhatsApp notifications
N. Order / subscription status tracking
O. Delivery information
P. Navigation & redirects

> **We will add tables/models only when a specific feature is requested.**

---

## 10. Future Kitchen Logic

- Customers pick meals → each selection creates a **MealSelection** record (not yet built).
- The kitchen will query aggregated data:
```
SELECT meal_id, COUNT(*) AS total,
       SUM(CASE WHEN allergy = 'PEANUTS' THEN 1 ELSE 0 END) AS without_peanuts
FROM MealSelection
WHERE date = '2026‑10‑01'
GROUP BY meal_id;
```
- This **derives** quantities from actual orders, so we never store a hard‑coded "12 chicken bowls".
- Allergy modifications are stored alongside the selection, so the kitchen sees *which* orders need special handling.

---

## 11. Payment & Navigation Rules

| Situation | Expected Navigation |
|-----------|---------------------|
| Payment successful | Redirect to a *success* page (e.g., `/order/thanks`). |
| Payment failed | Show an error page with a **Retry** button that sends the user back to the checkout. |
| Unauthenticated access to protected pages | Redirect to login, then return to the originally requested page after login. |
| New registration completed | Take the user to the next logical step (e.g., address entry). |

We will document each page’s **entry point**, **purpose**, **next page**, and possible **failure/empty states** as we build them.

---

## 12. Notifications (WhatsApp – Future)

- Primary channel will be **WhatsApp**.
- Types of messages: order confirmation, payment receipt, subscription updates, meal preparation updates, delivery updates, important service alerts.
- Integration details (API provider, credentials) will be added later.  For now we just note a placeholder service.

---

## 13. Admin & Kitchen Roles

| Role | Typical Permissions |
|------|----------------------|
| **Customer** | View & edit own profile, place orders, see order status. |
| **Admin** | Manage users, view any order, configure system, create meals, assign roles. |
| **Kitchen staff** | View aggregated preparation list, mark orders as prepared, see special allergy notes. |

We will later implement **role‑based access control (RBAC)** so each API endpoint checks the caller’s role.

---

## 14. Development Rules (Your Checklist)

1. **Explain WHAT** is being changed.
2. **Explain WHY** the change is needed.
3. **Explain HOW** it works.
4. List **files that will change**.
5. State which layers are affected (frontend, backend, database, auth, navigation, external integrations).
6. Ask for confirmation before running any potentially destructive command.
7. Never expose secrets.
8. Never delete existing functionality without justification.
9. Avoid creating unnecessary tables early.
10. Keep the architecture flexible for evolving business needs.
11. Prefer Prisma schema \& migrations over raw SQL.
12. After every major change, update **docs/PROJECT_DOCUMENTATION.md**.

---

## 15. Command Explanations (Reference)

- `npx prisma generate` – Regenerates the Prisma Client based on the current schema. **Does NOT** modify the database.
- `npx prisma migrate dev --name <name>` – Creates a migration from the schema and applies it to the development PostgreSQL DB. **Changes** the DB structure.
- `npm run dev` – Starts the Next.js development server so we can view the site in the browser.
- `npm install <package>` – Adds a new Node.js package to `package.json` and installs it locally.

---

## 16. Architecture Diagram (Text)

```
                 CUSTOMER (browser)
                        │
                        ▼
               NEXT.JS / REACT
                        │
                        ▼
                SERVER / API LOGIC
                        │
                        ▼
                     PRISMA
                        │
                        ▼
                   POSTGRESQL
        ┌─────────────┼─────────────┐
        ▼             ▼             ▼
     USERS        ADDRESSES      ALLERGENS
        │               │               │
        ▼               ▼               ▼
   CUSTOMER       DELIVERY INFO   ALLERGY LIST
        │                               │
        └───────┬───────┘            │
                ▼                    ▼
              KITCHEN (preparation & alerts)
```
We will extend this diagram when we add payments, WhatsApp, admin UI, etc.

---

## 17. Change Log

| Date (YYYY‑MM‑DD) | Change | Why | Files Affected | DB Affected? | Migration Required? |
|---|---|---|---|---|---|
| 2026‑09‑26 | Created initial `PROJECT_DOCUMENTATION.md` with purpose, architecture, models, decisions, flow, future plan, diagram, and change log template. | Provide a living reference for the project and satisfy documentation requirement. | `docs/PROJECT_DOCUMENTATION.md` | No | No |
| 2026-09-27 | Added full system models with safe onDelete rules, soft‑delete `isActive` flags, and updated cascade behavior. | Preserve historical data, enable soft‑deletes, avoid accidental data loss. | `prisma/schema.prisma`, `docs/PROJECT_DOCUMENTATION.md` | Yes | Yes |
| 2026-11-28 | Added `CustomerRequirement`, `CustomerRequirementAllergy`, `MealCategoryType` (`VEGETARIAN`/`NON_VEGETARIAN` on `Meal` and `MealPlan`), reusable Mifflin-St Jeor nutrition calculator service, 30-day vegetarian menu + standard vegetarian plans seeding, and customer onboarding/auth/profile APIs (`/api/customer-requirements`, `/api/customer-requirements/link`, `/api/plans`, `/api/meals`, `/api/allergens`, `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/customer/profile`). | Support anonymous "I'm Interested" requirement intake, BMR/TDEE estimation, vegetarian-only catalog browsing, and seamless requirement linking upon customer registration/login. | `prisma/schema.prisma`, `prisma/migrations/20261128153527_add_customer_requirements_and_meal_categories/`, `prisma/seed.ts`, `prisma/data/vegetarian-menu-30-day.ts`, `lib/**`, `app/api/**`, `docs/PROJECT_DOCUMENTATION.md` | Yes | Yes |
---

## 18. Important Reminder

- **Do NOT** implement any feature that is only mentioned in this doc unless I explicitly ask you to.
- Before any new work, **review this document** to avoid conflicts.
- Explain every term in simple language (e.g., *ORM = a tool that lets code talk to the database without writing raw SQL*).
- Keep this file up‑to‑date; it is the single source of truth for the project’s architecture.

---

*End of Document*
