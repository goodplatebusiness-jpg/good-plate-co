# MAUSHUU – WAVE B DATABASE IMPLEMENTATION PLAN

> **Revision:** **Revision 18** (Documentation-Only Final Pre-Implementation Corrections — Type-Only `V5C-Rev18` Function Identity Signatures [`oidvectortypes(proargtypes)`] & Overload Detection, Global [`defaclnamespace = 0`] + Schema `public` Effective Default-ACL Verification in `V5B`/`V5C`/`V8B-Rev18`, Valid `NULLIF(...)` Syntax in Migration `#8`, Phase 1 Pre-Transfer & Phase 2 Precondition Assertion for `public."_prisma_migrations"` Ownership, `"User"` 14-Column Breakdown, & Trusted Account-Registration Boundary `DEC-AUTH-REG-01`).
> **Mode:** Strictly read-only technical architecture & migration planning. Zero modifications were made to `prisma/schema.prisma`, migrations, `prisma/seed.ts`, application code, `.env`, Git state, `meal_service`, `meal_service_restore_test_20261128`, or the database backup.

---

## 1. Executive Summary

This document translates the verified gaps in [`docs/DATABASE_COMPLETENESS_AUDIT.md`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/DATABASE_COMPLETENESS_AUDIT.md) into an exact, migration-ready database implementation blueprint covering all **189 audited requirements** (147 internal + 42 customer-facing) from `Yogita Patil_Business Requirement.xlsx` and all **21 menu/nutrition/instruction dimensions** from `TGPC_Veg_Final.xlsx - 30-Day Menu.pdf`.

### Key Architectural Takeaways
1. **Dependency-Driven Wave Ordering (MVP DB vs Deferred Wave C):** Although grouped conceptually as Waves B1–B6 + Wave C, **Wave B2 (`MenuCycle` + `MealSlot` enum)** must be migrated **first (Migration #8)** before **Wave B1 (`Order`/`SubscriptionMealSelection` referencing `MealSlot`) as Migration #9**, followed cleanly by **B3 (Migration #10)**, **B4 (Migration #11)**, **B5 (Migration #12)**, and **B6 (Migration #13)**. **Wave C (Migration #14)** is **explicitly deferred** until after core database migrations (#8–#13) and MVP API implementation are complete (Locked Business Decision #3).
2. **Auth & RBAC Already Complete:** Phase 1.1 (Migration #7: `20261128083300_unified_auth_and_rbac`) already unified `User`, `UserSession`, `AccountToken`, `StaffProfile`, `DeliveryPartner.userId`, and the 6 RBAC roles (`CUSTOMER`, `ADMIN`, `KITCHEN`, `DELIVERY`, `MANAGER`, `CUSTOMER_SUPPORT`), and `prisma/seed.ts` seeds them cleanly. Waves B1–B6 do **not** break any Phase 1.1 auth or RBAC structures; in Revision 18, session **issuance** is isolated to `maushuu_auth_issuer` via `public.issue_user_session(...)` (strict `REVOKE ALL` before per-role `GRANT`s; rejecting `mustChangePassword = true` in favor of a restricted `AccountToken` password-change flow; using `pg_catalog.pg_advisory_xact_lock` so `maushuu_conversion_verifier` remains strictly read-only on `"User"` columns `id, status, lockedUntil, mustChangePassword`), self-service password creation/onboarding follows trusted registration architectural decision **`DEC-AUTH-REG-01`** (without exposing `"User"."passwordHash"` to `maushuu_app_runtime`), session **validation** runs via `SECURITY DEFINER` raw-token lookup (`public.authenticate_user_session` / `public.verify_ingredient_conversion_factor`) without exposing `tokenHash` or `passwordHash`, all `SECURITY DEFINER` and trigger functions enforce **`SET search_path = pg_catalog, public`** with explicit `public.*`/`pg_catalog.*` qualification and valid SQL-standard `NULLIF(...)`, Phase 1 transfers ownership of `public."_prisma_migrations"` to `maushuu_migration_owner` before Phase 2 asserts ownership in Migration #8, verification queries (`V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev18`, `V5C-Rev18`, `V8A-Rev18`, `V8B-Rev18`) inspect `PUBLIC` strictly via `aclexplode()` + `grantee = 0` across **both global (`defaclnamespace = 0`) and schema-`public`** `pg_default_acl` rules, use type-only `oidvectortypes(p.proargtypes)` identity matching + overload detection in `V5C-Rev18`, validate existence of all 10 protected tables, and reconcile column-level `REFERENCES` alongside `SELECT`/`INSERT`/`UPDATE`, and Prisma 7 migrations switch `CURRENT_USER` to `maushuu_migration_owner` via `ALTER ROLE <migration_login_role> SET role = 'maushuu_migration_owner'` plus explicit **`BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`** inside every transactional `migration.sql`.
3. **Zero Data Risk Window:** All business tables in `meal_service` currently contain **`0` rows** (only `Role=6`, `Permission=67`, `RolePermission=128` exist from `prisma/seed.ts`), making enum conversions, `DECIMAL(65,30)` → `Decimal(12,2)` normalization, `Float?` → `Decimal(10,3)` conversion, `ON DELETE RESTRICT` adjustments, and required snapshot/link additions completely safe right now.

### Summary Table: All Proposed New & Modified Models

| Model | Status | Wave | Migration # | Primary Purpose |
|---|---|---:|---:|---|
| **`MenuCycle`** | **New** | B2 | #8 | Reusable 30-day vegetarian menu cycle container (`MenuCycleStatus`, `publishedAt`, `publishedById`, `MenuCycle_active_must_be_published` + parent `FOR UPDATE` publication serialization & immutable published policy) |
| **`MenuCycleDay`** | **New** | B2 | #8 | Days 1–30 of a cycle + weekday & Friday/special day rules |
| **`MenuCycleItem`** | **New** | B2 | #8 | Slot assignment (`BREAKFAST`/`LUNCH`/`SNACK`/`DINNER`) → reusable `Meal` (**Option B locked**: 1 default + optional swap alternatives per slot; exact-1-default enforced at publication) |
| **`IngredientYieldFactor`** | **New** | B2 | #8 | State-specific preparation yield conversions (`fromState` → `toState`, `yieldFactor Decimal(6,3)`, `NutritionVerificationStatus`) per ingredient |
| **`IngredientAllergen`** | **New** | B2 | #8 | Links `Ingredient` ↔ `Allergen` for automated allergy filtering |
| **`OrderStatusHistory`** | **New** | B1 | #9 | Auditable lifecycle history (`RECEIVED` → `DELIVERED`) |
| **`DeliveryBatch`** | **New** | B3 | #10 | Scheduled morning/evening batch run grouping multiple `Delivery` stops |
| **`StockTake`** | **New** | B4 | #11 | Physical inventory count header for shrinkage/variance audits |
| **`StockTakeItem`** | **New** | B4 | #11 | Per-ingredient/batch physical vs system count & variance (`inventoryBatchId` `ON DELETE RESTRICT`) |
| **`PaymentWebhookEvent`** | **New** | B5 | #12 | Provider-scoped (`@@unique([provider, providerEventId])`) idempotent payment & refund webhook log (`WebhookEventStatus`, `retryCount`, `maxAttempts` [`5` total attempts: `1` initial + `4` retries], `claimVersion`, `nextRetryAt`, `lastAttemptAt`, `claimedBy`, `leaseExpiresAt`, `refundId?`, unified claim-and-lease model with payment state-transition classification & durable `200 OK` duplicate ACK) |
| **`SupplierPayable`** | **New** | B5 | #12 | Supplier accounts payable tracking (`B-068`) |
| **`FaqItem`** | **New (Deferred)** | C | #14 | Admin-managed customer FAQs (`C-018`) |
| **`KitchenCapacityConfig`** | **New (Deferred)** | C | #14 | Configurable daily/slot max meal capacity (`B-130`) |
| **`PhoneOtpVerification`** | **New (Deferred)** | C | #14 | Rate-limited HMAC-hashed OTP verification when SMS/WhatsApp OTP is added |
| **`Meal`** | **Modified** | B2 | #8 | `Decimal(6,2)` macros, `fibre`, `NutritionVerificationStatus`, strictly vegetarian `DietaryType`, `CHECK ("servingsPerRecipe" >= 1)`, prep/pack/storage/delivery notes |
| **`Ingredient`** | **Modified** | B2, B4 | #8, #11 | `baseUnit` (`MeasurementUnit`), `brandName`, per-100g macros, `nutritionBasisState`, `nutritionStatus`, `nutritionSource`, `densityGramsPerMl` + `densitySource` + `densityStatus`, `gramsPerPiece` + `gramsPerPieceSource` + `gramsPerPieceStatus`, `expectedWastagePct` + `yieldFactors IngredientYieldFactor[]` + `trg_ingredient_conversion_guard` / `trg_ingredient_conversion_invalidate_meals` / raw-token `verify_ingredient_conversion_factor` (`SECURITY DEFINER`; `SET search_path = pg_catalog, public` + valid `NULLIF(...)`; placeholder-free Migration #8 SQL with Phase 1 `_prisma_migrations` ownership pre-transfer; Single Authoritative Final Permission Block restoring `maushuu_conversion_verifier` `"User"` `SELECT` & fixing `"Ingredient"` `GRANT UPDATE` without `"description"`; 3-phase `OWNER TO` + cleanup; `V5-EXIST-Rev17`/`V5A-Rev17`/`V5B-Rev18`/`V5C-Rev18`/`V8A-Rev18`/`V8B-Rev18`; `DEC-AUTH-REG-01`; `N1`–`N30`) |
| **`MealIngredient`** | **Modified** | B2 | #8 | `Decimal(10,3)` quantity, `MeasurementUnit`, `IngredientState` (`RAW`/`DRY`/`SOAKED`/`BOILED`/`COOKED`/`ROASTED`/`SAUTEED`/`PREPARED`), `isToTaste` (zero invented qty/macros; deterministic `TO_TASTE` materiality rule — `DEC-TO-TASTE-01`), `prepNotes` |
| **`MealModification`** | **Modified** | B2 | #8 | Macro/calorie/fibre/price deltas (`Decimal`) + selection/order item linkage |
| **`MealPlan`** | **Modified** | B1, B5, C | #9, #12, #14 | `includedMealSlots`, `mealsPerDay`, `Decimal(12,2)` price, `planType` (Wave C) |
| **`CustomerPreference`** | **Modified** | B1 | #9 | Drop `customerId @unique`; enforce `@@unique([customerId, preferenceKey])` + `CustomerProfile.customerPreferences[]` |
| **`Subscription`** | **Modified** | B1, B6 | #9, #13 | `defaultAddressId`, `defaultDeliverySlotId`, `SubscriptionStatus` enum, `autoRenew`, `nextRenewalDate`, macro targets |
| **`SubscriptionPause`** | **Modified** | B1, B6 | #9, #13 | Drop `subscriptionId @unique`; allow multiple pauses (`Subscription.subscriptionPauses[]`), timestamps, `status` |
| **`SubscriptionMealSelection`** | **Modified** | B1, B2 | #9 | `mealSlot`, `MealSelectionStatus` enum, `cancelledAt`, `cancellationReason`, `modificationId?`, `updatedAt` |
| **`Order`** | **Modified** | B1, B5, B6 | #9, #12, #13 | `subscriptionId`, `orderType`, `serviceDate`, `deliverySlotId?` (**`ON DELETE RESTRICT`**), `OrderStatus`, `discountAmount`, `taxAmount`, `deliveryAddressSnapshot`, `isComplimentary`, `sourceTicketId?`, `Decimal(12,2)` |
| **`OrderItem`** | **Modified** | B1, B5 | #9, #12 | Nullable `planId`, `mealSlot`, `mealNameSnapshot`, `nutritionSnapshot`, `modificationId?`, `Decimal(12,2)` |
| **`OrderChannel`** | **Modified** | B1 | #9 | Expand `OrderChannelType` with `WHATSAPP`, `MANUAL` |
| **`OrderCancellation`** | **Modified** | B1 | #9 | `orderStatusAtCancellation`, `cancelledById?` |
| **`Address`** | **Modified** | B3, B6 | #10, #13 | `deliveryInstructions`, `deliveryZone`, partial unique single-default index per user |
| **`DeliverySlot`** | **Modified** | B3 | #10 | Reusable time-of-day window (`code`, `startMinutes`, `endMinutes`, `cutoffMinutes`, `mealSlots`, `isActive`, `standardCost`), nullable legacy `DateTime`s |
| **`Delivery`** | **Modified** | B3, B6 | #10, #13 | `deliveryBatchId`, `stopSequence`, `DeliveryStatus`, `dispatchedAt`, `deliveredAt`, `addressSnapshot`, `isRedelivery`, `parentDeliveryId`, `updatedAt` |
| **`DeliveryAttempt`** | **Modified** | B3 | #10 | `attemptCost Decimal?(12,2)` for redelivery cost tracking |
| **`DeliveryProof`** | **Modified** | B3 | #10 | `proofType` (`DeliveryProofType`), `recipientName`, `capturedById?` |
| **`KitchenBatch`** | **Modified** | B4 | #11 | `batchCode @unique`, `mealSlot`, `KitchenBatchStatus`, `updatedAt` |
| **`ProductionTask`** | **Modified** | B4 | #11 | `plannedQuantity`, `actualQuantity`, `deductionStatus` (`InventoryDeductionStatus`), `packedAt`, `assignedToId?`, `checklistJson`, `notes`, `updatedAt`, `ProductionTaskStatus.PACKING` |
| **`ProductionIngredientUsage`** | **Modified** | B4 | #11 | **Required** `inventoryBatchId` (`String`, `ON DELETE RESTRICT`), `quantity` & `expectedQuantity` (`Decimal(12,3)`), `unit`, `unitCost` (`Decimal(12,4)`), `@@unique([productionTaskId, ingredientId, inventoryBatchId])`, `CHECK ("quantity" > 0)` |
| **`ProductionVariance`** | **Modified** | B4 | #11 | Optional `ingredientId?`, `varianceType` |
| **`IngredientReceiptItem`** | **Modified** | B4 | #11 | Nullable `purchaseOrderItemId`, required/optional `ingredientId` (supports direct market buys without PO!) |
| **`InventoryBatch`** | **Modified** | B4, B6 | #11, #13 | `remainingQuantity`, `unitCost`, `purchaseOrderItemId?`, `status` (`InventoryBatchStatus`), `updatedAt`, `(ingredientId, expiryDate)` index |
| **`InventoryMovement`** | **Modified** | B4 | #11 | `batchId?`, `referenceType`, `referenceId`, `idempotencyKey @unique`, `balanceAfter?`, `InventoryMovementType.WASTAGE` |
| **`PurchaseOrder`** | **Modified** | B4, B6 | #11, #13 | `poNumber @unique`, `expectedDeliveryDate?`, `notes?`, `createdById?`, `updatedAt` |
| **`Wastage`** | **Modified** | B4 | #11 | Nullable `ingredientId`, optional `mealId?`/`productionTaskId?`/`inventoryBatchId?`/`orderId?`, `unit`, `cost`, `recordedById?`, expanded `WastageType` |
| **`PackagingConsumption`** | **Modified** | B4 | #11 | `unitCost`, `totalCost` snapshots |
| **`PackagingMovement`** | **Modified** | B4 | #11 | `reason?`, `recordedById?` |
| **`Payment`** | **Modified** | B5, B6 | #12, #13 | Drop `orderId @unique`; partial unique 1-captured index; nullable `providerPaymentId`, `providerOrderId?`, `idempotencyKey @unique`, `PaymentStatus`, `currency` (`VARCHAR(3) NOT NULL DEFAULT 'INR'`, `Payment_currency_supported_inr` `CHECK ("currency" = 'INR')`), `Decimal(12,2)`, `updatedAt` |
| **`PaymentDetail`** | **Modified** | B5 | #12 | `gatewayFee`, `gatewayTax` |
| **`Refund`** | **Modified** | B5, B6 | #12, #13 | `RefundStatus`, `reason?`, `ticketId?`, `approvedById?`, `Decimal(12,2)`, `updatedAt`; inherits ISO 4217 currency strictly from parent `Payment.currency` + 4-field duplicate-refund integrity check |
| **`Invoice`** | **Modified** | B5, B6 | #12, #13 | `invoiceNumber @unique`, `subtotal`, `taxAmount`, `discountAmount`, `dueDate?`, `pdfUrl?`, `InvoiceStatus`, `updatedAt` |
| **`Tax`** | **Modified** | B5 | #12 | `invoiceId?`, `orderId?`, `Tax_single_parent_chk` (`invoiceId` XOR `orderId`), expanded `TaxType` (`CGST`, `SGST`, `IGST`, `GST`, `STANDARD`) |
| **`Expense`** | **Modified** | B5 | #12 | Expanded `ExpenseCategory`, `isFixedCost`, `status` (`ExpenseStatus`), `reference?`, `recordedById?` |
| **`MealCosting`** | **Modified** | B5 | #12 | Preserve `cost Decimal(12,2)` (standard food cost per serving in INR); drop `mealId @unique`; add `effectiveFrom`, `effectiveTo?`, `isCurrent`, `costBreakdownJson?`, `calculatedById?` + partial unique active costing per meal |
| **`Coupon` & `CouponUsage`** | **Modified** | B5, C | #12, #14 | `Coupon`: `Decimal(12,2)`, `CouponDiscountType`, `updatedAt`, plus Wave C targeting/limits; `CouponUsage`: `discountApplied` |
| **`Notification` & `NotificationTemplate`** | **Modified** | B6, C | #13, #14 | `NotificationStatus` enum, `recipientPhone?`, `providerMessageId?`, `errorMessage?`, `retryCount`, `campaignId?`; `NotificationTemplate`: `@@unique([type, channel])`, `externalTemplateName?`, `language?`, `updatedAt` |
| **`FeedbackSuggestion`** | **Modified** | B6, C | #13, #14 | `FeedbackStatus` enum, `foodRating?`, `deliveryRating?`, `packagingRating?`, `serviceRating?`, `npsScore?`, `portionFeedback?`, `deliveryId?` |
| **`CustomerServiceTicket`** | **Modified** | C | #14 | `requestedAmount?`, `assignedToId?`, `slaDueAt?`, `escalatedAt?` |
| **`MarketingConsent`**, **`Referral`**, **`AddOn`** | **Modified** | C | #14 | `MarketingConsent` per-channel `@@unique([userId, channel])`; `Referral` `@@unique([referredUserId])` + `referralCodeUsed?`; `AddOn` `isActive`, `calories?`, `protein?` |

---

## 2. Existing Schema Baseline (Post-Phase 1.1)

Verified statically against [`prisma/schema.prisma`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/schema.prisma) and all 7 folders in `prisma/migrations/`:

- **Total Models:** **83** (82 initial/Phase-2 models − 2 retired `AdminUser`/`AdminSession` + 3 added `UserSession`/`AccountToken`/`StaffProfile`).
- **Total Enums:** **22** (`RoleName` [6 roles], `UserStatus`, `AccountTokenType`, `DeliveryPartnerStatus`, `PermissionAction`, plus 17 domain enums).
- **Existing Migrations (7):**
  1. `20260925162018_init_user_customer`
  2. `20260926193617_add_full_system_models`
  3. `20260927124309_add_feedback_suggestion`
  4. `20260929133641_add_phase_2_models`
  5. `20260929175400_complete_business_database_phase`
  6. `20260930073245_add_remaining_business_models`
  7. `20261128083300_unified_auth_and_rbac`
- **Verified Structural Debt in Current Schema:**
  - **61 of 100 foreign keys** have no index.
  - **12 models** still use untyped `status String`: `FeedbackSuggestion`, `Subscription`, `SubscriptionMealSelection`, `Order`, `Payment`, `Refund`, `KitchenBatch`, `Delivery`, `DeliveryAssignment`, `DeliveryStatusHistory`, `Notification`, `Invoice`.
  - **8 monetary columns** use unconstrained `DECIMAL(65,30)`: `MealPlan.price`, `Order.subtotal`, `Order.totalAmount`, `OrderItem.unitPrice`, `OrderItem.totalPrice`, `Payment.amount`, `Refund.amount`, `Coupon.discountValue`.
  - **1 float quantity column:** `MealIngredient.quantity` (`Float?`).
  - **51 models** lack `updatedAt`.
  - **3 placeholder 1-value enums:** `WastageType` (`UNKNOWN`), `ExpenseCategory` (`OTHER`), `TaxType` (`STANDARD`).
  - **Seed Compatibility:** `prisma/seed.ts` seeds `Role`, `Permission`, and `RolePermission` cleanly via `upsert`; Waves B1–B6 and C do not alter `Role` or `Permission` structures.

---

## 3. Audit Findings Verified Against Actual Schema & Menu PDF

Independent verification against `prisma/schema.prisma` confirmed every finding in `docs/DATABASE_COMPLETENESS_AUDIT.md`, plus **four nuanced implementation refinements** discovered during deep cross-checking:

1. **Duplicate Ingredient in Same Meal PDF Entry (Day 23 Dinner):**
   - Page 9 Day 23 Dinner lists `soya dry 18g` AND `+ mini soya tikka (soya dry 10g)` in the same meal. Because `MealIngredient` enforces `@@unique([mealId, ingredientId])`, either (a) the combined quantity (`28g`) with `prepNotes: "18g main + 10g mini soya tikka"` is stored, or (b) `MealIngredient` adds `componentRole String @default("MAIN")` inside `@@unique([mealId, ingredientId, componentRole])`. **Recommendation:** Adding `componentRole` (default `"MAIN"`) preserves exact sub-component clarity (e.g., `"MAIN"` vs `"SIDE_TIKKA"` vs `"GRAVY"`) without breaking normal 1-row-per-ingredient recipes!
2. **`IngredientReceiptItem` Forces `PurchaseOrderItem` (`B-019`/`B-024`):**
   - Currently `IngredientReceiptItem.purchaseOrderItemId` is non-null with no `ingredientId` column. Fresh produce in Indian vegetarian kitchens is frequently bought via direct market cash/UPI receipts without a formal PO. Making `purchaseOrderItemId` optional and adding `ingredientId` on `IngredientReceiptItem` resolves this cleanly.
3. **`Payment.providerPaymentId` Is Required & Unique (`B-004`):**
   - Currently `providerPaymentId String @unique` (non-null) prevents creating a `Payment` record in `INITIATED`/`PENDING` state before the gateway returns a payment ID (many gateways create a `providerOrderId` first and issue `providerPaymentId` only at capture/webhook!). Making `providerPaymentId` nullable (`String? @unique` — PostgreSQL allows multiple `NULL`s) and adding `providerOrderId String?` solves both initiation and retries cleanly.
4. **Prisma 7 Partial Unique Indexes & `CHECK` Constraints:**
   - Prisma Schema Language (PSL) does not natively express `WHERE ...` partial unique indexes (`Payment` one-captured-per-order, `Address` one-default-per-user, `Order` daily fulfillment idempotency, `MealCosting` one-current-per-meal) or `CHECK ("remainingQuantity" >= 0)`. We must handle these explicitly in migration SQL and verify `prisma migrate diff` behavior (see Section 10 Risk Assessment).

---

## 4. Wave-Wise Implementation Plan & Design Decisions (A – G)

### 4.1 Resolution of Mandatory Design Decisions (A – G)

#### Decision A: Payment Retries, Webhook Idempotency, Transaction Boundaries & Capture Protection
- **Problem:** `Payment.orderId @unique` blocks retrying a failed payment; global `@unique` on `providerEventId` can collide across providers; without DB guards + row/advisory locks + separate failure persistence, duplicate or concurrent webhooks can double-capture/double-refund an order or lose `FAILED` diagnostic telemetry on transaction rollback.
- **Solution:**
  1. Remove `@unique` from `Payment.orderId`; add `@@index([orderId, status])`.
  2. Replace `Payment.status String` with the 8-state `enum PaymentStatus { INITIATED PENDING AUTHORIZED CAPTURED FAILED EXPIRED PARTIALLY_REFUNDED REFUNDED }`. An `Order` is considered **paid ONLY when a `Payment` reaches `CAPTURED`** (never on `INITIATED`, `PENDING`, or `AUTHORIZED`).
  3. Make `Payment.providerPaymentId` nullable (`String? @unique`), add `providerOrderId String?` + `idempotencyKey String? @unique`, and add **`Payment.currency String @default("INR") @db.VarChar(3)`** (`VARCHAR(3) NOT NULL DEFAULT 'INR'`) enforced by **`Payment_currency_supported_inr`** (`CHECK ("currency" = 'INR')` — replacing format-only regex validation for initial launch so non-INR payments cannot be stored).
  4. **INR-Only Currency Validation, Refund Inheritance & Exact Financial Arithmetic Policy:**
     - `Payment.currency` is fixed strictly to `'INR'` at initial launch; `Refund` **inherits `'INR'` strictly from its original `Payment.currency` via the required `Refund.paymentId` FK** (no separate `Refund.currency` column that could drift; refunds cannot introduce a different currency and zero FX conversion is permitted).
     - All incoming gateway currencies are normalized (`UPPER(TRIM(payload.currency))`) and compared strictly against `Payment.currency` (`'INR'`). Any non-INR payment event (e.g., `'USD'`, `'EUR'`, missing currency) must **never** be accepted as a successful payment and fails via `tx_fail` to terminal `FAILED` (`CURRENCY_MISMATCH`, `nextRetryAt = NULL`) + immediate Admin/Finance alert.
     - All monetary comparisons use exact **`Prisma.Decimal`** / integer minor-unit (`BigInt` paise) arithmetic (**never** JavaScript `Number` floating-point arithmetic).
     - Expanding beyond `'INR'` later requires a deliberate future schema migration altering `Payment_currency_supported_inr` plus formal business-policy approval.
  5. Add a **PostgreSQL partial unique index** in Migration #12 SQL:
     ```sql
     CREATE UNIQUE INDEX "Payment_one_captured_per_order_key"
       ON "Payment" ("orderId")
       WHERE "status" IN ('CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED');
     ```
     *Why all three states are included:* Once a payment is `CAPTURED`, even a subsequent `PARTIALLY_REFUNDED` or `REFUNDED` transition still represents the settled payment slot for that order, blocking accidental duplicate capture while freely allowing unlimited `INITIATED`, `PENDING`, `AUTHORIZED`, `FAILED`, or `EXPIRED` attempts (`SQLSTATE 23505` on second capture).
  6. **Provider-Scoped Webhook Idempotency, 4-Field Duplicate-Refund Validation & Separate Claim-and-Lease Model (`PaymentWebhookEvent`):**
     - Enforce `@@unique([provider, providerEventId])`, `status WebhookEventStatus @default(RECEIVED)` (`RECEIVED`, `PROCESSING`, `PROCESSED`, `IGNORED`, `FAILED`), `retryCount Int @default(0)`, `maxAttempts Int @default(5)` (allowing **5 total processing attempts**: 1 initial attempt + up to 4 scheduled retries), `claimVersion Int @default(0)`, `nextRetryAt DateTime?`, `lastAttemptAt DateTime?`, `claimedBy String?`, `leaseExpiresAt DateTime?`, and optional `refundId String?` (`SET NULL`).
     - **Single Consistent Transaction Architecture (No Row Locks Held Across Transactions):**
       - **Ingress (`tx_ingress`) & Duplicate HTTP Acknowledgement:** Invalid HMAC signature → `401`/`400`; `tx_ingress` DB persistence error → `503`/`500` (gateway retries). Otherwise execute `INSERT INTO "PaymentWebhookEvent" (...) ON CONFLICT ("provider", "providerEventId") DO NOTHING RETURNING id` (`RECEIVED`, `retryCount = 0`, `claimVersion = 0`). Whether newly inserted (`RECEIVED`) or duplicate hitting any existing state (`PROCESSED`, `IGNORED`, `RECEIVED`, `PROCESSING`, or `FAILED`), **never insert a duplicate and return `200 OK`** acknowledging durable receipt—relying on the internal recovery worker to complete or retry unprocessed rows.
       - **Transaction A — Event Claim (`tx_claim`):** Discovers 1 eligible event (`RECEIVED` past grace window, retryable `FAILED` where `retryCount < maxAttempts AND nextRetryAt IS NOT NULL AND nextRetryAt <= NOW()`, or expired `PROCESSING` lease where `leaseExpiresAt < NOW()`) via `SELECT ... FOR UPDATE SKIP LOCKED`. Initial `RECEIVED` and retry `FAILED` claims do **not** increment `retryCount` (only `claimVersion` increments). Expired `PROCESSING` lease reclamation increments both `retryCount` and `claimVersion`, routing directly to terminal `FAILED` (`nextRetryAt = NULL`) + Admin/Finance alert if `retryCount + 1 >= maxAttempts`; otherwise sets `status = 'PROCESSING'`, `claimedBy = $workerId`, `leaseExpiresAt = NOW() + INTERVAL '5 minutes'`, `lastAttemptAt = NOW()`, and commits with **zero `Payment`/`Refund` mutations**.
       - **Transaction B — Event Processing (`tx_process`):** Following strict lock order (**1. `PaymentWebhookEvent` `FOR UPDATE` → 2. `pg_advisory_xact_lock(orderId)` → 3. `Payment` `FOR UPDATE`**), verifies active ownership (`status = 'PROCESSING' AND claimedBy = $workerId AND claimVersion = $expectedClaimVersion AND leaseExpiresAt > NOW()`). While Worker A holds that row lock inside active `tx_process`, Worker B's `FOR UPDATE SKIP LOCKED` skips the row even if `leaseExpiresAt` passes; if `tx_process` rolls back, the committed `PROCESSING` lease remains recoverable after `leaseExpiresAt` with `claimVersion` blocking stale Worker A writes. Applies strict `Payment`/`Refund`/`Order` transitions (including **4-field duplicate-refund verification**: same `paymentId`, exact `amount`, matching `Payment.currency`, and `providerRefundId` → `IGNORED`; mismatch on `paymentId`/`amount`/`currency` → terminal `FAILED` `REFUND_INTEGRITY_CONFLICT` + Admin/Finance alert without touching original `Refund`) and commits `PROCESSED` or `IGNORED` atomically.
       - **Transaction C — Failure (`tx_fail`):** When `tx_process` rolls back on error, a separate short `tx_fail` gated by `(status = 'PROCESSING', claimedBy, claimVersion)` increments `retryCount = retryCount + 1`, clears `claimedBy` and `leaseExpiresAt`, sets exponential backoff `nextRetryAt` only for **retryable transient errors** below `maxAttempts` (`retryCount + 1 < maxAttempts`), and sets `nextRetryAt = NULL` + Admin/Finance alert for **non-retryable permanent business-validation failures** or **exhausted attempts (`retryCount + 1 >= maxAttempts`)**. *(Full transition table, SQL, and Scenarios `W1`–`W11` in [`Final Technical Review – Revision 7`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-7), [`Final Technical Review – Revision 8`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-8), and [`Final Technical Review – Revision 9`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-9).)*

#### Decision B: Daily Subscription Orders, `ON DELETE RESTRICT` & Delivery-Window Granularity *(Locked)*
- **Problem:** `Order` cannot distinguish subscription checkout vs daily meal drops, lacks non-null guarantees for daily fulfillment keys, and using `ON DELETE SET NULL` on `Order.deliverySlotId` would directly contradict `CHECK ("deliverySlotId" IS NOT NULL)` for daily orders.
- **Solution:**
  1. Add `enum OrderType { SUBSCRIPTION_PURCHASE SUBSCRIPTION_RENEWAL DAILY_FULFILLMENT ONE_TIME COMPLIMENTARY_REPLACEMENT }`.
  2. Add on `Order`: `orderType OrderType @default(ONE_TIME)`, `subscriptionId String?`, `serviceDate DateTime? @db.Date`, `deliverySlotId String?` (**`ON DELETE RESTRICT`**, never `SET NULL`!), `isComplimentary Boolean @default(false)`, `sourceTicketId String?`. Historical `DeliverySlot` windows are soft-deactivated (`isActive = false`) instead of hard-deleted.
  3. Make `OrderItem.planId` nullable (`String?`) and add `mealSlot MealSlot?` so daily fulfillment items point directly to `Meal` + `MealSlot` without needing a dummy `planId`, while subscription purchase/renewal items point to `MealPlan`.
  4. Add a PostgreSQL **`CHECK` constraint** in Migration #9 SQL guaranteeing daily orders can never miss their composite key fields:
     ```sql
     ALTER TABLE "Order"
       ADD CONSTRAINT "Order_daily_fulfillment_required_fields"
       CHECK (
         "orderType" <> 'DAILY_FULFILLMENT'
         OR ("subscriptionId" IS NOT NULL AND "serviceDate" IS NOT NULL AND "deliverySlotId" IS NOT NULL)
       );
     ```
  5. Enforce **DB-level idempotency** via a clean partial unique index (no `COALESCE` or `NULL` ambiguity needed because of `Order_daily_fulfillment_required_fields`):
     ```sql
     CREATE UNIQUE INDEX "Order_daily_sub_slot_idempotency_key"
       ON "Order" ("subscriptionId", "serviceDate", "deliverySlotId")
       WHERE "orderType" = 'DAILY_FULFILLMENT';
     ```
     *Locked Business Decision #2 (Per-Window Granularity):* Daily order generation creates **one `DAILY_FULFILLMENT` order per delivery window** (e.g., `MORNING_BATCH` for Breakfast + Lunch and `EVENING_BATCH` for Snack + Dinner) sharing `(subscriptionId, serviceDate)` with distinct `deliverySlotId` values, while rerunning generation twice for the same slot is physically blocked (`SQLSTATE 23505`).

#### Decision C: 30-Day Vegetarian Menu Design (Locked Option B + Publication-Time Validation)
- **Relationship Chain:**
  `MenuCycle (1)` → `(N) MenuCycleDay (dayNumber: 1..30)` → `(N) MenuCycleItem (mealSlot: BREAKFAST | LUNCH | SNACK | DINNER, mealId, isDefault, sortOrder)` → `(1) Meal` (reusable master dish catalog).
- **Why No Duplication:** If `"Ajwain paneer mini parathas + mint curd"` appears on Day 1 Breakfast and is later reused on another cycle/day, only **one** `Meal` record exists; `MenuCycleItem` references `mealId` (plus `dayNotes` on `MenuCycleDay` capturing `"Friday: all four meals international; pack sauces separately"` or `"Dinner-only rice-and-dal bowl"`).
- **Locked Business Decision #1 (Option B):** `MenuCycleItem` enforces `@@unique([menuCycleDayId, mealSlot, mealId])` + partial unique `MenuCycleItem_one_default_per_slot_key` (`WHERE "isDefault" = true` — guarantees `<= 1` default per day+slot) + `sortOrder Int @default(0)` (allowing 1 default dish plus optional choice/swap dishes).
- **Publication-Time Exact-1-Default Validation Gate, Parent `FOR UPDATE` Locking & Published-Menu Policy:**
  - While `MenuCycle.status = 'DRAFT'`, admins can incrementally populate the 120 slots (`isDefault <= 1` guarded by `MenuCycleItem_one_default_per_slot_key`).
  - `MenuCycle` enforces `CHECK ("isActive" = false OR "status" = 'PUBLISHED')` (`MenuCycle_active_must_be_published`).
  - **Explicit Parent-Row Concurrency Locking (`SELECT ... FOR UPDATE`):** Both `publishMenuCycle` AND every mutation of `MenuCycleDay` / `MenuCycleItem` (insert, update, delete, or reparenting) lock the affected parent `MenuCycle` row(s) **`ORDER BY id ASC FOR UPDATE`** at the start of the database transaction before performing reads, policy checks, edits, or completeness validation—eliminating `READ COMMITTED` write skew between concurrent administrators.
  - Publishing (`DRAFT → PUBLISHED`) runs inside that locked transaction and verifies **all `cycleLengthDays` days (`1..30`) exist AND every `(menuCycleDayId, mealSlot)` pair across `('BREAKFAST', 'LUNCH', 'SNACK', 'DINNER')` has `COUNT(*) FILTER (WHERE "isDefault" = true) = 1`**, blocking incomplete publication with `INCOMPLETE_MENU_CYCLE`.
  - A PostgreSQL **`DEFERRABLE INITIALLY DEFERRED` constraint trigger (`trg_menu_cycle_published_defaults`)** on `MenuCycle`, `MenuCycleDay`, and `MenuCycleItem` resolves all affected `MenuCycle` IDs across `INSERT`, `UPDATE`, `DELETE`, and cross-day/cross-cycle reparenting, locks them `ORDER BY id ASC FOR UPDATE`, and enforces that no committed transaction can ever leave a `PUBLISHED` cycle missing any required day or default slot.
  - **Published Menu Policy:** Direct edits to `MenuCycleDay` / `MenuCycleItem` on a `PUBLISHED` cycle are **prohibited**; changes occur either via **Versioned Clone-to-Draft** (primary zero-downtime workflow for `isActive = true` menus, swapping `isActive` atomically with `ORDER BY id ASC FOR UPDATE`) or **Controlled Unpublish (`PUBLISHED → DRAFT`, allowed only when `isActive = false`) → Edit → Republish**.

#### Decision D: Recipes, Decimal Nutrition, Unit Conversions, Provenance & Deterministic `TO_TASTE` Rule *(Safeguards A–F)*
- **Decimal Nutrition:** Change `Meal.protein`, `Meal.carbs`, `Meal.fat` from `Int?` → `Decimal? @db.Decimal(6,2)` and add `Meal.fibre Decimal? @db.Decimal(6,2)` so PDF decimals (`34.7g`, `12.4g`, `91.7g`) store without rounding loss, plus `CHECK ("servingsPerRecipe" >= 1)` (`Meal_servings_positive`). Always preserve exact source menu ingredient quantities and `measurementState` values verbatim.
- **Verification Status, Basis State & Conversion Provenance:** Replace boolean `isNutritionVerified` on `Ingredient` with:
  - Per-100g nutrition provenance: `nutritionBasisState IngredientState @default(RAW)`, `nutritionStatus NutritionVerificationStatus @default(UNVERIFIED)`, `nutritionSource String?` alongside per-100g macros.
  - Density conversion provenance: `densityGramsPerMl Decimal? @db.Decimal(6,4)` (`CHECK > 0`), `densitySource String?`, `densityStatus NutritionVerificationStatus @default(UNVERIFIED)` (`CHECK ("densityStatus" <> 'NEEDS_RECALCULATION')`; `Ingredient_density_verified_requires_value` forbids `densityStatus = VERIFIED` unless `densityGramsPerMl > 0` AND `densitySource` is non-blank). Any change to `densityGramsPerMl` or `densitySource` automatically resets `densityStatus = UNVERIFIED` AND marks all affected `Meal.nutritionStatus = NEEDS_RECALCULATION`, while promotion to `VERIFIED` is restricted at the PostgreSQL boundary to raw-token `verify_ingredient_conversion_factor(p_raw_session_token)` (`SECURITY DEFINER` owned by `maushuu_conversion_verifier`) via `trg_ingredient_conversion_guard`, column-level `UPDATE` revocation, mandatory `REVOKE SELECT ("tokenHash") ON "UserSession"` from `maushuu_app_runtime`, and `trg_ingredient_conversion_invalidate_meals`.
  - Piece-weight conversion provenance: `gramsPerPiece Decimal? @db.Decimal(8,2)` (`CHECK > 0`), `gramsPerPieceSource String?`, `gramsPerPieceStatus NutritionVerificationStatus @default(UNVERIFIED)` (`CHECK ("gramsPerPieceStatus" <> 'NEEDS_RECALCULATION')`; `Ingredient_grams_per_piece_verified_requires_value` forbids `gramsPerPieceStatus = VERIFIED` unless `gramsPerPiece > 0` AND `gramsPerPieceSource` is non-blank). Any change to `gramsPerPiece` or `gramsPerPieceSource` automatically resets `gramsPerPieceStatus = UNVERIFIED` AND marks all affected `Meal.nutritionStatus = NEEDS_RECALCULATION`, while promotion to `VERIFIED` is restricted at the PostgreSQL boundary to raw-token `verify_ingredient_conversion_factor(p_raw_session_token)` (`SECURITY DEFINER` owned by `maushuu_conversion_verifier`) via `trg_ingredient_conversion_guard`, column-level `UPDATE` revocation, mandatory `REVOKE SELECT ("tokenHash") ON "UserSession"` from `maushuu_app_runtime`, and `trg_ingredient_conversion_invalidate_meals`.
- **Nutrition Calculation & Unit-Conversion Safeguards (Zero-Invention Policy):**
  - **A. Mass (`GRAM`, `KG`):** Exact mass conversion (`1 KG = 1000 GRAM`).
  - **B. Volume (`ML`, `LITER`, `TSP` = 5 mL, `TBSP` = 15 mL, `CUP` = 240 mL):** **Never** treat volume units as grams automatically. Volume-to-mass conversion contributes to a `VERIFIED` meal calculation **only** when `densityGramsPerMl > 0`, `densitySource` is populated, and `densityStatus = VERIFIED` (returning `MISSING_UNIT_CONVERSION_FACTOR` if missing, or `UNVERIFIED_UNIT_CONVERSION_FACTOR` if `PROVISIONAL`/`UNVERIFIED`, keeping calculation explicitly non-`VERIFIED`).
  - **C. Count (`PIECE`):** Converting `PIECE` quantities to mass for a `VERIFIED` meal calculation **only** proceeds when `gramsPerPiece > 0`, `gramsPerPieceSource` is populated, and `gramsPerPieceStatus = VERIFIED` (returning `MISSING_UNIT_CONVERSION_FACTOR` if missing, or `UNVERIFIED_UNIT_CONVERSION_FACTOR` if `PROVISIONAL`/`UNVERIFIED`, never inventing or marking the meal `VERIFIED`).
  - **D. Deterministic `TO_TASTE` Materiality Rule *(Pending Owner Decision `DEC-TO-TASTE-01`)*:** An ingredient marked `isToTaste = true` / `unit = TO_TASTE` must **never** receive an invented quantity or fabricated macro estimate:
    1. **Provably Zero-Macro (`Ingredient.nutritionStatus = VERIFIED` and all per-100g macros `= 0`, e.g., pure water/table salt):** Provably zero nutritional impact; does not block `VERIFIED`.
    2. **Missing or Unverified Ingredient Nutrition:** Potential nutritional contribution is unbounded → `Meal.nutritionStatus` **must remain `UNVERIFIED`** with **`UNMEASURED_TO_TASTE_UNBOUNDED_NUTRITION`**.
    3. **Non-Zero Verified Macros (e.g., oil, ghee, sugar, lemon juice, cheese):** Never assume negligibility without evidence → `Meal.nutritionStatus` **must remain `UNVERIFIED`** with **`UNMEASURED_TO_TASTE_MATERIALITY_UNAPPROVED`** unless replaced with a weighed quantity (**Option A**, active default) or covered by a future business-owner + nutritionist written materiality policy (**Option B**, flagged as **`DEC-TO-TASTE-01`** with zero invented numeric thresholds).
  - **E. State Conversion (`IngredientYieldFactor`):** Preparation changes differ sharply by method (`SOAKED` ~2.0–2.4x, `BOILED` ~2.5–3.0x, `ROASTED`/`SAUTEED` ~0.65–0.85x). Look up exact **verified** `(ingredientId, fromState = Ingredient.nutritionBasisState, toState = MealIngredient.measurementState)` `IngredientYieldFactor` (`CHECK ("yieldFactor" > 0)`, `CHECK ("fromState" <> "toState")`) and compute `equivalentBasisGrams = recipeGrams / yieldFactor`. **Never assume `1.0` or substitute another state's factor when missing/unverified** (`MISSING_OR_UNVERIFIED_YIELD_FACTOR`).
  - **F. Verification & Invalidation Gate (Locked Business Decision #5):** Calculated nutrition from BOM **NEVER** auto-sets `Meal.nutritionStatus = VERIFIED` and **never** invents ingredient data, densities, piece weights, calibration sources, yields, or macros. Editing `Ingredient` conversion value/source (`densityGramsPerMl`/`densitySource` or `gramsPerPiece`/`gramsPerPieceSource`) atomically resets the corresponding factor status to `UNVERIFIED` AND sets linked `Meal.nutritionStatus` rows to `NEEDS_RECALCULATION` inside the same database transaction (`trg_ingredient_conversion_guard` + `trg_ingredient_conversion_invalidate_meals`). Furthermore, ordinary application updates and direct SQL (`maushuu_app_runtime`) are prevented at the PostgreSQL boundary from reading `"UserSession"."tokenHash"` (`REVOKE SELECT ("tokenHash")`), inserting forged `"UserSession"` rows (`REVOKE INSERT ON "UserSession"`), reading `"User"."passwordHash"` (`REVOKE SELECT ("passwordHash")`), and setting or promoting `densityStatus` or `gramsPerPieceStatus` to `VERIFIED` via column-level `REVOKE UPDATE` plus `trg_ingredient_conversion_guard` (`CURRENT_USER = 'maushuu_conversion_verifier'`) — never relying on client-supplied `actorId`, freely writable session variables, or app-only separation. Session issuance is isolated to `maushuu_auth_issuer` via `public.issue_user_session(...)` after Argon2id verification (enforcing `status = 'ACTIVE'`, unlocked account, AND `mustChangePassword = false` via `pg_catalog.pg_advisory_xact_lock` + read-only `"User"` lookup — redirecting flagged accounts through a restricted `AccountToken` password-change flow); all `SECURITY DEFINER` and trigger functions enforce **`SET search_path = pg_catalog, public`** with explicit `public.*`/`pg_catalog.*` qualification (secured by `REVOKE CREATE ON SCHEMA public FROM PUBLIC` and Phase 3 cleanup), receive their `EXECUTE` ACLs before 3-phase `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier`, and execute under the placeholder-free Migration #8 SQL & corrected Single Authoritative Final Permission Block (verified via `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev18`, `V5C-Rev18`, `V8A-Rev18`, and `V8B-Rev18` using `aclexplode()` + `grantee = 0` for `PUBLIC`, global/schema `pg_default_acl`, `oidvectortypes(p.proargtypes)` type-only identity matching, explicit 10-table existence validation, and column-level `REFERENCES` reconciliation; account password-hash creation governed by `DEC-AUTH-REG-01`). Promotion to `VERIFIED` succeeds **only** through `public.verify_ingredient_conversion_factor(..., p_raw_session_token, ...)`, which hashes the opaque session token internally (`pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_raw_session_token, 'UTF8')), 'hex')`), validates unrevoked sliding/absolute session bounds + `ACTIVE` unlocked `User` (`mustChangePassword = false`), verifies verified seeded `prisma/seed.ts` RBAC (`MANAGE:kitchen.bom_ingredients`, granted solely to `ADMIN`), locks `public."Ingredient" FOR UPDATE`, confirms positive unchanged value/source, records `public."AuditLog"`, promotes status (never logging or returning the raw token), and fires `trg_ingredient_conversion_invalidate_meals`. Any change to `densityStatus` or `gramsPerPieceStatus` in **either direction** (including `UNVERIFIED → VERIFIED` and `PROVISIONAL → VERIFIED`), or edits to `Ingredient` per-100g nutrition/`nutritionSource`/`nutritionBasisState`, `MealIngredient`, or `IngredientYieldFactor`, invalidates all linked `Meal.nutritionStatus` rows to **`NEEDS_RECALCULATION`** in the same DB transaction; only explicit meal recalculation followed by explicit nutritionist/admin sign-off (`Meal.nutritionVerifiedById`, `Meal.nutritionVerifiedAt`, `AuditLog`) sets eligible meals to `VERIFIED`.

#### Decision E: Scheduled Batch Delivery (Not On-Demand Courier)
- **Model:** `DeliverySlot` defines **reusable daily windows** (e.g., `MORNING_BATCH` `07:00–09:30`, `cutoffMinutes: 1320` [10:00 PM prior day], `mealSlots: [BREAKFAST, LUNCH]`).
- **Batch Grouping:** `DeliveryBatch` (`batchCode @unique`, `deliveryDate @db.Date`, `deliverySlotId`, `deliveryZone?`, `deliveryPartnerId?`, `status: DeliveryBatchStatus`, `expectedCost`, `batchCost`, `dispatchedAt`, `completedAt`) groups N `Delivery` stops via `Delivery.deliveryBatchId` + `Delivery.stopSequence`.
- **Independent Stop Traceability:** Each `Delivery` still owns its own `orderId (@unique)`, `addressSnapshot (Json)`, `DeliveryStatus` (allowing Stop #1 to be `DELIVERED` while Stop #2 is `FAILED`), `DeliveryChecklist`, `DeliveryProof`, `DeliveryFailure`, and `DeliveryAttempt`. Assigning a `DeliveryPartner` on `DeliveryBatch` assigns the entire morning run (Breakfast + Lunch together) while `DeliveryAssignment` can remain for individual redeliveries or per-stop audit if needed.

#### Decision F: Inventory Traceability, Non-Null Batch Usage & Atomic FEFO Deduction *(Locked Shortage Block)*
- **End-to-End Traceability:**
  `PurchaseOrderItem` → `IngredientReceiptItem` (nullable `purchaseOrderItemId` + `ingredientId`) → `InventoryBatch` (`quantity Decimal(12,3)`, `remainingQuantity Decimal(12,3)`, `unit`, `unitCost Decimal(12,4)`, `CHECK ("remainingQuantity" >= 0)`) → consumed by `ProductionIngredientUsage` (**required non-null `inventoryBatchId`** with `ON DELETE RESTRICT`, `quantity Decimal(12,3)`, `expectedQuantity Decimal(12,3)`, `unit`, `unitCost Decimal(12,4)`, `@@unique([productionTaskId, ingredientId, inventoryBatchId])`, `CHECK ("quantity" > 0)`) / `Wastage` (`inventoryBatchId`, `cost`) / `StockTakeItem` (`varianceQuantity`) → every delta emits an append-only `InventoryMovement` (`batchId`, `referenceType`, `referenceId`, `idempotencyKey @unique`).
- **Why Non-Null `inventoryBatchId` Is Mandatory:** PostgreSQL treats `NULL` values as distinct in ordinary unique constraints (`NULL <> NULL`), so a nullable `inventoryBatchId` inside `@@unique([productionTaskId, ingredientId, inventoryBatchId])` would allow unlimited duplicate unbatched rows. Making `inventoryBatchId` required (`String`, `NOT NULL`, `ON DELETE RESTRICT`) ensures every FEFO deduction links cleanly to a real batch and blocks duplicate consumption rows at the database engine level.
- **Preventing Double Deduction & Shortage Block (Locked Business Decision #4):**
  1. `ProductionTask` carries `deductionStatus InventoryDeductionStatus @default(PENDING)` (`PENDING`, `DEDUCTED`, `REVERSED`).
  2. All production deduction steps execute inside **one atomic PostgreSQL transaction**: lock `ProductionTask` `FOR UPDATE` (return idempotently if `deductionStatus != PENDING`), convert recipe quantities into each ingredient's `baseUnit` (failing immediately with `MISSING_UNIT_CONVERSION_FACTOR` if conversion factor is missing), lock eligible `AVAILABLE` `InventoryBatch` rows (`ORDER BY "expiryDate" ASC NULLS LAST, "receivedAt" ASC FOR UPDATE`), **strictly verify `SUM(remainingQuantity) >= requiredQty` — if insufficient stock exists, rollback immediately with `INSUFFICIENT_INVENTORY_STOCK` until a receipt/`StockTake` records stock**, allocate FEFO slices, decrement `remainingQuantity` (`CHECK ("remainingQuantity" >= 0)` + transition to `DEPLETED` at `0`), insert `ProductionIngredientUsage` and `InventoryMovement` (`idempotencyKey @unique`), and update `ProductionTask.deductionStatus = 'DEDUCTED'`.

#### Decision G: Historical Snapshot Preservation, `Tax` Ownership & Exact Food Costing Formula
- **`Order`:** Stores `deliveryAddressSnapshot Json?` once confirmed/generated; future edits to `Address` never alter past orders.
- **`OrderItem`:** Stores `mealNameSnapshot String?` and `nutritionSnapshot Json?` at order creation; future edits to `Meal` macros/names never rewrite past order history.
- **`Delivery`:** Stores `addressSnapshot Json?` at dispatch/cutoff.
- **`Invoice` & `Tax` Exclusive Ownership:** `Invoice` stores `invoiceNumber @unique`, `subtotal`, `taxAmount`, `discountAmount`, `totalAmount`. Each `Tax` line (`CGST`/`SGST`/`IGST`) must belong to **either** an `Invoice` **or** an `Order` (never neither and never both simultaneously via `Tax_single_parent_chk`). Pre-invoice quotes/orders may carry tentative `Tax` on `orderId` (`invoiceId IS NULL`); once an `Invoice` is issued, GST breakdown `Tax` rows belong strictly to `invoiceId` (`orderId IS NULL`) while `Order.taxAmount` preserves the order-level tax summary, preventing financial report double-counting.
- **`CouponUsage`:** Stores `discountApplied Decimal(12,2)`.
- **`PackagingConsumption`:** Stores `unitCost` and `totalCost` snapshots.
- **`MealCosting` & Exact Standard vs Actual Food Costing Formula:** Drops `mealId @unique` while preserving existing `MealCosting.cost Decimal(12,2)` (standard food cost per **1 serving** in INR), adding `effectiveFrom`, `effectiveTo?`, `isCurrent Boolean @default(true)`, `costBreakdownJson Json?`, and `calculatedById String?` with partial unique index `WHERE "isCurrent" = true`. Every `IngredientPriceHistory` (`unit` normalized to `Ingredient.baseUnit`) or BOM update closes the old record (`isCurrent = false`, `effectiveTo = NOW()`) and inserts a new active `MealCosting`.
  - **Unit Normalization:** Both `InventoryBatch.unit` and `ProductionIngredientUsage.unit` are normalized to `Ingredient.baseUnit`, and both `InventoryBatch.unitCost` and `ProductionIngredientUsage.unitCost` store **INR per 1 `Ingredient.baseUnit`** (`Decimal(12,4)`).
  - **Line Actual Ingredient Cost:** `line_cost = ProductionIngredientUsage.quantity * ProductionIngredientUsage.unitCost`
  - **Total Actual Ingredient Cost (Task Level):** `total_actual_ingredient_cost = SUM(ProductionIngredientUsage.quantity * ProductionIngredientUsage.unitCost)` across all rows for `productionTaskId`
  - **Actual Cost per Produced Meal Serving:** `actual_cost_per_meal = ROUND(total_actual_ingredient_cost / ProductionTask.actualQuantity, 2)` (requires `ProductionTask.actualQuantity > 0`)
  - **Standard vs Actual Cost Variance per Serving:** `unit_cost_variance = actual_cost_per_meal - active_MealCosting.cost` (both in **INR per 1 meal serving**)

---

## 5. Exact Proposed New Model Specifications

### 5.1 Wave B2 New Models (Migration #8)

```prisma
enum MealSlot {
  BREAKFAST
  LUNCH
  SNACK
  DINNER
}

enum DietaryType {
  PURE_VEG
  JAIN
  VEGAN
}

enum NutritionVerificationStatus {
  UNVERIFIED
  PROVISIONAL
  VERIFIED
  NEEDS_RECALCULATION
}

enum MeasurementUnit {
  GRAM
  KG
  ML
  LITER
  PIECE
  TSP
  TBSP
  CUP
  TO_TASTE
}

enum IngredientState {
  RAW
  DRY
  SOAKED
  BOILED
  COOKED
  ROASTED
  SAUTEED
  PREPARED
}

enum MenuCycleStatus {
  DRAFT
  PUBLISHED
  ARCHIVED
}

model MenuCycle {
  id              String          @id @default(uuid())
  name            String          @unique
  description     String?
  cycleLengthDays Int             @default(30)
  status          MenuCycleStatus @default(DRAFT)
  isActive        Boolean         @default(false) // CHECK ("isActive" = false OR "status" = 'PUBLISHED')
  publishedAt     DateTime?
  publishedById   String?
  effectiveFrom   DateTime?       @db.Date
  effectiveTo     DateTime?       @db.Date
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt
  publishedBy     User?           @relation("MenuCyclePublishedBy", fields: [publishedById], references: [id], onDelete: SetNull)
  days            MenuCycleDay[]

  @@index([status, isActive])
  @@index([publishedById])
}

model MenuCycleDay {
  id           String          @id @default(uuid())
  menuCycleId  String
  dayNumber    Int             // 1..30 (CHECK 1 <= dayNumber <= 30)
  weekdayLabel String?         // Mon, Tue, Wed, Thu, Fri, Sat, Sun
  dayNotes     String?         // e.g. "Friday: all four meals international; pack sauces separately"
  createdAt    DateTime        @default(now())
  updatedAt    DateTime        @updatedAt
  menuCycle    MenuCycle       @relation(fields: [menuCycleId], references: [id], onDelete: Cascade)
  items        MenuCycleItem[]

  @@unique([menuCycleId, dayNumber])
  @@index([menuCycleId])
}

model MenuCycleItem {
  id             String       @id @default(uuid())
  menuCycleDayId String
  mealSlot       MealSlot
  mealId         String
  isDefault      Boolean      @default(true) // <=1 true via MenuCycleItem_one_default_per_slot_key; =1 on PUBLISHED cycles via publication gate & trigger
  sortOrder      Int          @default(0)
  itemNotes      String?
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt
  menuCycleDay   MenuCycleDay @relation(fields: [menuCycleDayId], references: [id], onDelete: Cascade)
  meal           Meal         @relation(fields: [mealId], references: [id], onDelete: Restrict)

  @@unique([menuCycleDayId, mealSlot, mealId]) // Option B (Approved & Locked)
  @@index([menuCycleDayId, mealSlot, sortOrder])
  @@index([mealId])
}

model IngredientYieldFactor {
  id           String                      @id @default(uuid())
  ingredientId String
  fromState    IngredientState
  toState      IngredientState
  yieldFactor  Decimal                     @db.Decimal(6, 3) // CHECK ("yieldFactor" > 0) AND CHECK ("fromState" <> "toState")
  source       String?
  status       NutritionVerificationStatus @default(UNVERIFIED)
  notes        String?
  createdAt    DateTime                    @default(now())
  updatedAt    DateTime                    @updatedAt
  ingredient   Ingredient                  @relation(fields: [ingredientId], references: [id], onDelete: Cascade)

  @@unique([ingredientId, fromState, toState])
  @@index([ingredientId])
}

model IngredientAllergen {
  id           String     @id @default(uuid())
  ingredientId String
  allergenId   String
  notes        String?
  createdAt    DateTime   @default(now())
  ingredient   Ingredient @relation(fields: [ingredientId], references: [id], onDelete: Cascade)
  allergen     Allergen   @relation(fields: [allergenId], references: [id], onDelete: Cascade)

  @@unique([ingredientId, allergenId])
  @@index([allergenId])
}
```

### 5.2 Wave B1 New Model (Migration #9)

```prisma
model OrderStatusHistory {
  id          String      @id @default(uuid())
  orderId     String
  status      OrderStatus
  notes       String?
  changedById String?
  changedAt   DateTime    @default(now())
  order       Order       @relation(fields: [orderId], references: [id], onDelete: Cascade)
  changedBy   User?       @relation("OrderStatusChangedBy", fields: [changedById], references: [id], onDelete: SetNull)

  @@index([orderId, changedAt])
  @@index([changedById])
}
```

### 5.3 Wave B3 New Model (Migration #10)

```prisma
enum DeliveryBatchStatus {
  PLANNED
  ASSIGNED
  DISPATCHED
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum DeliveryStatus {
  PENDING
  BATCHED
  DISPATCHED
  IN_TRANSIT
  DELIVERED
  FAILED
  CANCELLED
}

enum DeliveryProofType {
  PHOTO
  OTP
  SIGNATURE
  HAND_DELIVERED
}

model DeliveryBatch {
  id                String              @id @default(uuid())
  batchCode         String              @unique
  deliveryDate      DateTime            @db.Date
  deliverySlotId    String
  deliveryPartnerId String?
  deliveryZone      String?
  status            DeliveryBatchStatus @default(PLANNED)
  expectedCost      Decimal?            @db.Decimal(12, 2)
  batchCost         Decimal?            @db.Decimal(12, 2)
  notes             String?
  dispatchedAt      DateTime?
  completedAt       DateTime?
  createdAt         DateTime            @default(now())
  updatedAt         DateTime            @updatedAt
  slot              DeliverySlot        @relation(fields: [deliverySlotId], references: [id], onDelete: Restrict)
  deliveryPartner   DeliveryPartner?    @relation(fields: [deliveryPartnerId], references: [id], onDelete: SetNull)
  deliveries        Delivery[]

  @@index([deliveryDate, deliverySlotId])
  @@index([deliveryPartnerId, deliveryDate])
  @@index([status])
}
```

### 5.4 Wave B4 New Models (Migration #11)

```prisma
enum StockTakeStatus {
  DRAFT
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum InventoryDeductionStatus {
  PENDING
  DEDUCTED
  REVERSED
}

model StockTake {
  id            String          @id @default(uuid())
  referenceCode String          @unique
  countedAt     DateTime        @default(now())
  status        StockTakeStatus @default(DRAFT)
  notes         String?
  conductedById String?
  createdAt     DateTime        @default(now())
  updatedAt     DateTime        @updatedAt
  conductedBy   User?           @relation("StockTakeConductedBy", fields: [conductedById], references: [id], onDelete: SetNull)
  items         StockTakeItem[]

  @@index([status, countedAt])
  @@index([conductedById])
}

model StockTakeItem {
  id               String          @id @default(uuid())
  stockTakeId      String
  ingredientId     String
  inventoryBatchId String?
  systemQuantity   Decimal         @db.Decimal(12, 3)
  countedQuantity  Decimal         @db.Decimal(12, 3)
  varianceQuantity Decimal         @db.Decimal(12, 3)
  unit             MeasurementUnit
  reason           String?
  createdAt        DateTime        @default(now())
  stockTake        StockTake       @relation(fields: [stockTakeId], references: [id], onDelete: Cascade)
  ingredient       Ingredient      @relation(fields: [ingredientId], references: [id], onDelete: Restrict)
  inventoryBatch   InventoryBatch? @relation(fields: [inventoryBatchId], references: [id], onDelete: Restrict)

  @@index([stockTakeId])
  @@index([ingredientId])
  @@index([inventoryBatchId])
}
```

### 5.5 Wave B5 New Models (Migration #12)

```prisma
enum WebhookEventStatus {
  RECEIVED
  PROCESSING
  PROCESSED
  IGNORED
  FAILED
}

enum SupplierPayableStatus {
  UNPAID
  PARTIALLY_PAID
  PAID
  OVERDUE
  CANCELLED
}

model PaymentWebhookEvent {
  id              String             @id @default(uuid())
  provider        String
  providerEventId String
  eventType       String
  status          WebhookEventStatus @default(RECEIVED)
  retryCount      Int                @default(0)
  maxAttempts     Int                @default(5) // 5 total processing attempts: 1 initial attempt + up to 4 scheduled retries
  claimVersion    Int                @default(0)
  nextRetryAt     DateTime?
  lastAttemptAt   DateTime?
  claimedBy       String?
  leaseExpiresAt  DateTime?
  paymentId       String?
  refundId        String?
  payload         Json
  processedAt     DateTime?
  processingError String?
  receivedAt      DateTime           @default(now())
  updatedAt       DateTime           @updatedAt
  payment         Payment?           @relation(fields: [paymentId], references: [id], onDelete: SetNull)
  refund          Refund?            @relation(fields: [refundId], references: [id], onDelete: SetNull)

  @@unique([provider, providerEventId])
  @@index([provider, eventType])
  @@index([status, receivedAt])
  @@index([status, nextRetryAt, receivedAt])
  @@index([status, leaseExpiresAt])
  @@index([paymentId])
  @@index([refundId])
}

model SupplierPayable {
  id                   String                @id @default(uuid())
  supplierId           String
  purchaseOrderId      String?
  vendorInvoiceNumber  String?
  totalAmount          Decimal               @db.Decimal(12, 2)
  paidAmount           Decimal               @default(0) @db.Decimal(12, 2)
  status               SupplierPayableStatus @default(UNPAID)
  issuedAt             DateTime              @default(now())
  dueDate              DateTime?             @db.Date
  paidAt               DateTime?
  notes                String?
  createdAt            DateTime              @default(now())
  updatedAt            DateTime              @updatedAt
  supplier             Supplier              @relation(fields: [supplierId], references: [id], onDelete: Restrict)
  purchaseOrder        PurchaseOrder?        @relation(fields: [purchaseOrderId], references: [id], onDelete: SetNull)

  @@index([supplierId, status])
  @@index([purchaseOrderId])
  @@index([dueDate])
}
```

### 5.6 Wave C New Models (Deferred / Migration #14)

```prisma
model FaqItem {
  id          String   @id @default(uuid())
  category    String
  question    String
  answer      String
  sortOrder   Int      @default(0)
  isPublished Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([category, isPublished, sortOrder])
}

model KitchenCapacityConfig {
  id            String    @id @default(uuid())
  mealSlot      MealSlot?
  maxMealsPerDay Int
  effectiveFrom DateTime  @db.Date
  effectiveTo   DateTime? @db.Date
  notes         String?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  @@index([effectiveFrom, effectiveTo])
}

model PhoneOtpVerification {
  id          String    @id @default(uuid())
  userId      String
  phone       String
  otpHash     String
  attempts    Int       @default(0)
  maxAttempts Int       @default(5)
  expiresAt   DateTime
  verifiedAt  DateTime?
  createdAt   DateTime  @default(now())
  user        User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
  @@index([expiresAt])
}
```

---

## 6. Exact Field-Level Modifications (14-Attribute Specifications by Wave)

*(All 14 required attributes per proposed field change: `1. Wave` · `2. Req IDs` · `3. Model` · `4. Field` · `5. Prisma Type` · `6. PostgreSQL Type` · `7. Req/Opt` · `8. Default` · `9. PK/Unique/Index` · `10. Relation & FK Action` · `11. Reason` · `12. Dependencies` · `13. Migration Risk` · `14. Validation Test`.)*

### 6.1 Wave B1 – Orders & Subscriptions (Migration #9)

| Wave | Req IDs | Model | Field | Prisma Type | PG Type | Req/Opt | Default | PK/Unique/Index | Relation & FK Action | Reason | Dependencies | Risk | Validation Test |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B1 | B-008, C-006 | `CustomerPreference` | `customerId` | `String` | `TEXT` | Req | — | Drop `@unique`; `@@unique([customerId, preferenceKey])`; `@@index([customerId])` | `CustomerProfile.id` (`CASCADE`) | Allow multiple preference keys per customer | Update `CustomerProfile.customerPreferences[]` | Zero (0 rows) | Insert 2 preference keys (`diet`, `spice`) for 1 customer → succeeds; duplicate key → fails |
| B1 | B-104, C-004 | `SubscriptionPause` | `subscriptionId` | `String` | `TEXT` | Req | — | Drop `@unique`; `@@index([subscriptionId, pausedFrom])` | `Subscription.id` (`CASCADE`) | Allow pausing subscription multiple times | Update `Subscription.subscriptionPauses[]` | Zero (0 rows) | Insert 2 pauses for 1 subscription → succeeds |
| B1 | C-004 | `SubscriptionPause` | `status`, `createdAt`, `updatedAt` | `PauseStatus`, `DateTime`, `DateTime` | `PauseStatus`, `TIMESTAMP(3)` | Req | `ACTIVE`, `now()`, `@updatedAt` | `@@index([status])` | — | Track pause cancellation/completion & timestamps | `enum PauseStatus { ACTIVE CANCELLED COMPLETED }` | Zero | Create pause → defaults `ACTIVE`, updates timestamp on edit |
| B1 | B-002, C-002, C-005 | `Subscription` | `defaultAddressId`, `defaultDeliverySlotId` | `String?`, `String?` | `TEXT` | Opt | `NULL` | `@@index([defaultAddressId])`, `@@index([defaultDeliverySlotId])` | `Address.id` (`RESTRICT`), `DeliverySlot.id` (`RESTRICT`) | Store subscriber's default address & morning/evening batch slot; disallow hard-deleting referenced slots (use `isActive=false`) | `Address`, `DeliverySlot` (Wave B3/existing) | Zero | Attempting to delete a referenced `DeliverySlot` or `Address` fails FK `23503`; soft deactivation (`isActive=false`) succeeds |
| B1 | B-002, B-102, B-146, C-020 | `Subscription` | `status`, `autoRenew`, `nextRenewalDate`, `calorieTarget`, `proteinTarget` | `SubscriptionStatus`, `Boolean`, `DateTime?`, `Int?`, `Decimal?` | `SubscriptionStatus`, `BOOLEAN`, `DATE`, `INTEGER`, `DECIMAL(6,2)` | Req / Opt | `ACTIVE`, `false`, `NULL` | `@@index([status, endDate])`, `@@index([userId])`, `@@index([planId])` | `User.id` (`RESTRICT`), `MealPlan.id` (`RESTRICT`) | Typed status, renewal reminders, macro targets | `enum SubscriptionStatus { PENDING ACTIVE PAUSED EXPIRED CANCELLED }` | Zero | Test status enum validation & renewal date query |
| B1 | B-010, C-004, C-019 | `SubscriptionMealSelection` | `mealSlot`, `status`, `modificationId`, `cancelledAt`, `cancellationReason`, `updatedAt` | `MealSlot`, `MealSelectionStatus`, `String?`, `DateTime?`, `String?`, `DateTime` | `MealSlot`, `MealSelectionStatus`, `TEXT`, `TIMESTAMP(3)`, `TEXT`, `TIMESTAMP(3)` | Req / Opt | `status=PENDING`, `@updatedAt` | `@@unique([subscriptionId, deliveryDate, mealSlot])`, `@@index([deliveryDate, status])`, `@@index([mealId])` | `MealModification.id` (`SET NULL`) | Per-slot selection, pre-cutoff skip/cancel, customization link | `MealSlot` (Wave B2), `MealModification` | Zero | Two selections on same date with different slots succeed; same slot fails |
| B1 | B-001, B-009, B-058, B-059, B-096 | `Order` | `orderType`, `subscriptionId`, `serviceDate`, `deliverySlotId`, `status`, `isComplimentary`, `sourceTicketId`, `deliveryAddressSnapshot` | `OrderType`, `String?`, `DateTime?`, `String?`, `OrderStatus`, `Boolean`, `String?`, `Json?` | `OrderType`, `TEXT`, `DATE`, `TEXT`, `OrderStatus`, `BOOLEAN`, `TEXT`, `JSONB` | Req / Opt | `ONE_TIME`, `RECEIVED`, `false` | `CHECK` `Order_daily_fulfillment_required_fields`; Partial unique `Order_daily_sub_slot_idempotency_key`; `@@index([userId, createdAt])`, `@@index([subscriptionId, serviceDate])`, `@@index([status, serviceDate])` | `Subscription.id` (`RESTRICT`), `DeliverySlot.id` (`RESTRICT`), `CustomerServiceTicket.id` (`SET NULL`) | Idempotent daily meal order generation per slot window, DB check rejecting incomplete daily orders (`ON DELETE RESTRICT` prevents `CHECK` conflict), address snapshot | `OrderType`, `OrderStatus`, `DeliverySlot` | Zero | Missing `deliverySlotId` on `DAILY_FULFILLMENT` fails `23514`; duplicate `(subscriptionId, serviceDate, deliverySlotId)` fails `23505`; deleting used `DeliverySlot` fails `23503` |
| B1 | B-001, B-059, B-083 | `OrderItem` | `planId`, `mealSlot`, `mealNameSnapshot`, `nutritionSnapshot`, `modificationId` | `String?`, `MealSlot?`, `String?`, `Json?`, `String?` | `TEXT`, `MealSlot`, `TEXT`, `JSONB`, `TEXT` | Opt | `NULL` | `@@index([orderId])`, `@@index([planId])`, `@@index([mealId])` | `MealPlan.id` (`RESTRICT`), `MealModification.id` (`SET NULL`) | Allow daily meal items without dummy `planId`; preserve historical meal name & macros | `MealSlot` (Wave B2) | Zero | Create daily `OrderItem` with `planId=null`, `mealId` set, `mealSlot=BREAKFAST` |
| B1 | B-001 | `OrderChannel` | `channel` (`OrderChannelType`) | `OrderChannelType` | `OrderChannelType` | Req | — | `@unique(orderId)` | `Order.id` (`CASCADE`) | Add `WHATSAPP` & `MANUAL` channels | `ALTER TYPE "OrderChannelType" ADD VALUE ...` | Zero | Create `OrderChannel` with `WHATSAPP` & `MANUAL` |
| B1 | B-095, C-034 | `OrderCancellation` | `orderStatusAtCancellation`, `cancelledById` | `OrderStatus?`, `String?` | `OrderStatus`, `TEXT` | Opt | `NULL` | `@@index([cancelledById])` | `User.id` (`SET NULL`) | Know production stage at cancel time for loss calc & actor audit | `OrderStatus`, `User` | Zero | Record cancellation with prior status & user FK |
| B1 | B-002 | `MealPlan` | `includedMealSlots`, `mealsPerDay` | `MealSlot[]`, `Int?` | `"MealSlot"[]`, `INTEGER` | Req/Opt | `[]` | — | — | Define which slots (BF/Lunch/Snack/Dinner) a plan includes | `MealSlot` (Wave B2) | Zero | Create plan with `[BREAKFAST, LUNCH]` |

### 6.2 Wave B2 – Menu, Recipes, Nutrition & Allergens (Migration #8)

| Wave | Req IDs | Model | Field | Prisma Type | PG Type | Req/Opt | Default | PK/Unique/Index | Relation & FK Action | Reason | Dependencies | Risk | Validation Test |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B2 | Menu #11–14 | `Meal` | `protein`, `carbs`, `fat`, `fibre` | `Decimal?` | `DECIMAL(6,2)` | Opt | `NULL` | — | — | Preserve PDF decimals (`34.7g` protein, `12.4g` fibre) | None | Zero (0 rows) | Insert `protein=34.70`, `fibre=12.40` → read back exact |
| B2 | Menu #15–16 | `Meal` | `nutritionStatus`, `nutritionSource`, `nutritionVerifiedAt`, `nutritionVerifiedById`, `nutritionReviewNotes` | `NutritionVerificationStatus`, `String?`, `DateTime?`, `String?`, `String?` | `NutritionVerificationStatus`, `TEXT`, `TIMESTAMP(3)`, `TEXT`, `TEXT` | Req / Opt | `UNVERIFIED` | `@@index([nutritionStatus])`, `@@index([nutritionVerifiedById])` | `nutritionVerifiedBy → User.id` (`SET NULL`) | Track `UNVERIFIED` (25/30 PDF days) vs `PROVISIONAL` (5/30) vs `VERIFIED` & brand sources | `NutritionVerificationStatus` | Zero | Confirm new meal defaults to `UNVERIFIED` |
| B2 | B-015, Menu #3, #9, #18–21 | `Meal` | `dietaryType`, `defaultMealSlot`, `servingSizeGrams`, `servingsPerRecipe`, `prepInstructions`, `packagingInstructions`, `storageInstructions`, `deliveryNotes` | `DietaryType`, `MealSlot?`, `Int?`, `Int`, `String?`, `String?`, `String?`, `String?` | `DietaryType`, `MealSlot`, `INTEGER`, `INTEGER`, `TEXT`, `TEXT`, `TEXT`, `TEXT` | Req / Opt | `PURE_VEG`, `1` | `CHECK ("servingsPerRecipe" >= 1)` (`Meal_servings_positive`); `@@index([dietaryType, isActive])` | — | Strictly vegetarian (`PURE_VEG`/`JAIN`/`VEGAN`), positive recipe yield, prep/pack/storage/delivery notes | `DietaryType`, `MealSlot` | Zero | `servingsPerRecipe = 0` rejected with `23514`; `EGGETARIAN` absent from enum |
| B2 | Menu #4, #6, #10–14 | `Ingredient` | `baseUnit`, `brandName`, `category`, `caloriesPer100`, `proteinPer100`, `carbsPer100`, `fatPer100`, `fibrePer100`, `nutritionBasisState`, `nutritionStatus`, `nutritionSource`, `densityGramsPerMl`, `densitySource`, `densityStatus`, `gramsPerPiece`, `gramsPerPieceSource`, `gramsPerPieceStatus`, `expectedWastagePct` | `MeasurementUnit`, `String?`, `String?`, `Decimal?`×5, `IngredientState`, `NutritionVerificationStatus`, `String?`, `Decimal?`, `String?`, `NutritionVerificationStatus`, `Decimal?`, `String?`, `NutritionVerificationStatus`, `Decimal?` | `MeasurementUnit`, `TEXT`×2, `DECIMAL(8,2)`, `DECIMAL(6,2)`×4, `IngredientState`, `NutritionVerificationStatus`, `TEXT`, `DECIMAL(6,4)`, `TEXT`, `NutritionVerificationStatus`, `DECIMAL(8,2)`, `TEXT`, `NutritionVerificationStatus`, `DECIMAL(5,2)` | Req / Opt | `GRAM`, `RAW`, `UNVERIFIED`, `UNVERIFIED`, `UNVERIFIED` | `CHECK` `Ingredient_density_positive`, `Ingredient_grams_per_piece_positive`, `Ingredient_density_verified_requires_value`, `Ingredient_grams_per_piece_verified_requires_value`; Triggers `trg_ingredient_conversion_guard` & `trg_ingredient_conversion_invalidate_meals`; Functions `public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)`, `public.authenticate_user_session(TEXT)`, `public.issue_user_session(TEXT, TEXT, TEXT, TEXT)` (`SET search_path = pg_catalog, public`, explicit `public.*`/`pg_catalog.*` qualification, `mustChangePassword = false` + `pg_catalog.pg_advisory_xact_lock`); placeholder-free Migration #8 SQL; 3-Phase `OWNER TO maushuu_conversion_verifier` + Phase 3 cleanup; corrected Single Authoritative Final Permission Block (`REVOKE UPDATE ("densityStatus", "gramsPerPieceStatus")` on `"Ingredient"`, no non-existent `"description"` column, grant-ordered `UserSession` isolation, `maushuu_conversion_verifier` `SELECT ("id","status","lockedUntil","mustChangePassword")` on `"User"`, zero `passwordHash` to runtime); `@@index([category])`, `@@index([nutritionStatus])` | `allergens IngredientAllergen[]`, `yieldFactors IngredientYieldFactor[]` | Per-100g macros, basis state (`RAW`/`DRY`), verification status & source, density/piece conversion factors + `source` + `status` (`UNVERIFIED`/`PROVISIONAL`/`VERIFIED`) with automatic `UNVERIFIED` reset on value/source edits, isolated session issuance (`maushuu_auth_issuer` with restricted forced-password-change flow), mandatory raw-token DB authorization boundary (`maushuu_conversion_verifier`) + executable 3-phase `OWNER TO` transfer + bidirectional meal invalidation, state-specific yield relation & wastage | `MeasurementUnit`, `IngredientState`, `NutritionVerificationStatus`, `IngredientYieldFactor`, `User`, `UserSession`, `AccountToken`, `UserRole`, `RolePermission`, `Permission`, `AuditLog` | Zero | `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev18`, `V5C-Rev18` & `V8A`/`V8B-Rev18` verify all 10 tables exist, exact columns (`SELECT`/`INSERT`/`UPDATE`/`REFERENCES`), `PUBLIC` ACL (`grantee = 0`) + global/schema `pg_default_acl`, type-only `oidvectortypes()` signatures & overloads, `pg_proc.proowner`, `SET search_path = pg_catalog, public`, and `public` `CREATE = false`; `maushuu_app_runtime` denied `"User"."passwordHash"` & `"UserSession"` `INSERT`/`tokenHash` (`42501`); 3-phase `OWNER TO` succeeds & Phase 3 revokes `SET ROLE` from `migration_owner`; `mustChangePassword=true` blocks normal session (`42501`); direct SQL promotion rejected (`42501`); authorized `ADMIN` (`MANAGE:kitchen.bom_ingredients`) promotes + writes `AuditLog` + invalidates meals (`Scenarios N1–N30`) |
| B2 | B-012, B-028, Menu #5–8 | `MealIngredient` | `quantity`, `unit`, `measurementState`, `componentRole`, `isToTaste`, `prepNotes`, `sortOrder`, `updatedAt` | `Decimal`, `MeasurementUnit`, `IngredientState`, `String`, `Boolean`, `String?`, `Int`, `DateTime` | `DECIMAL(10,3)`, `MeasurementUnit`, `IngredientState`, `TEXT`, `BOOLEAN`, `TEXT`, `INTEGER`, `TIMESTAMP(3)` | Req / Opt | `0`, `GRAM`, `RAW`, `"MAIN"`, `false`, `0`, `@updatedAt` | Replace `@@unique([mealId, ingredientId])` with `@@unique([mealId, ingredientId, componentRole])`; `@@index([ingredientId])` | `Meal.id` (`CASCADE`), `Ingredient.id` (`RESTRICT`) | Exact decimal BOM preserving source menu quantities/states (`0g` oil, `DRY`/`SOAKED`/`COOKED`, `TO_TASTE` never invented — deterministic materiality rule `DEC-TO-TASTE-01`), `prepNotes` | `MeasurementUnit`, `IngredientState` | Zero | Store Day 5 `oil 0g` + `lemon` (`isToTaste=true`) + Day 23 `MAIN` & `MINI_TIKKA` soya; zero-macro verified `TO_TASTE` allowed, unbounded/non-zero keeps meal `UNVERIFIED` (`UNMEASURED_TO_TASTE_*`) |
| B2 | B-008, C-006 | `MealModification` | `caloriesDelta`, `proteinDelta`, `carbsDelta`, `fatDelta`, `fibreDelta`, `priceDelta`, `isActive` | `Decimal?`, `Decimal?`, `Decimal?`, `Decimal?`, `Decimal?`, `Decimal`, `Boolean` | `DECIMAL(8,2)`, `DECIMAL(6,2)`×4, `DECIMAL(12,2)`, `BOOLEAN` | Opt / Req | `0`, `true` | `@@index([mealId])` | `selections SubscriptionMealSelection[]`, `orderItems OrderItem[]` | Enable macro/price deltas when customizing meals | `SubscriptionMealSelection`, `OrderItem` | Zero | Add `+10g protein` modification with price delta |

### 6.3 Wave B3 – Scheduled Batch Delivery (Migration #10)

| Wave | Req IDs | Model | Field | Prisma Type | PG Type | Req/Opt | Default | PK/Unique/Index | Relation & FK Action | Reason | Dependencies | Risk | Validation Test |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B3 | B-050, C-004, C-005 | `DeliverySlot` | `code`, `startMinutes`, `endMinutes`, `cutoffMinutes`, `mealSlots`, `isActive`, `standardCost`, `updatedAt`; make `startTime`/`endTime` optional | `String`, `Int`, `Int`, `Int`, `MealSlot[]`, `Boolean`, `Decimal?`, `DateTime`; `DateTime?` | `TEXT`, `INTEGER`×3, `"MealSlot"[]`, `BOOLEAN`, `DECIMAL(12,2)`, `TIMESTAMP(3)` | Req / Opt | `true`, `@updatedAt` | `@unique(code)`, `@@index([isActive])` | `batches DeliveryBatch[]`, `subscriptions Subscription[]`, `orders Order[]` | Reusable daily batch windows (e.g., `MORNING_BATCH` combining `BREAKFAST` + `LUNCH`) with cutoff | `MealSlot` (Wave B2) | Zero | Create 1 reusable `MORNING_BATCH` window usable across all 30+ days |
| B3 | B-047, B-049, B-052, B-055, B-056, C-005 | `Delivery` | `deliveryBatchId`, `stopSequence`, `status`, `dispatchedAt`, `deliveredAt`, `addressSnapshot`, `isRedelivery`, `parentDeliveryId`, `updatedAt` | `String?`, `Int?`, `DeliveryStatus`, `DateTime?`, `DateTime?`, `Json?`, `Boolean`, `String?`, `DateTime` | `TEXT`, `INTEGER`, `DeliveryStatus`, `TIMESTAMP(3)`×2, `JSONB`, `BOOLEAN`, `TEXT`, `TIMESTAMP(3)` | Req / Opt | `PENDING`, `false`, `@updatedAt` | `@@index([deliveryBatchId, stopSequence])`, `@@index([deliveryDate, status])`, `@@index([userId])`, `@@index([addressId])`, `@@index([deliverySlotId])`, `@@index([parentDeliveryId])` | `DeliveryBatch.id` (`SET NULL`), `DeliverySlot.id` (`RESTRICT` + soft-deactivation `isActive=false`), self-FK `parentDeliveryId → Delivery.id` (`SET NULL`) | Batch grouping, stop ordering, independent stop status, historical slot preservation, address snapshot, redelivery tracking | `DeliveryBatch`, `DeliveryStatus`, `DeliverySlot` | Zero | Assign 3 `Delivery` rows to 1 `DeliveryBatch`; mark 2 `DELIVERED` & 1 `FAILED`; soft-deactivating slot keeps history intact |
| B3 | B-055 | `DeliveryAttempt` | `attemptCost` | `Decimal?` | `DECIMAL(12,2)` | Opt | `NULL` | `@@index([deliveryId])`, `@@index([subscriptionId])`, `@@index([subscriptionPauseId])` | Existing FKs | Track incremental redelivery cost per attempt | None | Zero | Log failed attempt + redelivery attempt with `attemptCost` |
| B3 | B-053 | `DeliveryProof` | `proofType`, `recipientName`, `capturedById` | `DeliveryProofType`, `String?`, `String?` | `DeliveryProofType`, `TEXT`, `TEXT` | Req / Opt | `PHOTO` | `@@index([capturedById])` | `capturedBy → User.id` (`SET NULL`) | Record photo/OTP/signature type & delivery partner actor | `DeliveryProofType`, `User` | Zero | Save proof with `proofType=PHOTO`, `capturedById` |
| B3 | B-048, C-024 | `Address` | `deliveryInstructions`, `deliveryZone` | `String?`, `String?` | `TEXT` | Opt | `NULL` | Partial unique `Address_one_default_per_user_key`; `@@index([deliveryZone])` | — | Capture gate/security instructions & route/batch zone | None | Zero | Create 2 addresses with 1 `isDefault=true`; 2nd `isDefault=true` rejected by DB |

### 6.4 Wave B4 – Kitchen, Inventory & Wastage (Migration #11)

| Wave | Req IDs | Model | Field | Prisma Type | PG Type | Req/Opt | Default | PK/Unique/Index | Relation & FK Action | Reason | Dependencies | Risk | Validation Test |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B4 | B-010, B-016 | `KitchenBatch` | `batchCode`, `mealSlot`, `status`, `notes`, `updatedAt` | `String`, `MealSlot?`, `KitchenBatchStatus`, `String?`, `DateTime` | `TEXT`, `MealSlot`, `KitchenBatchStatus`, `TEXT`, `TIMESTAMP(3)` | Req / Opt | `PLANNED`, `@updatedAt` | `@unique(batchCode)`, `@@index([productionDate, mealSlot])`, `@@index([status])` | — | Slot-wise kitchen batch tracking & unique batch code | `MealSlot` (Wave B2), `KitchenBatchStatus` | Zero | Create morning Breakfast & Lunch batches on same `productionDate` |
| B4 | B-011, B-017, B-018, B-088 | `ProductionTask` | `plannedQuantity`, `actualQuantity`, `deductionStatus`, `packedAt`, `assignedToId`, `checklistJson`, `notes`, `updatedAt`; add `PACKING` to `ProductionTaskStatus` | `Int`, `Int?`, `InventoryDeductionStatus`, `DateTime?`, `String?`, `Json?`, `String?`, `DateTime` | `INTEGER`, `INTEGER`, `InventoryDeductionStatus`, `TIMESTAMP(3)`, `TEXT`, `JSONB`, `TEXT`, `TIMESTAMP(3)` | Req / Opt | `0`, `PENDING`, `@updatedAt` | `CHECK ("actualQuantity" IS NULL OR "actualQuantity" >= 0)`; `@@index([kitchenBatchId])`, `@@index([mealId])`, `@@index([assignedToId])`, `@@index([status])`, `@@index([deductionStatus])` | `assignedTo → User.id` (`SET NULL`) | Planned vs actual portions, idempotent atomic deduction guard, packing completion, assignment, checklist | `User`, `ProductionTaskStatus.PACKING`, `InventoryDeductionStatus` | Zero | Repeated completion/deduction call finds `deductionStatus=DEDUCTED` and performs zero duplicate batch deductions |
| B4 | B-012, B-021, B-030, B-087 | `ProductionIngredientUsage` | `quantity` (`Decimal(12,3)`), `expectedQuantity`, `inventoryBatchId` (**Required**), `unit`, `unitCost` (`Decimal(12,4)`) | `Decimal`, `Decimal?`, `String`, `MeasurementUnit`, `Decimal` | `DECIMAL(12,3)`×2, `TEXT`, `MeasurementUnit`, `DECIMAL(12,4)` | Req / Opt | `GRAM`, `0` | `CHECK ("quantity" > 0)`, `CHECK ("unitCost" >= 0)`, `@@unique([productionTaskId, ingredientId, inventoryBatchId])`, `@@index([productionTaskId])`, `@@index([ingredientId])`, `@@index([inventoryBatchId])` | `InventoryBatch.id` (`RESTRICT`) | Non-null batch ref closing `NULL` unique loophole, compatible INR-per-`baseUnit` cost trace | `InventoryBatch`, `MeasurementUnit` | Zero | `inventoryBatchId = NULL` rejected (`23502`); duplicate `(productionTaskId, ingredientId, inventoryBatchId)` rejected (`23505`) |
| B4 | B-087 | `ProductionVariance` | `ingredientId?`, `createdAt` | `String?`, `DateTime` | `TEXT`, `TIMESTAMP(3)` | Opt / Req | `now()` | `@@index([taskId])`, `@@index([ingredientId])` | `Ingredient.id` (`SET NULL`) | Trace variance back to specific ingredient when metric is ingredient-level | `Ingredient` | Zero | Store ingredient variance row |
| B4 | B-019, B-024 | `IngredientReceiptItem` | `purchaseOrderItemId` (nullable), `ingredientId`, `unit`, `batchNumber?`, `expiryDate?` | `String?`, `String`, `MeasurementUnit`, `String?`, `DateTime?` | `TEXT`, `TEXT`, `MeasurementUnit`, `TEXT`, `TIMESTAMP(3)` | Opt / Req | `GRAM` | `@@index([receiptId])`, `@@index([purchaseOrderItemId])`, `@@index([ingredientId])` | `PurchaseOrderItem.id` (`SET NULL`), `Ingredient.id` (`RESTRICT`) | Support both PO-backed receipts & direct local market purchases | `Ingredient`, `MeasurementUnit` | Zero | Insert receipt item with `purchaseOrderItemId=null` & `ingredientId` set |
| B4 | B-019, B-026, B-027, B-114, B-137 | `InventoryBatch` | `quantity` (`Decimal(12,3)`), `remainingQuantity`, `unit`, `unitCost` (`Decimal(12,4)`), `purchaseOrderItemId`, `status`, `updatedAt` | `Decimal`, `Decimal`, `MeasurementUnit`, `Decimal`, `String?`, `InventoryBatchStatus`, `DateTime` | `DECIMAL(12,3)`×2, `MeasurementUnit`, `DECIMAL(12,4)`, `TEXT`, `InventoryBatchStatus`, `TIMESTAMP(3)` | Req / Opt | `0`, `GRAM`, `0`, `AVAILABLE`, `@updatedAt` | `CHECK ("remainingQuantity" >= 0)`, `CHECK ("unitCost" >= 0)`, `@@index([ingredientId, expiryDate])`, `@@index([ingredientId, receivedAt])`, `@@index([supplierId])`, `@@index([purchaseOrderItemId])`, `@@index([status])` | `PurchaseOrderItem.id` (`SET NULL`) | FIFO/FEFO balance, INR-per-`baseUnit` valuation (`Decimal(12,4)`), non-negative balance & cost | `InventoryBatchStatus`, `MeasurementUnit` | Zero | Deduct batch to `0` (`DEPLETED`); attempt `-1` → rejected by `CHECK` |
| B4 | B-020 | `InventoryMovement` | `batchId`, `referenceType`, `referenceId`, `idempotencyKey`, `balanceAfter`, `recordedById`; add `WASTAGE` to `InventoryMovementType` | `String?`, `String?`, `String?`, `String?`, `Decimal?`, `String?` | `TEXT`, `TEXT`, `TEXT`, `TEXT`, `DECIMAL(12,3)`, `TEXT` | Opt | `NULL` | `@unique(idempotencyKey)`, `@@index([batchId])`, `@@index([referenceType, referenceId])`, `@@index([recordedAt])` | `InventoryBatch.id` (`RESTRICT`), `recordedBy → User.id` (`SET NULL`) | Batch ledger traceability (`RESTRICT` blocks deleting referenced batches) + anti-double-deduction idempotency | `InventoryBatch`, `User` | Zero | Duplicate `idempotencyKey` rejected with `23505` |
| B4 | B-023 | `PurchaseOrder` | `poNumber`, `expectedDeliveryDate`, `notes`, `createdById`, `updatedAt` | `String`, `DateTime?`, `String?`, `String?`, `DateTime` | `TEXT`, `DATE`, `TEXT`, `TEXT`, `TIMESTAMP(3)` | Req / Opt | `@updatedAt` | `@unique(poNumber)`, `@@index([supplierId])`, `@@index([status])`, `@@index([createdById])` | `createdBy → User.id` (`SET NULL`), `payables SupplierPayable[]` | Human-readable PO # and procurement tracking | `User` | Zero | Create PO with unique `poNumber` |
| B4 | B-036–046, B-098, B-099 | `Wastage` | `ingredientId` (nullable), `mealId?`, `productionTaskId?`, `inventoryBatchId?`, `orderId?`, `unit`, `cost`, `recordedById?`, expanded `WastageType` | `String?`, `String?`, `String?`, `String?`, `String?`, `MeasurementUnit`, `Decimal`, `String?` | `TEXT`, `TEXT`, `TEXT`, `TEXT`, `TEXT`, `MeasurementUnit`, `DECIMAL(12,2)`, `TEXT` | Opt / Req | `GRAM`, `0` | `@@index([ingredientId])`, `@@index([mealId])`, `@@index([productionTaskId])`, `@@index([inventoryBatchId])`, `@@index([type, recordedAt])` | `Meal.id` (`SET NULL`), `ProductionTask.id` (`SET NULL`), `InventoryBatch.id` (`RESTRICT`), `Order.id` (`SET NULL`), `User.id` (`SET NULL`) | Record raw, prep, cooking, packing, spoilage, returned, excess wastage with unit & ₹ cost (`InventoryBatch` protected via `RESTRICT`) | `WastageType` (`RAW_MATERIAL`, `PREPARATION`, `COOKING`, `PACKING`, `SPOILAGE_EXPIRY`, `RETURNED_FOOD`, `EXCESS_PRODUCTION`, `OTHER`) | Zero | Log ingredient wastage & returned-meal wastage with `cost` |
| B4 | B-071, B-094 | `PackagingConsumption`, `PackagingMovement` | `PackagingConsumption`: `unitCost`, `totalCost`; `PackagingMovement`: `reason?`, `recordedById?` | `Decimal`, `Decimal`; `String?`, `String?` | `DECIMAL(12,2)`×2; `TEXT`×2 | Req / Opt | `0` | `@@index([packagingItemId])`, `@@index([orderId])` | `recordedBy → User.id` (`SET NULL`) | Preserve packaging cost snapshot & damaged/missing reasons | `User` | Zero | Consume packaging item → change `PackagingItem.cost` → consumption `totalCost` unchanged |

### 6.5 Wave B5 – Finance, Payments & Costing (Migration #12)

| Wave | Req IDs | Model | Field | Prisma Type | PG Type | Req/Opt | Default | PK/Unique/Index | Relation & FK Action | Reason | Dependencies | Risk | Validation Test |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B5 | B-004, C-021 | `Payment` | `orderId` (drop `@unique`), `providerPaymentId` (nullable), `providerOrderId?`, `idempotencyKey?`, `amount`, `currency`, `status`, `updatedAt` | `String`, `String?`, `String?`, `String?`, `Decimal`, `String`, `PaymentStatus`, `DateTime` | `TEXT`, `TEXT`, `TEXT`, `TEXT`, `DECIMAL(12,2)`, `VARCHAR(3)`, `PaymentStatus`, `TIMESTAMP(3)` | Req / Opt | `"INR"`, `INITIATED`, `@updatedAt` | Drop `Payment_orderId_key`; Partial unique `Payment_one_captured_per_order_key`; `CHECK` `Payment_currency_supported_inr`; `@unique(providerPaymentId)`, `@unique(idempotencyKey)`, `@@index([orderId, status])`, `@@index([userId])` | `Order.payments Payment[]` (`RESTRICT`) | Failed retries, at-most-1 captured payment per order, INR `Decimal(12,2)` & DB-enforced INR-only currency | `PaymentStatus`, `PaymentWebhookEvent` | Zero | Insert `currency='INR'`; non-INR `'USD'` or lowercase `'inr'` rejected (`23514`); 2nd `CAPTURED` fails (`23505`) |
| B5 | B-065, B-075 | `PaymentDetail` | `gatewayFee`, `gatewayTax` | `Decimal?`, `Decimal?` | `DECIMAL(12,2)` | Opt | `NULL` | Existing `@unique(paymentId)` | Existing `Payment.id` | Track Razorpay/Stripe charges & GST on fee | None | Zero | Record `gatewayFee=23.60`, `gatewayTax=4.25` |
| B5 | B-064, B-096, C-026 | `Refund` | `amount`, `status`, `reason?`, `ticketId?`, `approvedById?`, `updatedAt` *(currency inherited strictly from `Payment.currency` via required `paymentId`)* | `Decimal`, `RefundStatus`, `String?`, `String?`, `String?`, `DateTime` | `DECIMAL(12,2)`, `RefundStatus`, `TEXT`, `TEXT`, `TEXT`, `TIMESTAMP(3)` | Req / Opt | `REQUESTED`, `@updatedAt` | Existing `@unique(providerRefundId)`; `@@index([paymentId])`, `@@index([ticketId])`, `@@index([status])` | `Payment.id` (`RESTRICT`), `CustomerServiceTicket.id` (`SET NULL`), `approvedBy → User.id` (`SET NULL`) | Refund inherits `Payment.currency` (zero drift); refund requests vs Admin confirmation; 4-field duplicate-refund check + exact minor-unit/`Decimal` math | `RefundStatus`, `CustomerServiceTicket`, `Payment.currency` | Zero | Matching 4-field duplicate refund → `IGNORED`; same `providerRefundId` with mismatched `paymentId`/`amount`/`currency` → terminal `FAILED` (`REFUND_INTEGRITY_CONFLICT`) |
| B5 | B-006, B-062, C-022 | `Invoice` | `invoiceNumber`, `subtotal`, `taxAmount`, `discountAmount`, `dueDate?`, `pdfUrl?`, `status`, `updatedAt` | `String`, `Decimal`, `Decimal`, `Decimal`, `DateTime?`, `String?`, `InvoiceStatus`, `DateTime` | `TEXT`, `DECIMAL(12,2)`×3, `DATE`, `TEXT`, `InvoiceStatus`, `TIMESTAMP(3)` | Req / Opt | `0`×2, `ISSUED`, `@updatedAt` | `@unique(invoiceNumber)`, `@@index([status])` | `taxes Tax[]` | Sequential GST invoice numbering, tax/discount breakdown, PDF link | `InvoiceStatus`, `Tax` | Zero | Generate invoice; edit `Tax`/`Coupon` later; verify invoice unchanged |
| B5 | B-066 | `Tax` | `invoiceId?`, `orderId?`, expanded `TaxType` | `String?`, `String?`, `TaxType` | `TEXT`, `TEXT`, `TaxType` | Opt / Req | `STANDARD` | `CHECK` `Tax_single_parent_chk` (`invoiceId` XOR `orderId`); `@@index([invoiceId])`, `@@index([orderId])` | `Invoice.id` (`CASCADE`), `Order.id` (`CASCADE`) | Enforce exclusive ownership (`Invoice` vs pre-invoice `Order`) & support `CGST`/`SGST`/`IGST`/`GST` | `TaxType`, `Invoice`, `Order` | Zero | Insert `Tax` with both null or both set → rejected with `23514` |
| B5 | B-073–078, B-133–135 | `Expense` | `category`, `isFixedCost`, `status`, `reference?`, `recordedById?` | `ExpenseCategory`, `Boolean`, `ExpenseStatus`, `String?`, `String?` | `ExpenseCategory`, `BOOLEAN`, `ExpenseStatus`, `TEXT`, `TEXT` | Req / Opt | `OTHER`, `false`, `RECORDED` | `@@index([category, incurredAt])`, `@@index([isFixedCost])`, `@@index([recordedById])` | `recordedBy → User.id` (`SET NULL`) | P&L expense breakdown (labour, utilities, marketing, maintenance) + fixed vs variable split for break-even | `ExpenseCategory`, `ExpenseStatus` | Zero | Insert `KITCHEN_LABOUR` (`isFixedCost=true`) & `MARKETING` (`isFixedCost=false`) |
| B5 | B-029, B-034 | `MealCosting`, `IngredientPriceHistory` | `MealCosting`: preserve `cost` (`Decimal(12,2)` per serving), drop `mealId @unique`, add `effectiveFrom`, `effectiveTo?`, `isCurrent`, `costBreakdownJson?`, `calculatedById?`; `IngredientPriceHistory`: add `unit` (`MeasurementUnit`, `Ingredient.baseUnit`) | `String`, `DateTime`, `DateTime?`, `Boolean`, `Json?`, `String?`; `MeasurementUnit` | `TEXT`, `TIMESTAMP(3)`×2, `BOOLEAN`, `JSONB`, `TEXT`; `MeasurementUnit` | Req / Opt | `now()`, `NULL`, `true`; `GRAM` | Drop `MealCosting_mealId_key`; Partial unique `MealCosting_one_current_per_meal_key`; `@@index([mealId, effectiveFrom])`, `@@index([calculatedById])` | `Meal.costings MealCosting[]` (`CASCADE`), `calculatedBy → User.id` (`SET NULL`) | Preserve historical per-serving `MealCosting.cost` + component breakdown; align price unit (`Ingredient.baseUnit`) with actual batch cost (`ProductionIngredientUsage.quantity * unitCost`) | `User`, `MeasurementUnit` | Zero | Save 2 cost rows for 1 meal (`isCurrent=false` old, `isCurrent=true` new) with `costBreakdownJson`; 2nd `isCurrent=true` fails `23505` |
| B5 | B-062, B-063, B-057 | `MealPlan`, `Order`, `OrderItem`, `Coupon`, `CouponUsage` | Normalize 8 `DECIMAL(65,30)` cols → `Decimal(12,2)`; add `Order.discountAmount`/`taxAmount`; add `Coupon.discountType` (`CouponDiscountType`), `Coupon.updatedAt`; add `CouponUsage.discountApplied` | `Decimal`, `CouponDiscountType`, `DateTime` | `DECIMAL(12,2)`, `CouponDiscountType`, `TIMESTAMP(3)` | Req | `0`, `@updatedAt` | `@@index([couponId])`, `@@index([userId])`, `@@index([orderId])` | Existing FKs | Consistent INR `Decimal(12,2)` precision across all billing tables + historical discount preservation | `CouponDiscountType` | Zero | Verify PostgreSQL `numeric_precision=12, numeric_scale=2` on all 8 normalized columns |

### 6.6 Wave B6 – Data Integrity, Enums, `updatedAt` & Indexes (Migration #13)

- **Convert remaining `String` status fields (that weren't already converted in B1–B5) to Enums:**
  - `FeedbackSuggestion.status`: `String` → `FeedbackStatus` (`PENDING`, `REVIEWED`, `RESOLVED`, `ESCALATED`)
  - `DeliveryAssignment.status`: `String` → `DeliveryAssignmentStatus` (`PENDING`, `ACCEPTED`, `REJECTED`, `COMPLETED`, `CANCELLED`)
  - `DeliveryStatusHistory.status`: `String` → `DeliveryStatus` (aligned with `Delivery.status`)
  - `Notification.status`: `String` → `NotificationStatus` (`PENDING`, `QUEUED`, `SENT`, `DELIVERED`, `FAILED`, `READ`)
- **Add missing `updatedAt DateTime @updatedAt` on remaining operational models** where rows undergo state transitions or edits (e.g., `OrderItem`, `MealModification`, `DeliverySlot`, `SubscriptionPreference`, `OrderChannel`, `PaymentDetail`, `ProductionVariance`, `IngredientReceipt`, `PurchaseOrder`, `DeliveryRoute`, `DeliveryChecklist`, `DeliveryProof`, `DeliveryFailure`, `DeliveryCost`, `LoyaltyAccount`, `StockAlertThreshold`, `Coupon`). Append-only ledger/log tables (`AuditLog`, `InventoryMovement`, `PackagingMovement`, `OrderStatusHistory`, `DeliveryStatusHistory`, `TicketStatusHistory`, `LoyaltyTransaction`, `SubscriptionChangeLog`) intentionally stay immutable without `updatedAt`.
- **Add remaining query-justified FK & composite indexes** (all 61 currently unindexed FKs — see Section 7.3).

### 6.7 Wave C – Medium-Priority Business Enhancements (Migration #14 — Separate Phase)

| Wave | Req IDs | Model | Exact Changes |
|---|---|---|---|
| C | B-005, C-001, C-009–013 | `Notification`, `NotificationTemplate` | `Notification`: `recipientPhone?`, `providerMessageId?`, `errorMessage?`, `retryCount Int @default(0)`, `campaignId?`, `@@index([recipientType, recipientId])`, `@@index([status, createdAt])`. `NotificationTemplate`: `@@unique([type, channel])`, `externalTemplateName?`, `language String @default("en")`, `isActive Boolean @default(true)`, `updatedAt`. |
| C | C-041 | `MarketingConsent` | Drop `userId @unique`; add `channel NotificationChannel` (`WHATSAPP`, `EMAIL`, `SMS`), `revokedAt?`, `@@unique([userId, channel])`. |
| C | B-120, C-014–015, C-028–033 | `FeedbackSuggestion` | Add `feedbackType FeedbackType`, `foodRating Int?`, `deliveryRating Int?`, `packagingRating Int?`, `serviceRating Int?`, `npsScore Int?`, `portionFeedback PortionFeedback?`, `deliveryId String?`. |
| C | B-141, C-026 | `CustomerServiceTicket` | Add `requestedAmount Decimal? @db.Decimal(12,2)`, `assignedToId String?` (FK → `User`), `slaDueAt DateTime?`, `escalatedAt DateTime?`. |
| C | B-063, C-042 | `Coupon` | Add `targetUserId String?`, `targetTier LoyaltyTier?`, `maxUses Int?`, `maxUsesPerUser Int? @default(1)`, `minOrderAmount Decimal? @db.Decimal(12,2)`, `maxDiscountAmount Decimal? @db.Decimal(12,2)`. |
| C | C-036 | `Referral`, `CustomerProfile` | `CustomerProfile`: `referralCode String? @unique`; `Referral`: `@@unique([referredUserId])`, `referralCodeUsed String?`. |
| C | C-039, C-040 | `AddOn`, `MealPlan` | `AddOn`: `isActive Boolean @default(true)`, `dietaryType DietaryType @default(PURE_VEG)`, `calories Int?`, `protein Decimal? @db.Decimal(6,2)`. `MealPlan`: `planType PlanType @default(MONTHLY)`. |

---

## 7. Relationship, Constraint & Index Plan

### 7.1 Referential Actions Policy (Consistent Across All Constraints)
- **Financial, Delivery-Slot & Batch Traceability (`Order`, `Order.deliverySlotId`, `Subscription`, `Subscription.defaultAddressId`, `Subscription.defaultDeliverySlotId`, `Delivery`, `Delivery.deliverySlotId`, `DeliveryBatch.deliverySlotId`, `Invoice`, `Payment`, `Ingredient`, `Meal`, `Supplier`, `ProductionIngredientUsage.inventoryBatchId`, `InventoryMovement.batchId`, `Wastage.inventoryBatchId`, `StockTakeItem.inventoryBatchId`):** Enforce **`onDelete: Restrict`** so referenced slots, batches, or historical operational parents can never be deleted or set `NULL` underneath `NOT NULL` / `CHECK` guarantees (`Order_daily_fulfillment_required_fields`). Administrative retirement uses soft deactivation (`isActive = false` on `DeliverySlot`, `Meal`, `Ingredient`).
- **Dependent Owned Sub-Items / Child Logs (`MenuCycleDay`, `MenuCycleItem`, `IngredientYieldFactor`, `IngredientAllergen`, `OrderStatusHistory`, `StockTakeItem.stockTakeId`, `Tax` on `Invoice`/`Order`, `UserSession`, `AccountToken`, `StaffProfile`):** Use **`onDelete: Cascade`** (zero conflicts with `Tax_single_parent_chk`: deleting a `Tax`'s exclusive parent removes the child tax row cleanly).
- **Optional Audit Attribution & Non-Required Links (`assignedById`, `createdById`, `changedById`, `recordedById`, `approvedById`, `capturedById`, `publishedById`, `calculatedById`, `deliveryPartnerId` on `DeliveryBatch`, `purchaseOrderItemId` on `IngredientReceiptItem`):** Use **`onDelete: SetNull`**.

### 7.2 PostgreSQL Partial Unique Indexes, `CHECK` Constraints & Publication Trigger

| Constraint Name | SQL Definition | Purpose |
|---|---|---|
| `Payment_one_captured_per_order_key` | `CREATE UNIQUE INDEX "Payment_one_captured_per_order_key" ON "Payment" ("orderId") WHERE "status" IN ('CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED');` | Allows unlimited failed/expired/initiated retries; physically blocks 2 captured/settled payments per order |
| `Payment_currency_supported_inr` | `ALTER TABLE "Payment" ADD CONSTRAINT "Payment_currency_supported_inr" CHECK ("currency" = 'INR');` | Enforces INR-only supported currency on `Payment` for initial launch (`Refund` inherits `'INR'` from `Payment.currency`; future currencies require migration + business policy) |
| `PaymentWebhookEvent_counters_valid` | `ALTER TABLE "PaymentWebhookEvent" ADD CONSTRAINT "PaymentWebhookEvent_counters_valid" CHECK ("retryCount" >= 0 AND "maxAttempts" >= 1 AND "claimVersion" >= 0);` | Guards webhook unsuccessful-attempt counter (`retryCount`), total attempt limit (`maxAttempts`), and fencing version (`claimVersion`) integrity |
| `Order_daily_fulfillment_required_fields` | `ALTER TABLE "Order" ADD CONSTRAINT "Order_daily_fulfillment_required_fields" CHECK ("orderType" <> 'DAILY_FULFILLMENT' OR ("subscriptionId" IS NOT NULL AND "serviceDate" IS NOT NULL AND "deliverySlotId" IS NOT NULL));` | Rejects any incomplete daily fulfillment order lacking `subscriptionId`, `serviceDate`, or `deliverySlotId` |
| `Order_daily_sub_slot_idempotency_key` | `CREATE UNIQUE INDEX "Order_daily_sub_slot_idempotency_key" ON "Order" ("subscriptionId", "serviceDate", "deliverySlotId") WHERE "orderType" = 'DAILY_FULFILLMENT';` | Guarantees idempotent daily order generation per `(subscriptionId, serviceDate, deliverySlotId)` without `NULL` ambiguity |
| `MenuCycle_active_must_be_published` | `ALTER TABLE "MenuCycle" ADD CONSTRAINT "MenuCycle_active_must_be_published" CHECK ("isActive" = false OR "status" = 'PUBLISHED');` | Prevents activating an unpublished (`DRAFT`) or archived menu cycle |
| `MenuCycleItem_one_default_per_slot_key` *(Option B — Locked)* | `CREATE UNIQUE INDEX "MenuCycleItem_one_default_per_slot_key" ON "MenuCycleItem" ("menuCycleDayId", "mealSlot") WHERE "isDefault" = true;` | Guarantees `<= 1` default meal per day + slot while allowing alternate swap items (`isDefault = false`) |
| `trg_menu_cycle_published_defaults` *(Constraint Trigger)* | `CREATE CONSTRAINT TRIGGER "trg_menu_cycle_published_defaults" AFTER INSERT OR UPDATE OR DELETE ON "MenuCycle" / "MenuCycleDay" / "MenuCycleItem" DEFERRABLE INITIALLY DEFERRED` | Resolves affected `MenuCycle` ID(s) across `INSERT`/`UPDATE`/`DELETE`/reparenting, locks `MenuCycle` `ORDER BY id ASC FOR UPDATE` against `READ COMMITTED` write skew, and enforces `= 1` default meal per slot for every committed `PUBLISHED` cycle |
| `Ingredient_density_positive` | `ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_density_positive" CHECK ("densityGramsPerMl" IS NULL OR "densityGramsPerMl" > 0);` | Ensures any volume-to-mass density conversion factor is strictly positive |
| `Ingredient_density_verified_requires_value` | `ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_density_verified_requires_value" CHECK (("densityStatus" <> 'NEEDS_RECALCULATION') AND ("densityStatus" <> 'VERIFIED' OR ("densityGramsPerMl" IS NOT NULL AND "densityGramsPerMl" > 0 AND NULLIF(BTRIM("densitySource"), '') IS NOT NULL)));` | Keeps `densityStatus` in `{UNVERIFIED, PROVISIONAL, VERIFIED}` and forbids `VERIFIED` without a positive factor and recorded `densitySource` |
| `Ingredient_grams_per_piece_positive` | `ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_grams_per_piece_positive" CHECK ("gramsPerPiece" IS NULL OR "gramsPerPiece" > 0);` | Ensures any `PIECE`-to-mass weight conversion factor is strictly positive |
| `Ingredient_grams_per_piece_verified_requires_value` | `ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_grams_per_piece_verified_requires_value" CHECK (("gramsPerPieceStatus" <> 'NEEDS_RECALCULATION') AND ("gramsPerPieceStatus" <> 'VERIFIED' OR ("gramsPerPiece" IS NOT NULL AND "gramsPerPiece" > 0 AND NULLIF(BTRIM("gramsPerPieceSource"), '') IS NOT NULL)));` | Keeps `gramsPerPieceStatus` in `{UNVERIFIED, PROVISIONAL, VERIFIED}` and forbids `VERIFIED` without a positive weight and recorded `gramsPerPieceSource` |
| `trg_ingredient_conversion_guard` *(BEFORE INSERT OR UPDATE Trigger)* | `CREATE TRIGGER "trg_ingredient_conversion_guard" BEFORE INSERT OR UPDATE ON "Ingredient" FOR EACH ROW EXECUTE FUNCTION fn_ingredient_conversion_guard();` | Blocks any direct `INSERT` or `UPDATE` attempting to set/promote `densityStatus = 'VERIFIED'` or `gramsPerPieceStatus = 'VERIFIED'` unless `CURRENT_USER = 'maushuu_conversion_verifier'` (`SQLSTATE 42501`), AND forces `NEW."densityStatus" := 'UNVERIFIED'` / `NEW."gramsPerPieceStatus" := 'UNVERIFIED'` whenever conversion value or source changes (`IS DISTINCT FROM`) |
| `trg_ingredient_conversion_invalidate_meals` *(AFTER UPDATE Trigger)* | `CREATE TRIGGER "trg_ingredient_conversion_invalidate_meals" AFTER UPDATE OF "densityGramsPerMl", "densitySource", "densityStatus", "gramsPerPiece", "gramsPerPieceSource", "gramsPerPieceStatus" ON "Ingredient" FOR EACH ROW EXECUTE FUNCTION fn_ingredient_conversion_invalidate_meals();` (`SECURITY DEFINER`) | Whenever any conversion value, source, or status changes (`IS DISTINCT FROM`) — including status transitions in **either direction** (`UNVERIFIED → VERIFIED`, `PROVISIONAL → VERIFIED`, `VERIFIED → UNVERIFIED`, etc.) — updates every linked `Meal.nutritionStatus` via `MealIngredient.ingredientId` to `'NEEDS_RECALCULATION'` inside the same transaction |
| `verify_ingredient_conversion_factor`, `authenticate_user_session` & `issue_user_session` *(SECURITY DEFINER Functions + Single Authoritative Final Permission Block + 3-Phase Ownership Transfer)* | Corrected Single Authoritative Final Permission Block (`REVOKE ALL` FIRST → per-role `GRANT`s AFTER; `SET search_path = pg_catalog, public` + explicit `public.*`/`pg_catalog.*` qualification on all functions): `"Ingredient"` `REVOKE UPDATE ("densityStatus", "gramsPerPieceStatus")` + fixed `GRANT UPDATE` without non-existent `"description"`; `"User"` `SELECT ("id","status","lockedUntil","mustChangePassword")` restored to `maushuu_conversion_verifier`, non-secret cols to `maushuu_app_runtime`, auth cols + `passwordHash` to `maushuu_auth_issuer`; grant-ordered `"UserSession"` isolation; `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE FROM PUBLIC`; pre-transfer `REVOKE`/`GRANT EXECUTE` → 3-Phase `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` (`Phase 1` DBA temporary `SET TRUE, ADMIN FALSE` + schema `CREATE` → `Phase 2` placeholder-free Migration #8 SQL → `Phase 3` DBA cleanup revoking `CREATE` and membership) | Secures `SECURITY DEFINER` search paths (`pg_catalog, public` with `CREATE` revoked from untrusted roles), eliminates Migration #8 placeholders, restores `maushuu_conversion_verifier`'s read-only `"User"` `SELECT` (using `pg_catalog.pg_advisory_xact_lock` instead of `"User" FOR UPDATE`), makes `ALTER FUNCTION ... OWNER TO` genuinely executable with zero lingering migration privileges, verifies 10-table existence + exact `SELECT`/`INSERT`/`UPDATE`/`REFERENCES` columns + `PUBLIC` ACL (`grantee = 0`) + global/schema `pg_default_acl` + `oidvectortypes()` + `pg_proc.proowner` state via `V5-Rev18` / `V8-Rev18`, verifies raw tokens via SHA-256 + `mustChangePassword = false` + `ADMIN`-only `MANAGE:kitchen.bom_ingredients`, locks `"Ingredient"` `FOR UPDATE`, records `AuditLog`, and invalidates meals |
| `IngredientYieldFactor_positive` | `ALTER TABLE "IngredientYieldFactor" ADD CONSTRAINT "IngredientYieldFactor_positive" CHECK ("yieldFactor" > 0);` | Rejects zero or negative yield factors |
| `IngredientYieldFactor_distinct_states` | `ALTER TABLE "IngredientYieldFactor" ADD CONSTRAINT "IngredientYieldFactor_distinct_states" CHECK ("fromState" <> "toState");` | Prevents redundant identity conversions (`RAW -> RAW`) |
| `Address_one_default_per_user_key` | `CREATE UNIQUE INDEX "Address_one_default_per_user_key" ON "Address" ("userId") WHERE "isDefault" = true;` | Enforces at most 1 default delivery address per user |
| `MealCosting_one_current_per_meal_key` | `CREATE UNIQUE INDEX "MealCosting_one_current_per_meal_key" ON "MealCosting" ("mealId") WHERE "isCurrent" = true;` | Allows historical costing timeline while guaranteeing 1 active cost per meal |
| `Tax_single_parent_chk` | `ALTER TABLE "Tax" ADD CONSTRAINT "Tax_single_parent_chk" CHECK (("invoiceId" IS NOT NULL AND "orderId" IS NULL) OR ("invoiceId" IS NULL AND "orderId" IS NOT NULL));` | Enforces mutually exclusive parent ownership (`Invoice` XOR pre-invoice `Order`) preventing orphan or double-counted taxes |
| `InventoryBatch_remaining_non_neg` | `ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_remaining_non_neg" CHECK ("remainingQuantity" >= 0);` | Prevents negative batch balances under concurrent production/wastage deductions |
| `InventoryBatch_unit_cost_non_neg` | `ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_unit_cost_non_neg" CHECK ("unitCost" >= 0);` | Prevents negative batch valuation |
| `ProductionIngredientUsage_qty_positive` | `ALTER TABLE "ProductionIngredientUsage" ADD CONSTRAINT "ProductionIngredientUsage_qty_positive" CHECK ("quantity" > 0);` | Ensures every batch usage record represents positive consumption |
| `ProductionIngredientUsage_unit_cost_non_neg` | `ALTER TABLE "ProductionIngredientUsage" ADD CONSTRAINT "ProductionIngredientUsage_unit_cost_non_neg" CHECK ("unitCost" >= 0);` | Guards snapshot batch unit cost integrity |
| `ProductionTask_actual_qty_non_neg` | `ALTER TABLE "ProductionTask" ADD CONSTRAINT "ProductionTask_actual_qty_non_neg" CHECK ("actualQuantity" IS NULL OR "actualQuantity" >= 0);` | Prevents negative produced meal counts (costing divides only when `> 0`) |
| `MenuCycleDay_day_range` | `ALTER TABLE "MenuCycleDay" ADD CONSTRAINT "MenuCycleDay_day_range" CHECK ("dayNumber" >= 1 AND "dayNumber" <= 30);` | Enforces 30-day cycle bounds |
| `Meal_servings_positive` | `ALTER TABLE "Meal" ADD CONSTRAINT "Meal_servings_positive" CHECK ("servingsPerRecipe" >= 1);` | Prevents divide-by-zero and invalid per-serving macro/cost calculations |
| `MealIngredient_qty_non_neg` | `ALTER TABLE "MealIngredient" ADD CONSTRAINT "MealIngredient_qty_non_neg" CHECK ("quantity" >= 0);` | Allows `0g` oil while rejecting negative quantities |

### 7.3 Query-Justified Index Plan (All 61 Unindexed FKs + Composite Indexes)
Indexes are grouped strictly by the queries they serve (never added blindly):
- **Customer & Subscription Lookups:** `Subscription(userId)`, `Subscription(planId)`, `Subscription(status, endDate)`, `CustomerAllergy(allergenId)`, `SubscriptionMealSelection(subscriptionId)`, `SubscriptionMealSelection(mealId)`, `SubscriptionMealSelection(deliveryDate, status)`, `SubscriptionChangeLog(subscriptionId, oldPlanId, newPlanId)`.
- **Order, Billing & Audit Queries:** `Order(userId, createdAt)`, `Order(subscriptionId, serviceDate)`, `Order(status, serviceDate)`, `OrderItem(orderId)`, `OrderItem(planId)`, `OrderItem(mealId)`, `OrderAddOn(orderId)`, `OrderAddOn(addOnId)`, `Payment(userId)`, `Payment(orderId, status)`, `Refund(paymentId)`, `CouponUsage(couponId)`, `CouponUsage(userId)`, `CouponUsage(orderId)`, `AuditLog(entityType, entityId, createdAt)`, `AuditLog(actorId, createdAt)`.
- **Menu & Kitchen Production Queries:** `MealIngredient(ingredientId)`, `PlanMeal(mealId)`, `MealModification(mealId)`, `MealCategoryMap(categoryId)`, `KitchenBatch(productionDate, mealSlot)`, `KitchenBatchItem(batchId)`, `KitchenBatchItem(mealId)`, `ProductionTask(kitchenBatchId)`, `ProductionTask(mealId)`, `ProductionVariance(taskId)`, `ProductionIngredientUsage(productionTaskId)`, `ProductionIngredientUsage(ingredientId)`.
- **Procurement, Inventory & Wastage Queries:** `IngredientPriceHistory(supplierId)`, `IngredientReceipt(supplierId)`, `IngredientReceiptItem(receiptId)`, `IngredientReceiptItem(purchaseOrderItemId)`, `PurchaseOrder(supplierId)`, `PurchaseOrderItem(purchaseOrderId)`, `PurchaseOrderItem(ingredientId)`, `InventoryBatch(ingredientId, expiryDate)`, `InventoryBatch(ingredientId, receivedAt)`, `InventoryBatch(supplierId)`, `Wastage(ingredientId)`, `StockAlertThreshold(alertRuleId)`, `PackagingInventory(packagingItemId)`, `PackagingConsumption(packagingItemId)`, `PackagingConsumption(orderId)`, `PackagingMovement(packagingItemId)`.
- **Delivery & Support Queries:** `Delivery(userId)`, `Delivery(addressId)`, `Delivery(deliverySlotId)`, `Delivery(deliveryDate, status)`, `DeliveryAssignment(deliveryId)`, `DeliveryAssignment(deliveryPartnerId)`, `DeliveryStatusHistory(deliveryId)`, `DeliveryFailure(deliveryId)`, `DeliveryAttempt(deliveryId)`, `DeliveryAttempt(subscriptionId)`, `DeliveryAttempt(subscriptionPauseId)`, `CustomerServiceTicket(userId)`, `CustomerServiceTicket(orderId)`, `TicketStatusHistory(ticketId)`, `Referral(referrerUserId)`, `Referral(referredUserId)`, `LoyaltyTransaction(loyaltyAccountId)`.

---

## 8. Recommended Migration Sequence (Starting at Migration #8)

*(Migrations are grouped strictly by domain boundary and dependency order — never combining unrelated domains.)*

| # | Proposed Migration Name | Models & Enums Affected | Depends On | Why Grouped Together | Key Validation Tests |
|---:|---|---|---|---|---|
| **8** | `20261128_wave_b2_menu_recipes_nutrition_allergens` | New: `MenuCycle`, `MenuCycleDay`, `MenuCycleItem`, `IngredientYieldFactor`, `IngredientAllergen`, `MenuCycleStatus`, `MealSlot`, `DietaryType`, `NutritionVerificationStatus`, `MeasurementUnit`, `IngredientState` (incl. `SOAKED`). Modified: `Meal`, `Ingredient` (`expectedWastagePct`, `densitySource`, `densityStatus`, `gramsPerPieceSource`, `gramsPerPieceStatus`, `Ingredient_density_positive`, `Ingredient_density_verified_requires_value`, `Ingredient_grams_per_piece_positive`, `Ingredient_grams_per_piece_verified_requires_value`, `trg_ingredient_conversion_guard`, `trg_ingredient_conversion_invalidate_meals`), Functions `public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)`, `public.authenticate_user_session(TEXT)`, `public.issue_user_session(TEXT, TEXT, TEXT, TEXT)` (`SET search_path = pg_catalog, public`, explicit schema qualification, `mustChangePassword = false` + `pg_catalog.pg_advisory_xact_lock`), Complete Placeholder-Free Migration #8 SQL (Revision 16 Section 2), 3-Phase `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` + Immediate Cleanup (`REVOKE CREATE` + `REVOKE maushuu_conversion_verifier`), Full 4-`NOLOGIN` + 3-`LOGIN` Provisioning, `ALTER ROLE <migration_login_role> SET role = 'maushuu_migration_owner'` + explicit **`BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`**, `_prisma_migrations` ownership/lockdown, Corrected Single Authoritative Final Permission Block (`maushuu_conversion_verifier` `SELECT ("id", "status", "lockedUntil", "mustChangePassword")` on `"User"`, zero `tokenHash`/`passwordHash` to runtime, `"Ingredient"` `GRANT UPDATE` without `"description"`), `ALTER DEFAULT PRIVILEGES`, `MealIngredient`, `MealModification` | Migration #7 | Establishes `MealSlot` enum, Option B slot design + parent `FOR UPDATE` concurrency protection + `fn_menu_cycle_published_defaults`, density/piece provenance + isolated session issuance (`maushuu_auth_issuer` + restricted `mustChangePassword` flow) + raw-token DB authorization boundary (`maushuu_conversion_verifier`) + `SET search_path = pg_catalog, public` hardening + executable 3-phase `SECURITY DEFINER` function ownership transfer with zero residual migration privilege + placeholder-free transactional Migration #8 DDL + auto-reset/bidirectional invalidation + zero-invention unit/state yield safeguards + deterministic `TO_TASTE` materiality rule (`DEC-TO-TASTE-01`), and strictly vegetarian menu/nutrition catalog | Incomplete `PUBLISHED` cycle rejected; `isActive` without `PUBLISHED` rejected (`23514`); `densityStatus=VERIFIED` without value/source rejected (`23514`); Scenarios M1–M3; Scenarios `N1`–`N30` & `V5-EXIST-Rev17` / `V5A-Rev17` / `V5B-Rev18` / `V5C-Rev18` / `V8A-Rev18` / `V8B-Rev18` (10-table existence + `SELECT`/`INSERT`/`UPDATE`/`REFERENCES` column privilege reconciliation + `PUBLIC` `aclexplode()` / global-or-schema `pg_default_acl` check; type-only `oidvectortypes()` + overload detection; `pg_proc.proowner` & `search_path=pg_catalog, public` check; `public` `CREATE = false`; `maushuu_auth_issuer` revokes sessions cleanly; `mustChangePassword=true` blocks normal session; 3-phase `OWNER TO` transfer succeeds & Phase 3 cleanup blocks `SET ROLE` `42501`; verified seed RBAC `ADMIN`-only pass vs `CUSTOMER`/`KITCHEN`/`MANAGER` fail `42501`; explicit `BEGIN; SET LOCAL ROLE ...; COMMIT;` + `_prisma_migrations` lockdown) |
| **9** | `20261128_wave_b1_orders_subscriptions_lifecycle` | New: `OrderStatusHistory`, `OrderType`, `OrderStatus`, `SubscriptionStatus`, `MealSelectionStatus`, `PauseStatus`. Modified: `CustomerPreference`, `SubscriptionPause`, `Subscription` (`defaultDeliverySlotId` `RESTRICT`), `SubscriptionMealSelection`, `Order` (`deliverySlotId` `RESTRICT` + `CHECK`), `OrderItem`, `OrderChannel` (`OrderChannelType`), `OrderCancellation`, `MealPlan` | Migration #8 (`MealSlot`) | Fixes 1:1 bugs (`CustomerPreference`, `SubscriptionPause`) and wires subscriptions → per-window `DAILY_FULFILLMENT` orders with non-conflicting `ON DELETE RESTRICT` + idempotency | Multiple pauses & preferences; duplicate daily order rejected (`23505`); daily order without `deliverySlotId` rejected (`23514`); referenced `DeliverySlot` delete blocked (`23503`) |
| **10** | `20261128_wave_b3_scheduled_batch_delivery` | New: `DeliveryBatch`, `DeliveryBatchStatus`, `DeliveryStatus`, `DeliveryProofType`. Modified: `DeliverySlot`, `Delivery` (`deliverySlotId` `RESTRICT`), `DeliveryAttempt`, `DeliveryProof`, `Address` | Migrations #8, #9 | Implements scheduled batch delivery (morning BF+Lunch runs), reusable delivery windows (`isActive` soft-deactivation), address snapshots, and redelivery links | 1 `DeliverySlot` reusable across days; soft-deactivation keeps order/delivery history valid; 1 `DeliveryBatch` containing multiple independent `Delivery` stops; single default `Address` per user |
| **11** | `20261128_wave_b4_kitchen_inventory_wastage` | New: `StockTake`, `StockTakeItem` (`inventoryBatchId` `RESTRICT`), `StockTakeStatus`, `KitchenBatchStatus`, `InventoryBatchStatus`, `InventoryDeductionStatus`. Modified: `KitchenBatch`, `ProductionTask` (`ProductionTaskStatus.PACKING`, `deductionStatus`), `ProductionIngredientUsage` (non-null `inventoryBatchId` `RESTRICT`, `Decimal(12,3)`/`Decimal(12,4)`, `CHECK > 0`), `ProductionVariance`, `IngredientReceiptItem`, `InventoryBatch` (`Decimal(12,3)`/`Decimal(12,4)`), `InventoryMovement` (`batchId` `RESTRICT`, `WASTAGE`), `PurchaseOrder`, `Wastage` (`inventoryBatchId` `RESTRICT`, `WastageType` expanded), `PackagingConsumption`, `PackagingMovement`, `Ingredient.expectedWastagePct` | Migrations #8, #9 | Unifies production batches, BOM variance, FIFO/FEFO inventory batches, non-null batch consumption uniqueness, strict shortage block, direct market receipts, wastage costing, and stock takes | Negative `remainingQuantity` or `quantity <= 0` rejected (`23514`); null `inventoryBatchId` rejected (`23502`); duplicate batch usage / `idempotencyKey` rejected (`23505`); shortage rolls back cleanly |
| **12** | `20261128_wave_b5_finance_payments_costing` | New: `PaymentWebhookEvent` (`WebhookEventStatus`, `retryCount`, `maxAttempts`, `claimVersion`, `nextRetryAt`, `lastAttemptAt`, `claimedBy`, `leaseExpiresAt`, `@@unique([provider, providerEventId])`), `SupplierPayable`, `PaymentStatus`, `RefundStatus`, `InvoiceStatus`, `SupplierPayableStatus`, `ExpenseStatus`, `CouponDiscountType`. Modified: `Payment` (`currency VARCHAR(3) DEFAULT 'INR'`, `Payment_currency_supported_inr` `CHECK ("currency" = 'INR')`), `PaymentDetail`, `Refund` (inherits `'INR'` from `Payment.currency`), `Invoice`, `Tax` (`TaxType` expanded + `Tax_single_parent_chk`), `Expense` (`ExpenseCategory` expanded), `MealCosting` (`cost` preserved, `costBreakdownJson`, `calculatedById`), `IngredientPriceHistory` (`unit`), `MealPlan`, `Order`, `OrderItem`, `Coupon`, `CouponUsage` | Migrations #9, #11 | Fixes payment retries + 1-captured guard, INR-only DB currency constraint & non-INR rejection + inherited refund currency, exact minor-unit/Decimal checks, 4-field duplicate-refund validation, separate claim-and-lease recovery, exclusive `Tax` ownership, `SupplierPayable`, `MealCosting` history, and `Decimal(12,2)` precision | Failed payment + successful retry; `Payment_currency_supported_inr` rejects `'USD'`/`'inr'` (`23514`); 2nd `CAPTURED` rejected (`23505`); Scenarios `W1`–`W11` + `Scenario W12` (non-INR event `FAILED` + alert); `Tax` XOR rejected (`23514`) |
| **13** | `20261128_wave_b6_data_integrity_indexes` | New: `FeedbackStatus`, `DeliveryAssignmentStatus`, `NotificationStatus`. Modified: remaining untyped status fields, all remaining missing FK/composite indexes, and missing `updatedAt` timestamps | Migrations #8–#12 | Dedicated hardening pass ensuring 0 untyped operational statuses, 0 unindexed operational FKs, and full auditability | Catalog query confirming 0 untyped operational `status` strings & all core FK indexes present |
| **14** | `20261128_wave_c_comms_feedback_growth` *(Deferred Post-MVP APIs — Locked Decision #3)* | Optional/New: `FaqItem`, `KitchenCapacityConfig`, `PhoneOtpVerification`, `NotificationChannel`, `FeedbackType`, `PortionFeedback`, `PlanType`. Modified: `Notification`, `NotificationTemplate`, `MarketingConsent`, `FeedbackSuggestion`, `CustomerServiceTicket`, `Coupon`, `Referral`, `CustomerProfile`, `AddOn`, `MealPlan` | Migrations #8–#13 + MVP APIs | Cleanly isolates WhatsApp metadata, multi-dimension surveys, NPS, support SLA, targeted coupons, and referral guards until after core DB & MVP APIs ship | Per-channel `MarketingConsent`; multi-rating + NPS feedback; duplicate `Referral.referredUserId` rejected |

---

## 9. Validation & Testing Strategy

### 9.1 Per-Migration Standard Verification Suite
After **every** migration (#8 through #14):
1. `npx prisma validate` (schema syntax & relation integrity).
2. `npx prisma migrate deploy` on local `meal_service` (plus `npx prisma generate`).
3. `npx prisma migrate status` (0 pending migrations).
4. **Prisma Schema Drift Check (PSL-Backed Elements Only):** `npx prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --exit-code` verifies tables, columns, enums, regular indexes, and foreign keys declared in `schema.prisma`.
   - **CRITICAL LIMITATION:** `prisma migrate diff` **CANNOT** verify custom PostgreSQL partial unique indexes (`WHERE ...`) or `CHECK` constraints because Prisma Schema Language (PSL) does not represent them natively — in fact, `migrate diff` would treat them as unmanaged DB objects and omit or drop them if run blindly!
5. **Mandatory PostgreSQL Catalog Verification SQL (Replaces `migrate diff` for Custom Constraints & Partial Indexes):** Every migration that creates or touches partial unique indexes or `CHECK` constraints must pass direct catalog inspection queries plus rolled-back negative tests (`SQLSTATE 23505` / `23514`):
   ```sql
   -- Verify custom partial unique indexes & predicates
   SELECT c.relname AS table_name,
          i.relname AS index_name,
          pg_get_indexdef(idx.indexrelid) AS index_ddl,
          pg_get_expr(idx.indpred, idx.indrelid) AS predicate
   FROM pg_index idx
   JOIN pg_class i ON i.oid = idx.indexrelid
   JOIN pg_class c ON c.oid = idx.indrelid
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND idx.indpred IS NOT NULL
   ORDER BY c.relname, i.relname;

   -- Verify all custom CHECK constraints (contype = 'c')
   SELECT conrelid::regclass AS table_name,
          conname AS constraint_name,
          pg_get_constraintdef(oid) AS constraint_definition
   FROM pg_constraint
   WHERE contype = 'c'
     AND connamespace = 'public'::regnamespace
   ORDER BY conrelid::regclass::text, conname;
   ```
6. Additional catalog check for `DECIMAL(12,2)` / `DECIMAL(10,3)` / `DECIMAL(6,2)` precisions, FK `ON DELETE` actions, and enum values (`EGGETARIAN` absent from `DietaryType`).
7. `npx tsc --noEmit`, `npx eslint`, and `npx prisma db seed` run **twice** to confirm zero seed regressions.

### 9.2 Mandatory Business-Scenario Integration Tests (Executed inside rolled-back DB transactions or test suite)

1. **Multiple Subscription Pauses:** Create `Subscription` → insert Pause #1 (`2026-12-01`–`2026-12-03`) → insert Pause #2 (`2026-12-10`–`2026-12-12`) → assert both rows persist cleanly.
2. **Multiple Dietary Preferences:** Create `CustomerProfile` → insert `CustomerPreference` (`diet_type=PURE_VEG`) and (`spice_level=LOW`) → assert both succeed; attempt second `spice_level` for same customer → assert `P2002` / `23505`.
3. **Failed Payment + Successful Retry + Duplicate Capture Guard:** Create `Order` → insert `Payment` #1 (`status=FAILED`, `providerPaymentId=null`) → insert `Payment` #2 (`status=CAPTURED`) → assert both persist; attempt `Payment` #3 (`status=CAPTURED`) for same `orderId` → assert PostgreSQL rejects with `SQLSTATE 23505`.
4. **30-Day Menu (4 Slots/Day, Reuse Without Duplication):** Seed 1 `MenuCycle` + 30 `MenuCycleDay` rows (including Day 5 Friday international note) + 120 `MenuCycleItem` rows reusing shared `Meal` IDs (with `Meal.protein = 34.70`, `Meal.fibre = 12.40`, `Meal.nutritionStatus = UNVERIFIED`) → assert 120 slots exist and fractional macros do not round.
5. **Idempotent Daily Subscription Order Generation:** Create active `Subscription` (`defaultAddressId`, `defaultDeliverySlotId`) → create `Order` (`orderType=DAILY_FULFILLMENT`, `serviceDate=2026-12-01`, `OrderItem.planId=null`, `mealSlot=BREAKFAST`) → attempt identical second `DAILY_FULFILLMENT` order for same `(subscriptionId, serviceDate, deliverySlotId)` → assert `SQLSTATE 23505` rejection.
6. **Scheduled Delivery Batch with Multiple Customer Stops:** Create `DeliverySlot` (`MORNING_BATCH`, `[BREAKFAST, LUNCH]`) + `DeliveryBatch` assigned to 1 `DeliveryPartner` → attach 2 customer `Delivery` rows (`stopSequence=1,2`) → mark Stop #1 `DELIVERED` (with `DeliveryProof`) and Stop #2 `FAILED` (with `DeliveryFailure`) → assert independent stop states and batch traceability.
7. **Production Batch Consuming Inventory Batches (FEFO, No Double Deduction):** Create 2 `InventoryBatch` rows (`expiryDate` Day+2 qty `50.000`, Day+5 qty `50.000`) → deduct `60.000` via `ProductionIngredientUsage` + `InventoryMovement` (`idempotencyKey`) → assert Batch 1 `remainingQuantity = 0.000` (`DEPLETED`) and Batch 2 `remainingQuantity = 40.000`; replay same `idempotencyKey` → rejected (`23505`); attempt negative `remainingQuantity` → rejected by `CHECK` constraint.
8. **Wastage Record with Quantity, Unit & Cost:** Create `Wastage` (`type=COOKING`, `quantity=2.500`, `unit=KG`, `cost=450.00`) and returned-food `Wastage` (`ingredientId=null`, `mealId`, `type=RETURNED_FOOD`, `cost=120.00`) → assert both persist cleanly.
9. **Invoice Retaining Historical Tax & Discount Values:** Issue `Invoice` (`invoiceNumber`, `subtotal=3000.00`, `discountAmount=300.00`, `taxAmount=135.00`, `totalAmount=2835.00`) with linked `Tax` (`CGST 2.5%`, `SGST 2.5%`) and `CouponUsage` (`discountApplied=300.00`) → update `Coupon.discountValue` and `MealPlan.price` → assert `Invoice` and `CouponUsage` amounts remain `300.00` / `135.00` / `2835.00`.

---

## 10. Risk Assessment

| Risk | Severity | Impact & Mitigation |
|---|---|---|
| **Prisma 7 `migrate dev` / `migrate diff` Flagging Custom Partial Indexes & `CHECK` Constraints** | **High** | Because PSL cannot declare `WHERE` partial unique indexes or `CHECK` constraints, running `prisma migrate dev` later may detect them as drift and propose dropping them. **Mitigation:** Maintain Migrations #8–#14 via `prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --script` + review + `prisma migrate deploy` (exact workflow verified in Phase 1.1) and maintain a clean check-script verifying custom constraints remain intact. |
| **Converting `Meal.protein`/`carbs`/`fat` (`Int?` → `Decimal(6,2)`) & `MealIngredient.quantity` (`Float?` → `Decimal(10,3)`)** | **Medium** | Zero risk while tables have `0` rows. Generated Prisma Client types change from `number \| null` to `Prisma.Decimal \| null` — backend services must convert cleanly via `Number()` or `Prisma.Decimal` arithmetic. |
| **Removing `DeliverySlot.startTime`/`endTime` `DateTime` Assumptions** | **Low** | Making legacy `DateTime` columns optional (or replacing cleanly while `0` rows exist) avoids breaking future recurring window queries. |
| **Non-Null `IngredientReceiptItem.purchaseOrderItemId`** | **Medium** | If not made nullable in Migration #11, fresh local market purchases cannot be logged into inventory without fabricating dummy POs. Explicitly resolved in Wave B4. |
| **Migration Scope Creep / Implementing Auth APIs Before DB Lock** | **Low** | Complete all approved schema migrations (**Migrations #8–#13**, and **#14** if approved) **before** starting Phase 1.2B Auth/RBAC or domain API implementation so Prisma Client types, constraints, and enums are locked from day 1. |
| **Untouched Safety Assets** | **Controlled** | `meal_service_restore_test_20261128` and `C:/Users/nidhi/backups/meal_service/meal_service_backup_20261128_114455.dump` stay untouched throughout planning and execution. |

---

## 11. Deferred Improvements (Wave C & Post-MVP — Locked Decision #3)

To prevent blocking core MVP database lock and API delivery, **Wave C (Migration #14) is explicitly deferred until after core database migrations (#8–#13) and MVP API implementation are complete**:
- **Wave C (Migration #14 — Post-MVP API Phase):** `FaqItem`, `KitchenCapacityConfig`, `PhoneOtpVerification`, `Notification` WhatsApp provider delivery fields & `NotificationTemplate` approval metadata, per-channel `MarketingConsent`, multi-dimension `FeedbackSuggestion` ratings & NPS, `CustomerServiceTicket` SLA fields, targeted `Coupon` rules, `Referral` anti-double-claim constraint & referral code, `AddOn` nutrition/`isActive`, `MealPlan.planType`.
- **Post-MVP / External Service Phase:** WhatsApp chatbot conversation state machine (`C-017`), route geo-coordinates (`Address.latitude`/`longitude`) for automated route optimization (`B-048`), and store-credit monetary wallet (if distinct from `LoyaltyAccount` points).

---

## 12. Final Recommended Implementation Order (Database-First Approved Sequence)

1. **Owner Final Implementation Sign-Off** on **Revision 18** (all 5 locked Business Decisions + INR-only payment currency validation + density/piece provenance with `SET search_path = pg_catalog, public`, explicit schema qualification, & valid `NULLIF(...)`, Phase 1 `_prisma_migrations` ownership pre-transfer + Phase 2 ownership assertion in placeholder-free Migration #8 SQL, corrected Single Authoritative Final Permission Block [restoring `maushuu_conversion_verifier` `SELECT ("id", "status", "lockedUntil", "mustChangePassword")` on `"User"`, fixing `"Ingredient"` `GRANT UPDATE` by removing non-existent `"description"`, grant-ordered `UserSession` isolation, preserving 13-of-14 `"User"` `SELECT` cols for runtime], trusted account-registration decision **`DEC-AUTH-REG-01`**, `issue_user_session(...)` enforcing `mustChangePassword = false` via `pg_catalog.pg_advisory_xact_lock` + restricted `AccountToken` change flow, executable 3-phase `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` + Phase 3 cleanup, expanded `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev18`, `V5C-Rev18`, `V8A-Rev18`, & `V8B-Rev18` verification queries [`PUBLIC` checked via `aclexplode()` + `grantee = 0`, global/schema `pg_default_acl`, `oidvectortypes(p.proargtypes)` type-only signatures + overload checks, explicit 10-table existence validation, and column-level `REFERENCES` reconciliation], expanded 4-tier Auth-Service threat model [Tiers A, B, C1–C3, D], explicit `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;` Prisma 7 migration transactions + `"_prisma_migrations"` lockdown, verified `prisma/seed.ts` RBAC expectations, atomic `UNVERIFIED` reset, and bidirectional meal invalidation finalized; pending non-schema business-owner policy decision **`DEC-TO-TASTE-01`**, plus executing the documented PostgreSQL role-provisioning checklist and setting `log_parameter_max_length = 0`).
2. **Execute Core MVP Database Migrations Sequentially BEFORE Phase 1.2B Auth/RBAC APIs (Each Independently Validated via Section 9.1 + Catalog Checks + Rolled-Back Negative Tests):**
   - **Step 1:** Migration #8 (**Wave B2** — Menu, Option B Slots + Publication Trigger, State-Specific `IngredientYieldFactor`, Recipes, Nutrition, Allergens)
   - **Step 2:** Migration #9 (**Wave B1** — Orders, Subscriptions, Per-Window Daily Order `CHECK` + Idempotency + `DeliverySlot` `RESTRICT`, Preferences/Pause fixes)
   - **Step 3:** Migration #10 (**Wave B3** — Scheduled Delivery Batches, `DeliverySlot` Soft-Deactivation & `RESTRICT` FKs)
   - **Step 4:** Migration #11 (**Wave B4** — Kitchen Production, Non-Null `ProductionIngredientUsage.inventoryBatchId` `RESTRICT`, Atomic FEFO Deduction + Shortage Block, Wastage, StockTake)
   - **Step 5:** Migration #12 (**Wave B5** — Payment Retries, Provider-Scoped Webhooks + Separate Claim-and-Lease Recovery Model with `claimVersion` Fencing, Invoices, Exclusive `Tax`, `SupplierPayable`, Unit-Normalized `MealCosting` History, `Decimal(12,2)`)
   - **Step 6:** Migration #13 (**Wave B6** — Remaining Enums, 61 FK/Composite Indexes, `updatedAt` Timestamps)
3. **Run Full Scenario Validation Suite & PostgreSQL Catalog Checks** against `meal_service` inside rolled-back transactions (keeping `meal_service` clean with only seeded RBAC data).
4. **Proceed to Phase 1.2B (Unified Authentication & RBAC APIs) & Core MVP Domain APIs** on top of the finalized, locked PostgreSQL schema and regenerated Prisma 7 client.
5. **Execute Wave C (Migration #14) After Core DB + MVP APIs Complete** (Locked Decision #3), when adding WhatsApp automation, NPS surveys, support SLAs, and growth/referral enhancements.

---

## Technical Review Corrections – Revision 2

This section consolidates all **12 mandatory technical corrections** applied across this plan in Revision 2. Each item documents the original issue, corrected architecture, rationale, exact database impact, migration number, and validation test.

### 1. Payment Webhook Idempotency (`PaymentWebhookEvent`)
- **Original issue:** `PaymentWebhookEvent.providerEventId` used global `@unique` (`String @unique`), lacked an explicit processing lifecycle enum (`WebhookEventStatus`), and had no direct link to `Refund` for refund webhook correlation. Duplicate or concurrent payment/refund webhooks and repeated refund events needed explicit PostgreSQL concurrency boundaries.
- **Corrected design:**
  - Replace global `@unique` on `providerEventId` with composite uniqueness `@@unique([provider, providerEventId])`.
  - Add `enum WebhookEventStatus { RECEIVED PROCESSING PROCESSED IGNORED FAILED }`, `status WebhookEventStatus @default(RECEIVED)`, `refundId String?` (`Refund? @relation(..., onDelete: SetNull)`), `updatedAt DateTime @updatedAt`, plus `@@index([status, receivedAt])` and `@@index([refundId])`.
  - **Duplicate & Concurrent Delivery Flow (Unified in Revision 5 under Separate Claim-and-Lease Model):**
    1. Gateway webhook hits handler → verify HMAC signature → execute `tx_ingress`: `INSERT INTO "PaymentWebhookEvent" (...) ON CONFLICT ("provider", "providerEventId") DO NOTHING RETURNING id` (`RECEIVED`, `retryCount = 0`, `claimVersion = 0`). If 0 rows returned and existing status is `PROCESSED`/`IGNORED`, immediately return `200 OK` (no-op).
    2. Separate **Event Claim (`tx_claim`)** commits `status = 'PROCESSING'`, `claimedBy`, `leaseExpiresAt`, `claimVersion = claimVersion + 1` (using `FOR UPDATE SKIP LOCKED`) with no `Payment` changes; separate **Event Processing (`tx_process`)** then verifies `(claimedBy, claimVersion, leaseExpiresAt > NOW())`, acquires `pg_advisory_xact_lock(hashtext('payment:order:' || orderId))`, and locks `Payment` `FOR UPDATE`.
    3. Enforce strict forward state transitions:
       - Capture webhook: valid only from `INITIATED`, `PENDING`, or `AUTHORIZED` → `CAPTURED` (if already `CAPTURED`/`PARTIALLY_REFUNDED`/`REFUNDED`, mark event `IGNORED` as duplicate/stale).
       - Refund webhook: valid only when `Payment.status IN ('CAPTURED', 'PARTIALLY_REFUNDED')`. Verify `Refund` uniqueness (`providerRefundId @unique`) and assert `SUM(processed_and_requested_refunds) <= Payment.amount` before updating `Payment.status` to `PARTIALLY_REFUNDED` (when cumulative refunded `< amount`) or `REFUNDED` (when cumulative refunded `== amount`) and linking `PaymentWebhookEvent.refundId`.
    4. `tx_process` atomically commits `Payment`/`Refund` + `PaymentWebhookEvent.status = 'PROCESSED'` (clearing claim/lease fields); on processing error, `tx_process` rolls back completely and a separate ownership-fenced **`tx_fail`** persists `FAILED`, `retryCount + 1`, and `nextRetryAt` (see [`Final Technical Review – Revision 5`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-5)).
- **Reason for correction:** Different gateways (e.g., Razorpay vs Stripe vs Cashfree) can emit colliding event IDs; furthermore, without `INSERT ... ON CONFLICT DO NOTHING` + transaction-scoped advisory locking + refund sum bounds, parallel retries can double-capture or over-refund an order.
- **Database impact:** Unique constraint `"PaymentWebhookEvent_provider_providerEventId_key" UNIQUE ("provider", "providerEventId")`; new enum `WebhookEventStatus`; nullable FK `refundId → Refund.id (ON DELETE SET NULL)`; indexes on `[status, receivedAt]` and `[refundId]`.
- **Migration affected:** Migration #12 (`20261128_wave_b5_finance_payments_costing`).
- **Validation test:** Insert two events with identical `providerEventId` across `provider='RAZORPAY'` and `provider='STRIPE'` → succeeds; insert duplicate `('RAZORPAY', 'evt_1')` → rejected (`SQLSTATE 23505`); replay capture/refund webhook on an already-`CAPTURED`/`REFUNDED` payment → event marked `IGNORED` / refund rejected, order total captured & refunded never exceeds `Payment.amount`.

### 2. Payment Retry and Capture Protection
- **Original issue:** Payment state wording needed explicit verification across all 8 states to ensure only true capture marks an order paid and that refunded/settled payments remain protected against accidental re-capture.
- **Corrected design:**
  - Confirm all 8 `PaymentStatus` enum values: `INITIATED`, `PENDING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `EXPIRED`, `PARTIALLY_REFUNDED`, `REFUNDED`.
  - Establish strict business rule: an `Order` is considered **paid ONLY when a linked `Payment` reaches `CAPTURED`** (later transitioning to `PARTIALLY_REFUNDED` or `REFUNDED` if refunded). `INITIATED`, `PENDING`, `AUTHORIZED`, `FAILED`, and `EXPIRED` never satisfy order payment completion.
  - Retain PostgreSQL partial unique index:
    ```sql
    CREATE UNIQUE INDEX "Payment_one_captured_per_order_key"
      ON "Payment" ("orderId")
      WHERE "status" IN ('CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED');
    ```
- **Reason for correction:** Dropping `Payment.orderId @unique` enables failed/abandoned checkout retries, while including all three settled states (`CAPTURED`, `PARTIALLY_REFUNDED`, `REFUNDED`) prevents capturing a second payment for an already-paid or already-refunded order.
- **Database impact:** Partial unique index `Payment_one_captured_per_order_key` on `Payment(orderId)`; composite index `Payment(orderId, status)`.
- **Migration affected:** Migration #12 (`20261128_wave_b5_finance_payments_costing`).
- **Validation test:** Insert `FAILED`, `EXPIRED`, and `CAPTURED` payments for 1 `orderId` → succeeds; attempt a 2nd `CAPTURED` payment (even after the 1st transitions to `PARTIALLY_REFUNDED` or `REFUNDED`) → rejected with `SQLSTATE 23505`.

### 3. Daily Order Validation (`Order_daily_fulfillment_required_fields` + Clean Idempotency)
- **Original issue:** Section 4.1 Decision B and Section 7.2 differed (`COALESCE("deliverySlotId", '')` vs direct column), and `Order` had no PostgreSQL `CHECK` constraint guaranteeing that `DAILY_FULFILLMENT` orders actually contain non-null `subscriptionId`, `serviceDate`, and `deliverySlotId`. Without that `CHECK`, `NULL` values in `deliverySlotId` would bypass standard PostgreSQL unique index equality (`NULL <> NULL`) and permit duplicate daily orders.
- **Corrected design:**
  - Add PostgreSQL `CHECK` constraint:
    ```sql
    ALTER TABLE "Order"
      ADD CONSTRAINT "Order_daily_fulfillment_required_fields"
      CHECK (
        "orderType" <> 'DAILY_FULFILLMENT'
        OR ("subscriptionId" IS NOT NULL AND "serviceDate" IS NOT NULL AND "deliverySlotId" IS NOT NULL)
      );
    ```
  - Simplify partial unique index (no `COALESCE` needed):
    ```sql
    CREATE UNIQUE INDEX "Order_daily_sub_slot_idempotency_key"
      ON "Order" ("subscriptionId", "serviceDate", "deliverySlotId")
      WHERE "orderType" = 'DAILY_FULFILLMENT';
    ```
  - **Multi-Window Same-Day Behavior:** Subscribers receiving both `MORNING_BATCH` (Breakfast + Lunch) and `EVENING_BATCH` (Snack + Dinner) cleanly get one `DAILY_FULFILLMENT` order per `(subscriptionId, serviceDate, deliverySlotId)` window on the same date, while duplicate cron runs for the same slot are blocked by PostgreSQL.
- **Reason for correction:** Eliminates `NULL` uniqueness loopholes in PostgreSQL partial unique indexes and enforces structural integrity at the SQL layer rather than relying solely on TypeScript cron code.
- **Database impact:** `CHECK` constraint `Order_daily_fulfillment_required_fields` and partial unique index `Order_daily_sub_slot_idempotency_key` on `"Order"`.
- **Migration affected:** Migration #9 (`20261128_wave_b1_orders_subscriptions_lifecycle`).
- **Validation test:** Insert `DAILY_FULFILLMENT` order with `deliverySlotId = NULL` → rejected (`SQLSTATE 23514`); insert duplicate `(subscriptionId, '2026-12-01', morningSlotId)` → rejected (`SQLSTATE 23505`); insert `(subscriptionId, '2026-12-01', eveningSlotId)` → succeeds.

### 4. Inventory Transaction Safety (`InventoryDeductionStatus` & 8-Step Atomic FEFO)
- **Original issue:** `InventoryMovement.idempotencyKey @unique` alone did not track task-level deduction completion on `ProductionTask` or prevent duplicate batch usage rows inside `ProductionIngredientUsage`.
- **Corrected design:**
  - Add `enum InventoryDeductionStatus { PENDING DEDUCTED REVERSED }` and `deductionStatus InventoryDeductionStatus @default(PENDING)` on `ProductionTask`.
  - Add `@@unique([productionTaskId, ingredientId, inventoryBatchId])` on `ProductionIngredientUsage`.
  - **8-Step Atomic FEFO Deduction Transaction:**
    1. `BEGIN` PostgreSQL transaction.
    2. `SELECT ... FROM "ProductionTask" WHERE id = $taskId FOR UPDATE` → if `deductionStatus <> 'PENDING'`, exit cleanly (idempotent no-op).
    3. Convert required BOM ingredient quantities into each `Ingredient.baseUnit` (fail and rollback immediately with `MISSING_UNIT_CONVERSION_FACTOR` if conversion factor is absent).
    4. Lock candidate batches in FEFO order: `SELECT * FROM "InventoryBatch" WHERE "ingredientId" = $ingId AND "status" = 'AVAILABLE' AND "remainingQuantity" > 0 AND ("expiryDate" IS NULL OR "expiryDate" >= $prodDate) ORDER BY "expiryDate" ASC NULLS LAST, "receivedAt" ASC FOR UPDATE`.
    5. Verify `SUM(remainingQuantity) >= requiredQty`; if short, rollback or explicitly record authorized shortfall per kitchen policy (never leave partial deductions).
    6. Allocate quantities across batches sequentially (`take = MIN(needed, batch.remainingQuantity)`).
    7. For each allocated slice: decrement `InventoryBatch.remainingQuantity` (guarded by `CHECK ("remainingQuantity" >= 0)`, updating `status = 'DEPLETED'` when `0`), insert `ProductionIngredientUsage` (`@@unique([productionTaskId, ingredientId, inventoryBatchId])`), and insert `InventoryMovement` (`idempotencyKey = "PROD:" + taskId + ":" + ingId + ":" + batchId`).
    8. Update `ProductionTask.deductionStatus = 'DEDUCTED'` and `COMMIT`.
- **Reason for correction:** Guarantees all-or-nothing FEFO consumption under concurrent kitchen batch completions, eliminating partial usage writes and retry double-deductions.
- **Database impact:** Enum `InventoryDeductionStatus`; column `ProductionTask.deductionStatus` + index; unique key `"ProductionIngredientUsage_productionTaskId_ingredientId_inventoryBatchId_key"`.
- **Migration affected:** Migration #11 (`20261128_wave_b4_kitchen_inventory_wastage`).
- **Validation test:** Execute 2 parallel deductions on the same `ProductionTask` → second blocks on `FOR UPDATE`, observes `deductionStatus = DEDUCTED`, and inserts 0 duplicate usages; direct duplicate insert into `ProductionIngredientUsage` for the same `(productionTaskId, ingredientId, inventoryBatchId)` → rejected (`SQLSTATE 23505`).

### 5. Inventory Unit Conversions & Strict Density / Piece-Weight Rule
- **Original issue:** Having `MeasurementUnit` on `Ingredient`, `MealIngredient`, and `InventoryBatch` did not specify cross-dimension conversion rules or explicit conversion factors (`g/mL`, `g/piece`), risking silent `1g = 1mL` assumptions.
- **Corrected design:**
  - Group `MeasurementUnit` into strict dimension families:
    - **Mass:** `GRAM`, `KG` (`1 KG = 1000 GRAM`)
    - **Volume:** `ML`, `LITER`, `TSP` (`5 ML`), `TBSP` (`15 ML`), `CUP` (`240 ML`)
    - **Count:** `PIECE`
    - **Unmeasured:** `TO_TASTE` (excluded from deterministic inventory deduction / macro weight unless standardized to a measured amount)
  - Add `densityGramsPerMl Decimal? @db.Decimal(6, 4)` and `gramsPerPiece Decimal? @db.Decimal(8, 2)` on `Ingredient`.
  - **Strict Conversion Policy:** Backend conversion utilities **NEVER** assume `1 g = 1 mL`. Any Mass ↔ Volume conversion requires non-null `Ingredient.densityGramsPerMl`, and any `PIECE` ↔ Mass conversion requires non-null `Ingredient.gramsPerPiece`. If absent, inventory deduction, costing, and recipe nutrition calculation **must fail loudly** with domain error `MISSING_UNIT_CONVERSION_FACTOR`.
- **Reason for correction:** Indian vegetarian kitchen staples differ dramatically in density (`cooking oil ≈ 0.92 g/mL`, `whole wheat flour ≈ 0.55 g/mL`, `paneer pieces/rotis` vary by unit weight). Silent `1g = 1mL` causes severe inventory shrinkage drift and inaccurate macro reporting.
- **Database impact:** Two nullable decimal columns (`densityGramsPerMl`, `gramsPerPiece`) on `Ingredient`.
- **Migration affected:** Migration #8 (`20261128_wave_b2_menu_recipes_nutrition_allergens`).
- **Validation test:** Insert liquid ingredient with `baseUnit = LITER` and recipe `MealIngredient` in `TBSP` → succeeds via pure Volume family; attempt Mass ↔ Volume conversion (`ML` recipe against `GRAM` base) with `densityGramsPerMl = NULL` → fails cleanly with `MISSING_UNIT_CONVERSION_FACTOR`; set `densityGramsPerMl = 0.9200` → converts accurately.

### 6. Nutrition & Recipe Accuracy (`Ingredient` Basis State, `Meal_servings_positive` & Yield Rules)
- **Original issue:** Boolean `Ingredient.isNutritionVerified` could not distinguish `UNVERIFIED` vs `PROVISIONAL` vs `VERIFIED` vs `NEEDS_RECALCULATION` or record which physical state (`RAW`/`DRY`/`COOKED`) the ingredient's per-100g macros belong to, and `Meal.servingsPerRecipe` had no `CHECK >= 1` guard.
- **Corrected design:**
  - Replace `Ingredient.isNutritionVerified Boolean` with:
    - `nutritionBasisState IngredientState @default(RAW)`
    - `nutritionStatus NutritionVerificationStatus @default(UNVERIFIED)`
    - `nutritionSource String?`
  - Add PostgreSQL `CHECK` constraint on `Meal`: `ALTER TABLE "Meal" ADD CONSTRAINT "Meal_servings_positive" CHECK ("servingsPerRecipe" >= 1);`.
  - **Raw / Dry / Cooked / Prepared Conversion Formula (Superseded in Revision 3 Item 3 by `IngredientYieldFactor`):** Convert recipe mass into nutritional basis mass using the exact `(fromState = nutritionBasisState, toState = measurementState)` `IngredientYieldFactor.yieldFactor` via `equivalentBasisGrams = recipeGrams / yieldFactor`, sum all non-`isToTaste` ingredients, and divide by `Meal.servingsPerRecipe`.
  - **Governance Rule:** Automated BOM recalculation **NEVER** sets `Meal.nutritionStatus = 'VERIFIED'` (it assigns `PROVISIONAL` when calibrated or `UNVERIFIED` when any ingredient is unverified/missing yield factor). Editing any `MealIngredient` or referenced `Ingredient` macro/yield field resets linked `Meal.nutritionStatus` to `NEEDS_RECALCULATION`.
- **Reason for correction:** Prevents dividing by zero on recipe yields, distinguishes USDA/IFCT/brand label raw nutrition from cooked weights (e.g., soaked/boiled `soya dry` or `brown rice`), and preserves nutritional regulatory accuracy against the 30-day menu (`25/30 UNVERIFIED`, `5/30 PROVISIONAL`).
- **Database impact:** Replace `Ingredient.isNutritionVerified` with `nutritionBasisState`, `nutritionStatus`, `nutritionSource` + `@@index([nutritionStatus])`; add `Meal_servings_positive` `CHECK` constraint.
- **Migration affected:** Migration #8 (`20261128_wave_b2_menu_recipes_nutrition_allergens`).
- **Validation test:** Insert `Meal` with `servingsPerRecipe = 0` → rejected (`SQLSTATE 23514`); run BOM macro calculation using verified/provisional ingredients → `Meal.nutritionStatus` stays `PROVISIONAL` (never `VERIFIED`); update `Ingredient.proteinPer100` → linked `Meal.nutritionStatus` transitions to `NEEDS_RECALCULATION`.

### 7. `Tax` Exclusive Ownership (`Tax_single_parent_chk`)
- **Original issue:** Making both `Tax.invoiceId` and `Tax.orderId` nullable without an XOR check allowed orphan `Tax` rows (both null) or double-linked `Tax` rows (both set, causing double counting in GST reports).
- **Corrected design:**
  - Add PostgreSQL `CHECK` constraint:
    ```sql
    ALTER TABLE "Tax"
      ADD CONSTRAINT "Tax_single_parent_chk"
      CHECK (
        ("invoiceId" IS NOT NULL AND "orderId" IS NULL)
        OR ("invoiceId" IS NULL AND "orderId" IS NOT NULL)
      );
    ```
  - **Ownership Lifecycle Rule:** Pre-invoice checkout estimates store `Tax` under `orderId` (`invoiceId = NULL`); once an `Invoice` is issued, GST breakdown `Tax` rows (`CGST`/`SGST`/`IGST`) belong exclusively to `invoiceId` (`orderId = NULL`), while `Order.taxAmount` retains the order-level tax summary.
- **Reason for correction:** Enforces clean financial parent ownership in SQL and prevents GST tax totals from being summed twice across `Order` and `Invoice` joins.
- **Database impact:** `CHECK` constraint `Tax_single_parent_chk` on `"Tax"`.
- **Migration affected:** Migration #12 (`20261128_wave_b5_finance_payments_costing`).
- **Validation test:** Insert `Tax` with `(invoiceId = NULL, orderId = NULL)` or `(invoiceId = 'inv1', orderId = 'ord1')` → both rejected with `SQLSTATE 23514`; insert valid `CGST`/`SGST` attached only to `invoiceId` → succeeds.

### 8. Historical Costing (`MealCosting` Audit & Standard vs Actual Comparison)
- **Original issue:** `MealCosting` historical rows lacked the itemized per-ingredient cost snapshot JSON (`costBreakdownJson`) and actor audit FK (`calculatedById`), plus clear lifecycle rules for `IngredientPriceHistory` updates vs actual kitchen consumption variance.
- **Corrected design:**
  - Add `costBreakdownJson Json?` and `calculatedById String?` (`User? @relation(..., onDelete: SetNull)` + `@@index([calculatedById])`) on `MealCosting` alongside `effectiveFrom`, `effectiveTo?`, `isCurrent`, and `MealCosting_one_current_per_meal_key` (`WHERE "isCurrent" = true`).
  - **Recalculation Workflow:** Inside a single transaction when `IngredientPriceHistory` or `MealIngredient` changes: close the active `MealCosting` (`UPDATE "MealCosting" SET "isCurrent" = false, "effectiveTo" = NOW() WHERE "mealId" = $id AND "isCurrent" = true`) and insert a new active `MealCosting` (`isCurrent = true`, `effectiveFrom = NOW()`, full ingredient breakdown in `costBreakdownJson`, `calculatedById`).
  - **Standard vs Actual Reporting (Refined in Revision 3):** Margin analytics compare **standard recipe food cost** (`MealCosting.cost` per 1 serving in INR active at `Order.serviceDate`) directly against **actual batch food cost per produced meal** (`SUM("ProductionIngredientUsage"."quantity" * "ProductionIngredientUsage"."unitCost") / NULLIF("ProductionTask"."actualQuantity", 0)` — see Revision 3 Item 5 for full unit normalization).
- **Reason for correction:** Changing onion/paneer purchase prices must never erase historical COGS or auditability of how past food cost numbers were computed.
- **Database impact:** Two new columns + FK index on `MealCosting`, plus partial unique `MealCosting_one_current_per_meal_key`.
- **Migration affected:** Migration #12 (`20261128_wave_b5_finance_payments_costing`).
- **Validation test:** Close `MealCosting` v1 (`isCurrent = false`, `effectiveTo` set) and insert `MealCosting` v2 (`isCurrent = true`, populated `costBreakdownJson`) → succeeds; attempt simultaneous second `isCurrent = true` for same `mealId` → rejected (`SQLSTATE 23505`).

### 9. Menu Slot Design (`MenuCycleItem` Option A vs Recommended Option B)
- **Original issue:** Revision 1 used `@@unique([menuCycleDayId, mealSlot])` on `MenuCycleItem` without documenting the tradeoff against supporting alternate/swap meals per slot on a cycle day.
- **Corrected design:** Update the primary specification to **Option B (Recommended)** while clearly documenting Option A:
  - **Option A (`@@unique([menuCycleDayId, mealSlot])`):** Enforces strictly 1 dish per day per slot. Simple initially, but blocks offering a Jain/high-protein alternative in the same day-slot without altering unique constraints later.
  - **Option B — Recommended:** Replace with `@@unique([menuCycleDayId, mealSlot, mealId])`, add `sortOrder Int @default(0)`, and add partial unique index:
    ```sql
    CREATE UNIQUE INDEX "MenuCycleItem_one_default_per_slot_key"
      ON "MenuCycleItem" ("menuCycleDayId", "mealSlot")
      WHERE "isDefault" = true;
    ```
  - **Business & Migration Consequences:** Option B cleanly handles 1 default meal (`isDefault = true`) plus optional swap alternatives (`isDefault = false`) ordered by `sortOrder`, while still preventing duplicate assignment of the same `mealId` to the same slot.
- **Reason for correction:** Requirements (`B-008`, `C-006`) include meal swaps/preferences; supporting choice items in the cycle model up front avoids a breaking unique-index change after launch.
- **Database impact:** Unique constraint `"MenuCycleItem_menuCycleDayId_mealSlot_mealId_key"`, column `sortOrder`, partial unique index `MenuCycleItem_one_default_per_slot_key`.
- **Migration affected:** Migration #8 (`20261128_wave_b2_menu_recipes_nutrition_allergens`).
- **Validation test:** Insert 1 `isDefault = true` and 1 `isDefault = false` different `Meal` rows for `(day1, LUNCH)` → succeeds; insert 2nd `isDefault = true` in `(day1, LUNCH)` → rejected (`SQLSTATE 23505`); insert identical `mealId` twice in `(day1, LUNCH)` → rejected (`SQLSTATE 23505`).

### 10. `DietaryType` Strictly Vegetarian Alignment
- **Original issue:** Section 5.1 included `EGGETARIAN` inside `enum DietaryType`.
- **Corrected design:** Remove `EGGETARIAN` completely so `DietaryType` contains strictly vegetarian categories: `PURE_VEG`, `JAIN`, `VEGAN`.
- **Reason for correction:** Maushuu is explicitly positioned as a **100% pure vegetarian** meal subscription platform (`TGPC_Veg_Final.xlsx`, project business requirements); retaining `EGGETARIAN` violates core brand/kitchen dietary policy.
- **Database impact:** PostgreSQL enum `"DietaryType"` created strictly with `('PURE_VEG', 'JAIN', 'VEGAN')` (zero egg/non-veg values).
- **Migration affected:** Migration #8 (`20261128_wave_b2_menu_recipes_nutrition_allergens`).
- **Validation test:** Catalog query `SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_enum.enumtypid = pg_type.oid WHERE typname = 'DietaryType';` returns strictly `PURE_VEG`, `JAIN`, `VEGAN` (no `EGGETARIAN`).

### 11. Custom PostgreSQL Index & Constraint Validation
- **Original issue:** Section 9.1 Step 4 incorrectly stated that `prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --exit-code` explicitly tests partial unique indexes and `CHECK` constraints.
- **Corrected design:** Explicitly state in Section 9.1 and Section 10 that **`prisma migrate diff` does NOT verify partial unique indexes (`WHERE ...`) or `CHECK` constraints** because Prisma Schema Language (PSL) does not model them. Add dedicated PostgreSQL system catalog queries (`pg_index` + `pg_get_expr(idx.indpred, idx.indrelid)` and `pg_constraint WHERE contype = 'c'`) plus rolled-back negative tests asserting `SQLSTATE 23505` (unique index violations) and `SQLSTATE 23514` (`CHECK` constraint violations).
- **Reason for correction:** Relying on `prisma migrate diff` to verify custom SQL constraints creates a false sense of security and risks silently losing database-level invariants.
- **Database impact:** Read-only catalog verification queries + rolled-back negative test assertions run after every migration (#8–#14).
- **Migration affected:** All Migrations #8–#14 (`Section 9.1` verification pipeline).
- **Validation test:** Execute `pg_index` and `pg_constraint` catalog queries in Section 9.1 after Migration #8/#9/#11/#12 and assert every named partial unique index (`Payment_one_captured_per_order_key`, `Order_daily_sub_slot_idempotency_key`, `MenuCycleItem_one_default_per_slot_key`, `Address_one_default_per_user_key`, `MealCosting_one_current_per_meal_key`) and every `CHECK` constraint (`Order_daily_fulfillment_required_fields`, `Tax_single_parent_chk`, `InventoryBatch_remaining_non_neg`, `MenuCycleDay_day_range`, `Meal_servings_positive`, `MealIngredient_qty_non_neg`) is returned.

### 12. Migration Order & Database-First Sequence
- **Original issue:** Section 12 Step 1 left open whether to build Phase 1.2B Auth/RBAC APIs before completing database migrations.
- **Corrected design:** Retain exact migration order (**#8 B2 → #9 B1 → #10 B3 → #11 B4 → #12 B5 → #13 B6 → #14 Wave C**), and lock **database-first execution**: complete all approved database migrations (at minimum #8–#13, and #14 if approved) **before** starting Phase 1.2B Auth/RBAC or domain API implementation.
- **Reason for correction:** Locking the relational schema, constraints, enums, and generated Prisma Client types first prevents mid-API schema churn, double work, and type mismatches across services.
- **Database impact:** Zero structural change to migration #8–#14 sequence; governs Phase 1.2B execution order.
- **Migration affected:** Migrations #8–#14 prior to Phase 1.2B.
- **Validation test:** `npx prisma migrate status` confirms Migrations #1–#13 (or #14) are all applied cleanly with zero pending migrations and `npx prisma validate` + `npx tsc --noEmit` succeed before Phase 1.2B Auth/RBAC API files are created.

---

### Approved Business Decisions (Superseded Open Items — Locked in Revision 3)

All 5 business/architecture choices raised in Revision 2 are now **formally approved and locked** below (repeated alongside technical fixes in `Final Technical Review – Revision 3`).

---

## Final Technical Review – Revision 3

This section documents all **6 final technical corrections** and **5 locked business decisions** incorporated into Revision 3 prior to database migration approval.

### 1. Menu Default Validation (`MenuCycleItem` + Publication Gate & Deferred Trigger)
- **Original issue:** Partial unique index `MenuCycleItem_one_default_per_slot_key` (`WHERE "isDefault" = true`) guarantees **at most 1** default meal per `(menuCycleDayId, mealSlot)` (`<= 1`), leaving a gap where a published 30-day cycle could still miss a required slot (`0` defaults) or have fewer than 30 days.
- **Corrected design:**
  - Add `enum MenuCycleStatus { DRAFT PUBLISHED ARCHIVED }`, `status MenuCycleStatus @default(DRAFT)`, `publishedAt DateTime?`, `publishedById String?`, and change `isActive` default to `false` on `MenuCycle`.
  - Add PostgreSQL `CHECK` constraint `MenuCycle_active_must_be_published`:
    ```sql
    ALTER TABLE "MenuCycle"
      ADD CONSTRAINT "MenuCycle_active_must_be_published"
      CHECK ("isActive" = false OR "status" = 'PUBLISHED');
    ```
  - **Publication-Time Transactional Validation (`publishMenuCycle`):** Before updating `status` from `DRAFT` to `PUBLISHED` (and setting `publishedAt = NOW()`, `publishedById = adminUserId`), a single transaction verifies:
    ```sql
    WITH required_slots AS (
      SELECT d."id" AS "menuCycleDayId", gs."dayNumber", s."mealSlot"::"MealSlot"
      FROM generate_series(1, $cycleLengthDays) AS gs("dayNumber")
      LEFT JOIN "MenuCycleDay" d
        ON d."menuCycleId" = $cycleId AND d."dayNumber" = gs."dayNumber"
      CROSS JOIN (VALUES ('BREAKFAST'), ('LUNCH'), ('SNACK'), ('DINNER')) AS s("mealSlot")
    ),
    slot_defaults AS (
      SELECT r."dayNumber", r."mealSlot", r."menuCycleDayId",
             COUNT(mci."id") FILTER (WHERE mci."isDefault" = true) AS default_count
      FROM required_slots r
      LEFT JOIN "MenuCycleItem" mci
        ON mci."menuCycleDayId" = r."menuCycleDayId" AND mci."mealSlot" = r."mealSlot"
      GROUP BY r."dayNumber", r."mealSlot", r."menuCycleDayId"
    )
    SELECT "dayNumber", "mealSlot"
    FROM slot_defaults
    WHERE "menuCycleDayId" IS NULL OR default_count <> 1;
    ```
    If any row is returned, the transaction rolls back immediately with `INCOMPLETE_MENU_CYCLE`.
  - **PostgreSQL `DEFERRABLE INITIALLY DEFERRED` Constraint Trigger (`trg_menu_cycle_published_defaults`):** Attached to `MenuCycle`, `MenuCycleDay`, and `MenuCycleItem` (`AFTER INSERT OR UPDATE OR DELETE ... DEFERRABLE INITIALLY DEFERRED`), ensuring that at `COMMIT` time **no `PUBLISHED` `MenuCycle`** can ever lack any day (`1..cycleLengthDays`) or have `default_count <> 1` for any slot—blocking both incomplete publications and accidental deletion/unsetting of a published slot's sole default while allowing atomic swap-default updates in one transaction.
- **Reason for correction:** A partial unique index enforces uniqueness (`<= 1`) but cannot enforce completeness (`= 1`); separating mutable `DRAFT` editing from a database-enforced `PUBLISHED` gate prevents customers or daily order generators from seeing empty meal slots.
- **Database impact:** Enum `MenuCycleStatus`, columns `status`/`publishedAt`/`publishedById` on `MenuCycle`, `CHECK` `MenuCycle_active_must_be_published`, and deferred constraint trigger `trg_menu_cycle_published_defaults`.
- **Migration affected:** Migration #8 (`20261128_wave_b2_menu_recipes_nutrition_allergens`).
- **Validation test:** Attempt to set `isActive = true` while `status = 'DRAFT'` → rejected (`SQLSTATE 23514`); attempt to publish a `MenuCycle` missing Day 12 `SNACK` default → rejected (`SQLSTATE P0001` / `INCOMPLETE_MENU_CYCLE`); publish full 30-day × 4-slot cycle (`120` defaults) → succeeds; attempt to unset `isDefault = false` on a `PUBLISHED` slot without setting a replacement default in the same transaction → rejected at `COMMIT`; swap default inside 1 transaction → succeeds.

### 2. Inventory Usage Uniqueness (`ProductionIngredientUsage.inventoryBatchId` Required)
- **Original issue:** `ProductionIngredientUsage.inventoryBatchId` was planned as nullable (`String?`), alongside `@@unique([productionTaskId, ingredientId, inventoryBatchId])`. Because PostgreSQL treats `NULL <> NULL` in standard unique constraints, two rows with `inventoryBatchId = NULL` for the same `(productionTaskId, ingredientId)` would bypass uniqueness completely.
- **Corrected design:**
  - Change `ProductionIngredientUsage.inventoryBatchId` to **required (`String`, PostgreSQL `NOT NULL`)** with relation `inventoryBatch InventoryBatch @relation(fields: [inventoryBatchId], references: [id], onDelete: Restrict)`.
  - Upgrade `ProductionIngredientUsage.quantity` and `expectedQuantity` to `Decimal @db.Decimal(12, 3)` (matching `InventoryBatch.quantity` / `remainingQuantity` precision), add `CHECK ("quantity" > 0)` (`ProductionIngredientUsage_qty_positive`), and keep `@@unique([productionTaskId, ingredientId, inventoryBatchId])`.
  - Keep `ProductionTask.deductionStatus InventoryDeductionStatus @default(PENDING)` (`PENDING`, `DEDUCTED`, `REVERSED`) and `InventoryMovement.idempotencyKey @unique`.
  - Every FEFO deduction step creates a `ProductionIngredientUsage` row **only** against an explicitly locked `AVAILABLE` `InventoryBatch` row (`FOR UPDATE`).
- **Reason for correction:** Eliminates PostgreSQL's `NULL` uniqueness loophole, guarantees every actual kitchen consumption row traces directly to a physical stock batch (mandatory for FEFO/COGS/recall compliance), and prevents retries from creating duplicate unbatched usage records.
- **Database impact:** Non-null `ProductionIngredientUsage.inventoryBatchId` (`NOT NULL`), `ON DELETE RESTRICT` FK to `InventoryBatch`, `Decimal(12,3)` quantity precision, `CHECK ("quantity" > 0)`, and composite unique index `"ProductionIngredientUsage_productionTaskId_ingredientId_inventoryBatchId_key"`.
- **Migration affected:** Migration #11 (`20261128_wave_b4_kitchen_inventory_wastage`).
- **Validation test:** Attempt to insert `ProductionIngredientUsage` with `inventoryBatchId = NULL` → rejected (`SQLSTATE 23502`); attempt `quantity <= 0` → rejected (`SQLSTATE 23514`); replay concurrent/retry deduction for same `(productionTaskId, ingredientId, inventoryBatchId)` → short-circuits cleanly on `ProductionTask.deductionStatus = 'DEDUCTED'`, and direct duplicate SQL insert → rejected (`SQLSTATE 23505`).

### 3. Nutrition Yield Accuracy (`IngredientYieldFactor` State Transition Table)
- **Original issue:** A single scalar `Ingredient.cookedYieldFactor` cannot accurately represent multiple preparation methods (`RAW`, `DRY`, `SOAKED`, `BOILED`, `COOKED`, `ROASTED`, `SAUTEED`, `PREPARED`), because soaking/boiling increases mass (water absorption) while roasting/sautéing reduces mass (moisture loss).
- **Corrected design:**
  - Expand `enum IngredientState` to include `SOAKED`: `RAW`, `DRY`, `SOAKED`, `BOILED`, `COOKED`, `ROASTED`, `SAUTEED`, `PREPARED`.
  - Remove scalar `Ingredient.cookedYieldFactor` and create model **`IngredientYieldFactor`**:
    - `ingredientId String`, `fromState IngredientState`, `toState IngredientState`, `yieldFactor Decimal @db.Decimal(6, 3)`, `source String?`, `status NutritionVerificationStatus @default(UNVERIFIED)`, `notes String?`
    - `@@unique([ingredientId, fromState, toState])`
    - `CHECK ("yieldFactor" > 0)` (`IngredientYieldFactor_positive`) and `CHECK ("fromState" <> "toState")` (`IngredientYieldFactor_distinct_states`)
  - **State-Specific Conversion Algorithm:** When calculating nutrition or stock requirements for a `MealIngredient`:
    1. Convert `MealIngredient.quantity` (`MealIngredient.unit`) to grams using exact Mass units or `Ingredient.densityGramsPerMl` / `gramsPerPiece` (never assuming `1g = 1mL`).
    2. If `MealIngredient.measurementState == Ingredient.nutritionBasisState`, `equivalentBasisGrams = recipeGrams` (ratio `1.0` for identical physical state).
    3. Otherwise, look up `IngredientYieldFactor` by exact key `(ingredientId, fromState = Ingredient.nutritionBasisState, toState = MealIngredient.measurementState)` and compute:
       $$\text{equivalentBasisGrams} = \frac{\text{recipeGrams}}{\text{yieldFactor}}$$
    4. **No silent fallback:** Never substitute another method's yield factor or assume `1.0`. Under **Locked Business Decision #5**, if a required `(fromState, toState)` `IngredientYieldFactor` is missing or its `status = 'UNVERIFIED'`, or any significant (`isToTaste = false`) ingredient has `nutritionStatus = 'UNVERIFIED'`, `Meal.nutritionStatus` **must be marked `UNVERIFIED`** (and never auto-`VERIFIED`). Any edit to `MealIngredient`, `Ingredient`, or `IngredientYieldFactor` resets linked `Meal.nutritionStatus` to `NEEDS_RECALCULATION`.
- **Reason for correction:** Accurately models hydration vs dehydration yield differences across legumes (`DRY → SOAKED → BOILED`), grains, paneer, and vegetables without corrupting calorie/protein estimates.
- **Database impact:** New table `IngredientYieldFactor`, enum value `IngredientState.SOAKED`, removal of `Ingredient.cookedYieldFactor`, two `CHECK` constraints (`yieldFactor > 0`, `fromState <> toState`).
- **Migration affected:** Migration #8 (`20261128_wave_b2_menu_recipes_nutrition_allergens`).
- **Validation test:** Insert `(chickpeas, DRY, SOAKED, 2.200)` and `(chickpeas, DRY, BOILED, 2.600)` and `(onion, RAW, SAUTEED, 0.700)` → succeeds; insert `(chickpeas, DRY, DRY, 1.000)` or `yieldFactor = 0` → rejected (`SQLSTATE 23514`); compute nutrition for a meal missing `(lentil, DRY, BOILED)` factor or containing an `UNVERIFIED` ingredient → `Meal.nutritionStatus` stays `UNVERIFIED`.

### 4. Delivery Slot Foreign-Key Conflict (`ON DELETE RESTRICT` + Soft Deactivation)
- **Original issue:** `Order.deliverySlotId` was planned with `ON DELETE SET NULL`, while `CHECK` constraint `Order_daily_fulfillment_required_fields` forbids `deliverySlotId IS NULL` when `orderType = 'DAILY_FULFILLMENT'`. Deleting a referenced `DeliverySlot` would either fail mysteriously inside `SET NULL` or violate history/consistency across `Subscription`, `Order`, `Delivery`, and `DeliveryBatch`.
- **Corrected design:**
  - Change FK referential action from `SET NULL` to **`ON DELETE RESTRICT`** on all operational delivery-slot and default links:
    - `Order.deliverySlotId → DeliverySlot.id (onDelete: Restrict)`
    - `Delivery.deliverySlotId → DeliverySlot.id (onDelete: Restrict)`
    - `DeliveryBatch.deliverySlotId → DeliverySlot.id (onDelete: Restrict)`
    - `Subscription.defaultDeliverySlotId → DeliverySlot.id (onDelete: Restrict)`
    - `Subscription.defaultAddressId → Address.id (onDelete: Restrict)`
  - Also standardize inventory batch traceability FKs (`ProductionIngredientUsage.inventoryBatchId`, `InventoryMovement.batchId`, `Wastage.inventoryBatchId`, `StockTakeItem.inventoryBatchId`) to **`ON DELETE RESTRICT`** so batch history can never be orphaned.
  - **Retirement Policy:** Disused delivery time windows are retired exclusively via **`DeliverySlot.isActive = false`** (soft deactivation), preserving referential integrity across all past and active orders, batches, and subscriptions.
- **Reason for correction:** Resolves the contradiction between `ON DELETE SET NULL` and `Order_daily_fulfillment_required_fields`, and preserves auditability for historical deliveries, batches, and inventory consumption.
- **Database impact:** Foreign keys on `Order`, `Delivery`, `DeliveryBatch`, `Subscription`, and inventory-batch child tables use `ON DELETE RESTRICT` in Migration SQL.
- **Migration affected:** Migrations #9 (`Order`, `Subscription`), #10 (`Delivery`, `DeliveryBatch`), and #11 (`ProductionIngredientUsage`, `InventoryMovement`, `Wastage`, `StockTakeItem`).
- **Validation test:** Create `DeliverySlot`, attach to a `DAILY_FULFILLMENT` `Order`, `Delivery`, and `DeliveryBatch`, then attempt `DELETE FROM "DeliverySlot"` → rejected with `SQLSTATE 23503`; execute `UPDATE "DeliverySlot" SET "isActive" = false` → succeeds while all historical links remain intact.

### 5. Historical Costing Formula (`ProductionIngredientUsage.quantity` & `MealCosting.cost`)
- **Original issue:** Revision 2 Item 8 referenced placeholder `actualQuantity_or_quantity` and nonexistent `MealCosting.ingredientCost`, without specifying unit alignment between `InventoryBatch`, `ProductionIngredientUsage`, `IngredientPriceHistory`, and `MealCosting.cost`.
- **Corrected design:**
  - Use the exact Prisma field names verified against `prisma/schema.prisma`:
    - **Quantity unit & normalization:** `InventoryBatch.unit` and `ProductionIngredientUsage.unit` store the ingredient's canonical **`Ingredient.baseUnit`** (`MeasurementUnit`, e.g., `GRAM`, `ML`, `PIECE`). Any non-base receipt or recipe unit is converted once at ingress/deduction (using `Ingredient.densityGramsPerMl` / `gramsPerPiece`, failing on missing conversion factor).
    - **Batch unit cost:** `InventoryBatch.unitCost` (`Decimal(12, 4)`) and snapshot `ProductionIngredientUsage.unitCost` (`Decimal(12, 4)`) represent **INR per 1 `Ingredient.baseUnit`** (high 4-decimal precision avoids rounding drift on per-gram spices/oils such as `₹0.4500/g`).
    - **Actual line quantity:** Exact field name **`ProductionIngredientUsage.quantity`** (`Decimal(12, 3)`, matching `Ingredient.baseUnit`).
    - **Standard recipe cost per serving:** Existing **`MealCosting.cost`** (`Decimal(12, 2)`, INR per 1 meal serving), computed from `IngredientPriceHistory` (explicitly carrying `unit MeasurementUnit` aligned to `Ingredient.baseUnit`) with `costBreakdownJson` and `calculatedById`.
  - **Exact Formulas:**
    - **Line actual ingredient cost:**
      $$\text{lineActualCost} = \text{ProductionIngredientUsage.quantity} \times \text{ProductionIngredientUsage.unitCost}$$
    - **Total actual ingredient cost (for a `ProductionTask`):**
      $$\text{totalActualIngredientCost} = \sum_{u \in \text{task.ingredientUsages}} \left( u.\text{quantity} \times u.\text{unitCost} \right)$$
    - **Actual food cost per produced meal serving** (when `ProductionTask.actualQuantity > 0`):
      $$\text{actualCostPerMeal} = \text{ROUND}\left(\frac{\text{totalActualIngredientCost}}{\text{ProductionTask.actualQuantity}},\; 2\right)$$
    - **Standard vs actual variance per serving** (both strictly in **INR per 1 meal serving**):
      $$\text{variancePerMeal} = \text{actualCostPerMeal} - \text{activeMealCosting.cost}$$
- **Reason for correction:** Eliminates placeholder ambiguity, ensures `INR / baseUnit * baseUnit` dimensional consistency, and prevents penny rounding errors on low-cost-per-gram ingredients.
- **Database impact:** `Decimal(12,3)` quantity + `Decimal(12,4)` `unitCost` on `InventoryBatch` and `ProductionIngredientUsage`; `IngredientPriceHistory.unit`; preserved `MealCosting.cost Decimal(12,2)` with `costBreakdownJson` and `calculatedById`; `CHECK ("quantity" > 0)` and `CHECK ("unitCost" >= 0)`.
- **Migration affected:** Migrations #11 (`ProductionIngredientUsage`, `InventoryBatch`) and #12 (`MealCosting`, `IngredientPriceHistory`).
- **Validation test:** Consume `1000.000 GRAM` from Batch A (`unitCost = 0.2500 INR/g`) and `500.000 GRAM` from Batch B (`unitCost = 0.2800 INR/g`) for `ProductionTask.actualQuantity = 10` meals → assert `totalActualIngredientCost = 390.00 INR`, `actualCostPerMeal = 39.00 INR`, and exact unit-matched delta against `MealCosting.cost`.

### 6. Webhook Failure Handling (Rollback Isolation + Separate Ownership-Fenced `FAILED` Persistence)
- **Original issue:** Revision 2 Step 4 inside Webhook Flow combined commit of `PROCESSED` and catching errors to mark `FAILED` without explicitly stating that when `tx_process` rolls back, an in-transaction update to `PaymentWebhookEvent` rolls back too—requiring an independent post-rollback transaction.
- **Corrected design *(Unified in Revision 5 into the Separate Claim-and-Lease Model)*:**
  1. **Ingress (`tx_ingress`, committed immediately):** Verify signature → `INSERT INTO "PaymentWebhookEvent" (...) ON CONFLICT ("provider", "providerEventId") DO NOTHING` (`RECEIVED`, `retryCount = 0`, `claimVersion = 0`).
  2. **Claim (`tx_claim`, committed separately):** Worker claims 1 event (`FOR UPDATE SKIP LOCKED`), commits `status = 'PROCESSING'`, `claimedBy`, `leaseExpiresAt`, `claimVersion = claimVersion + 1`, with no `Payment` writes.
  3. **Processing (`tx_process`, atomic Payment/Refund/Event commit):** Verifies `status = 'PROCESSING' AND "claimedBy" = $workerId AND "claimVersion" = $expectedClaimVersion AND "leaseExpiresAt" > NOW()`, acquires `pg_advisory_xact_lock`, locks `Payment` `FOR UPDATE`, mutates `Payment`/`Refund`/`Order`, and commits `PaymentWebhookEvent.status = 'PROCESSED'` (or `'IGNORED'`) atomically.
  4. **Post-Rollback Failure Persistence (`tx_fail`, separate DB transaction):** If `tx_process` fails, **`tx_process` rolls back 100%** (so zero partial `Payment`/`Refund`/`Order` mutations occur while the committed `PROCESSING` claim row remains untouched by the rollback). In the outer `catch` block *after* rollback completes, a separate short `tx_fail` updates the row **only if the worker still owns `(claimedBy, claimVersion)`**, transitioning `PROCESSING → FAILED`, incrementing `retryCount`, scheduling `nextRetryAt`, and clearing claim fields:
     ```sql
     UPDATE "PaymentWebhookEvent"
     SET "status" = 'FAILED',
         "processingError" = LEFT($errorMsg, 2000),
         "retryCount" = "retryCount" + 1,
         "nextRetryAt" = CASE WHEN "retryCount" + 1 >= "maxAttempts" THEN NULL ELSE $backoffTs END,
         "claimedBy" = NULL,
         "leaseExpiresAt" = NULL,
         "updatedAt" = NOW()
     WHERE id = $eventId
       AND "status" = 'PROCESSING'
       AND "claimedBy" = $workerId
       AND "claimVersion" = $expectedClaimVersion;
     ```
  - **Why Retries & Stale Workers Cannot Double-Process:** Only `tx_process` can transition `Payment` AND commit `PaymentWebhookEvent.status = 'PROCESSED'` together, and `(claimedBy, claimVersion)` fencing prevents a stale worker whose lease expired from marking `FAILED` or `PROCESSED` over a newer worker's claim. *(See `Final Technical Review – Revision 5`, `Final Technical Review – Revision 6`, and `Final Technical Review – Revision 7` for complete SQL, transition table, and Scenarios `W1`–`W10`.)*
- **Reason for correction:** Prevents loss of error diagnostics on transaction rollback, allows safe post-crash lease reclamation, and prevents stale workers from overwriting newer claims.
- **Database impact:** Add `retryCount`, `maxAttempts`, `claimVersion`, `nextRetryAt`, `lastAttemptAt`, `claimedBy`, `leaseExpiresAt` to `PaymentWebhookEvent` alongside `WebhookEventStatus`, `processingError`, `updatedAt`, `@@unique([provider, providerEventId])`, and recovery indexes.
- **Migration affected:** Migration #12 (`20261128_wave_b5_finance_payments_costing`).
- **Validation test:** Covered cleanly in Scenarios `W1`–`W10` (post-rollback `tx_fail` persistence, permanent vs retryable error gating, expired `PROCESSING` lease reclamation, active row lock blocking concurrent reclaim, stale `claimVersion` rejection, duplicate `200 OK` ACK, and end-to-end idempotent capture).

---

### Locked Business Decisions Summary (Revision 3)

| # | Business Decision | Locked Choice | Plan Section Coverage |
|---|---|---|---|
| **1** | **Menu Structure** | **Option B:** One `isDefault = true` meal + optional swap alternatives (`isDefault = false`) per `(menuCycleDayId, mealSlot)`, with publication-time exact-1-default validation (`MenuCycle_active_must_be_published` + `trg_menu_cycle_published_defaults`). | Sections 1, 4.1(C), 5.1, 7.2, 8, Rev 3 #1 |
| **2** | **Daily Order Generation** | **One `DAILY_FULFILLMENT` order per delivery window** (`MORNING_BATCH`, `EVENING_BATCH`, etc.) keyed by `(subscriptionId, serviceDate, deliverySlotId)` (`Order_daily_fulfillment_required_fields` + `Order_daily_sub_slot_idempotency_key`). | Sections 4.1(B), 6.1, 7.2, 8 |
| **3** | **Wave C Timing** | **Defer Migration #14** until after core database migrations (**#8–#13**) and MVP API implementation are complete. | Sections 1, 8, 11, 12 |
| **4** | **Inventory Shortage** | **Strictly block** `ProductionTask` FEFO deduction (rollback with `INSUFFICIENT_INVENTORY_STOCK`) until sufficient `AVAILABLE` `InventoryBatch` stock is recorded via receipt or `StockTake`. | Sections 4.1(F), 7.2, 8, Rev 3 #2 |
| **5** | **Nutrition Governance** | Set `Meal.nutritionStatus = UNVERIFIED` whenever **any** significant (`isToTaste = false`) ingredient or required state-specific `IngredientYieldFactor` is missing or `UNVERIFIED` (never auto-`VERIFIED`). | Sections 1, 4.1(D), 5.1, 6.2, Rev 3 #3 |

---

## Final Technical Review – Revision 4

This final pre-implementation revision incorporates the **two final technical corrections** required before execution approval:
1. **Menu Publication Concurrency Protection** (parent-row `SELECT ... FOR UPDATE` locking, multi-table trigger cycle resolution, and published-menu edit policy).
2. **Payment Webhook Recovery Worker** (`FOR UPDATE SKIP LOCKED` recovery polling, bounded backoff retries, abandoned `PROCESSING` lease/rollback handling, and distinction from provider redelivery).

---

### 1. Menu Publication Concurrency Protection

#### Why Partial Unique Index + Deferred Trigger Alone Are Insufficient
- `MenuCycleItem_one_default_per_slot_key` (`WHERE "isDefault" = true`) only enforces `<= 1` default per `(menuCycleDayId, mealSlot)` and has no visibility into other slots or cycle publication state.
- A deferred PostgreSQL constraint trigger running under default `READ COMMITTED` isolation without a shared parent lock sees committed data **as of each statement / commit boundary**, exposing a classic write-skew race: Admin A publishes a cycle (`status = 'PUBLISHED'`) in Tx A using a stale snapshot while Admin B concurrently deletes or unsets a default `MenuCycleItem` in Tx B against `DRAFT`. Serializing every publication AND every child mutation on the **parent `MenuCycle` row (`SELECT ... FOR UPDATE`)** guarantees strict sequential ordering across transactions.

#### Explicit Parent-Row Locking Strategy (`SELECT ... FOR UPDATE`)
Every operation that creates, edits, reparents, deletes, unpublishes, activates, or publishes a menu cycle or its children executes inside **one PostgreSQL database transaction** following a deterministic lock order (`MenuCycle` `ORDER BY id ASC FOR UPDATE` **before** child table reads/writes):

1. **Before Publishing (`publishMenuCycle`):**
   - Lock the parent `MenuCycle` row first:
     ```sql
     SELECT id, status, "cycleLengthDays", "isActive"
     FROM "MenuCycle"
     WHERE id = $cycleId
     FOR UPDATE;
     ```
   - Assert `status = 'DRAFT'` (reject if already `ARCHIVED` or `PUBLISHED` unless idempotent check applies).
   - Inside that **same transaction**, execute the exact-1-default completeness query across `generate_series(1, "cycleLengthDays") × ('BREAKFAST', 'LUNCH', 'SNACK', 'DINNER')` (rolling back with `INCOMPLETE_MENU_CYCLE` if any day/slot is missing or has `default_count <> 1`).
   - Update `MenuCycle` (`status = 'PUBLISHED'`, `"publishedAt" = NOW()`, `"publishedById" = $adminId`), then commit (verified additionally at commit by `trg_menu_cycle_published_defaults`).

2. **Before Any Modification of `MenuCycleDay` or `MenuCycleItem` (Insert / Update / Delete / Reparent):**
   - Resolve the parent `MenuCycle` ID(s) (`$cycleIds` — if reparenting a `MenuCycleItem` to another `MenuCycleDay` or moving a `MenuCycleDay` across cycles, deduplicate `[sourceCycleId, targetCycleId]` and sort ascending!).
   - Lock the parent `MenuCycle` row(s) **first** in deterministic ascending ID order to eliminate deadlocks:
     ```sql
     SELECT id, status, "cycleLengthDays", "isActive"
     FROM "MenuCycle"
     WHERE id = ANY($sortedUniqueCycleIds::text[])
     ORDER BY id ASC
     FOR UPDATE;
     ```
   - Enforce **Published Menu Policy** (see below): reject any mutation if any locked parent `MenuCycle.status <> 'DRAFT'`.
   - Perform the `MenuCycleDay` / `MenuCycleItem` mutation within that **same transaction**.

3. **Inside the Deferred Constraint Trigger (`trg_menu_cycle_published_defaults`):**
   Even if a SQL session bypasses the service layer, `trg_menu_cycle_published_defaults` (`AFTER INSERT OR UPDATE OR DELETE ... DEFERRABLE INITIALLY DEFERRED`) independently locks and re-validates affected cycles at `COMMIT`:
   - **How Affected `MenuCycle` ID(s) Are Identified Across All Trigger Operations:**
     - **On `MenuCycle` (`INSERT` / `UPDATE`):** `affected_cycles := ARRAY[NEW.id]`. (Skipped for `DELETE` because child days/items cascade-delete with the cycle.)
     - **On `MenuCycleDay` (`INSERT` / `UPDATE` / `DELETE`):**
       - `INSERT` → `{ NEW."menuCycleId" }`
       - `DELETE` → `{ OLD."menuCycleId" }`
       - `UPDATE` (covers moving a day between cycles) → deduplicated non-null `{ OLD."menuCycleId", NEW."menuCycleId" }`.
     - **On `MenuCycleItem` (`INSERT` / `UPDATE` / `DELETE`):**
       - Collect non-null `day_ids` from `{ OLD."menuCycleDayId", NEW."menuCycleDayId" }` and look up their `menuCycleId`(s) in `"MenuCycleDay"` (`SELECT DISTINCT "menuCycleId" FROM "MenuCycleDay" WHERE id = ANY($dayIds)`).
       - *Note on `ON DELETE CASCADE` of a `MenuCycleDay`:* If an entire `MenuCycleDay` is deleted in the same transaction, `MenuCycleDay` no longer exists when `MenuCycleItem`'s `AFTER DELETE` row fires, **and `MenuCycleDay`'s own `AFTER DELETE` trigger firing captures `OLD."menuCycleId"` cleanly**, guaranteeing validation still runs for that parent `MenuCycle`!
   - **Trigger Locking & Validation Step:**
     ```sql
     -- Lock all resolved parent MenuCycle rows in deterministic order before checking
     FOR rec IN
       SELECT id, status, "cycleLengthDays"
       FROM "MenuCycle"
       WHERE id = ANY(v_affected_cycle_ids)
       ORDER BY id ASC
       FOR UPDATE
     LOOP
       IF rec.status = 'PUBLISHED' THEN
         -- Perform completeness check: every dayNumber 1..rec."cycleLengthDays" x 4 MealSlots
         -- must have COUNT(*) FILTER (WHERE "isDefault" = true) = 1, else RAISE EXCEPTION 'INCOMPLETE_PUBLISHED_MENU_CYCLE'.
       END IF;
     END LOOP;
     ```

#### Published Menu Editing Policy (Zero Unsafe Direct Edits)
Direct in-place edits (`INSERT` / `UPDATE` / `DELETE`) of `MenuCycleDay` or `MenuCycleItem` on a **`PUBLISHED`** `MenuCycle` are **strictly prohibited**:
- **Primary Workflow — Versioned Clone-to-Draft (Required for `isActive = true` Published Menus):**
  1. Admin clones the `PUBLISHED` cycle (and its 30 `MenuCycleDay` + `MenuCycleItem` rows) into a new `MenuCycle` with `status = 'DRAFT'`, `isActive = false`.
  2. Admin edits days/items/defaults freely inside `DRAFT`.
  3. Admin calls `publishMenuCycle(newCycleId)` (locks `newCycleId FOR UPDATE`, validates all `120` defaults, transitions `DRAFT → PUBLISHED`).
  4. Admin calls `activateMenuCycle(newCycleId)`: locks both current active cycle and `newCycleId` in `ORDER BY id ASC FOR UPDATE`, demotes old cycle (`isActive = false`, `status = 'ARCHIVED'`), and activates `newCycleId` (`isActive = true`, guarded by `MenuCycle_active_must_be_published`), guaranteeing zero live customer interruption or incomplete slots at any instant.
- **Secondary Workflow — Controlled Unpublish → Edit → Republish (Inactive Cycles Only):**
  1. Only permitted when `MenuCycle.isActive = false` (locked via `SELECT ... FOR UPDATE`).
  2. Unpublish transitions `PUBLISHED → DRAFT` (`isActive` remains `false`).
  3. Admin modifies days/items under `DRAFT` parent-row lock.
  4. Re-publication runs `publishMenuCycle` (`FOR UPDATE` + exact-1-default check across all `1..cycleLengthDays × 4` slots).

#### Menu Concurrency Validation Scenarios (Two Simultaneous Transactions)
1. **Scenario M1 — Simultaneous Publish (`Tx A`) vs Default Deletion (`Tx B`) When `Tx A` Acquires `FOR UPDATE` First:**
   - **Setup:** Complete 30-day `MenuCycle` in `status = 'DRAFT'`.
   - **Execution:** `Tx A` calls `publishMenuCycle` → acquires `SELECT ... FROM "MenuCycle" FOR UPDATE`. Simultaneously, `Tx B` attempts to delete Day 15 `LUNCH` default `MenuCycleItem` → blocks on `MenuCycle` row lock.
   - **Result:** `Tx A` validates all 120 slots, sets `status = 'PUBLISHED'`, commits. `Tx B` resumes, reads committed `status = 'PUBLISHED'`, and is **rejected immediately** by the published-menu policy (and by `trg_menu_cycle_published_defaults` if issued via raw SQL). Published cycle remains intact with all 120 defaults.
2. **Scenario M2 — Simultaneous Default Deletion (`Tx B`) vs Publish (`Tx A`) When `Tx B` Acquires `FOR UPDATE` First:**
   - **Setup:** Complete 30-day `MenuCycle` in `status = 'DRAFT'`.
   - **Execution:** `Tx B` locks `MenuCycle FOR UPDATE`, deletes Day 15 `LUNCH` default (leaving 119 defaults), commits. Simultaneously, `Tx A` (`publishMenuCycle`) blocks waiting for `MenuCycle FOR UPDATE`.
   - **Result:** Once `Tx B` commits, `Tx A` acquires the row lock, runs the completeness check on the **freshly committed state**, detects `dayNumber = 15, mealSlot = 'LUNCH', default_count = 0`, and **aborts publication** with `INCOMPLETE_MENU_CYCLE`. `MenuCycle.status` remains `'DRAFT'`.
3. **Scenario M3 — Simultaneous Cross-Day / Cross-Cycle `MenuCycleItem` Reparenting vs Publish (`Tx A` & `Tx B`):**
   - **Execution:** `Tx A` publishes Cycle C1 while `Tx B` moves a default `MenuCycleItem` from Day 10 of Cycle C1 to Day 5 of Cycle C2 (or attempts cross-cycle move after C1 is published).
   - **Result:** Because both transactions sort and lock `{C1, C2}` via `ORDER BY id ASC FOR UPDATE`, zero deadlocks occur; after commit, `trg_menu_cycle_published_defaults` validates **both** `OLD."menuCycleDayId"`'s cycle (`C1`) and `NEW."menuCycleDayId"`'s cycle (`C2`), rolling back any commit that leaves either published cycle missing a default.

---

### 2. Payment Webhook Recovery Worker *(Consolidated & Unified in Revision 5)*
Revision 4 introduced the background recovery worker, bounded attempts (`maxAttempts`, `nextRetryAt`), and `FOR UPDATE SKIP LOCKED` polling alongside initial uncommitted-vs-lease processing options. To eliminate any contradiction regarding `PROCESSING` commit timing and transaction boundaries, **Revision 5 standardizes exclusively on the single Separate Claim-and-Lease Model with `claimVersion` Fencing** specified in full directly below. *(Revision 4 Section 1 — Menu Publication Concurrency Protection — remains unchanged and active.)*

---

## Final Technical Review – Revision 5

Revision 5 resolves the remaining processing-model inconsistency in Revision 4 by adopting **one unified Separate Claim-and-Lease Processing Model with `claimVersion` Fencing** for `PaymentWebhookEvent` (covering both live webhook dispatch and background recovery workers). **There is no uncommitted-`PROCESSING` dual mode.**

---

### 1. Selected Processing Model: Separate Claim-and-Lease with `claimVersion` Fencing

#### Schema Support on `PaymentWebhookEvent` (Migration #12)
In addition to `@@unique([provider, providerEventId])`, `status WebhookEventStatus @default(RECEIVED)`, `paymentId?`, `refundId?`, `processingError?`, `processedAt?`, `receivedAt`, and `updatedAt`, `PaymentWebhookEvent` stores:
- `retryCount Int @default(0)` — number of unsuccessful or abandoned processing attempts (`0..5`, initially `0` at ingress)
- `maxAttempts Int @default(5)` — strict upper bound on **total processing attempts** (`5` total attempts = `1` initial attempt + up to `4` scheduled retries)
- `claimVersion Int @default(0)` — monotonic fencing token incremented every time a worker claims or reclaims the event (`0` at ingress, `1` on first claim, `2` on first lease reclamation, etc.)
- `claimedBy String?` — owning worker identity (`"<service>:<host>:<pid>:<uuid>"`)
- `lastAttemptAt DateTime?` — timestamp when current or last claim/processing attempt occurred
- `leaseExpiresAt DateTime?` — lease deadline (`NOW() + INTERVAL '5 minutes'`) while `status = 'PROCESSING'`
- `nextRetryAt DateTime?` — earliest timestamp when a retryable `FAILED` event is eligible for pickup
- **Constraints & Indexes:** `PaymentWebhookEvent_counters_valid` (`CHECK ("retryCount" >= 0 AND "maxAttempts" >= 1 AND "claimVersion" >= 0)`), `@@index([status, nextRetryAt, receivedAt])`, and `@@index([status, leaseExpiresAt])`.

#### Complete Transaction Boundaries (`tx_ingress` + Transaction A `tx_claim` + Transaction B `tx_process` + Transaction C `tx_fail`)

0. **Ingress (`tx_ingress` — HTTP Webhook Endpoint Only):**
   - Verify gateway HMAC signature (return HTTP `401`/`400` immediately before touching DB if invalid).
   - Insert idempotently in its own committed transaction without touching `Payment`/`Refund` (return HTTP `503`/`500` if `tx_ingress` DB persistence itself fails so the gateway retries):
     ```sql
     INSERT INTO "PaymentWebhookEvent" (
       id, provider, "providerEventId", "eventType", status, "retryCount", "maxAttempts", "claimVersion", payload, "receivedAt", "updatedAt"
     ) VALUES (
       $uuid, $provider, $providerEventId, $eventType, 'RECEIVED', 0, 5, 0, $payload::jsonb, NOW(), NOW()
     )
     ON CONFLICT ("provider", "providerEventId") DO NOTHING
     RETURNING id;
     ```
   - **Duplicate Webhook HTTP Acknowledgement Contract:**
     - If a new row was inserted (`RECEIVED`), commit and return HTTP **`200 OK`** (and optionally enqueue fast-path `claimAndProcessEvent(id)`).
     - If a conflict occurred (`0` rows returned — duplicate `(provider, providerEventId)`, **no duplicate row inserted**), inspect existing `status`:
       - Existing **`PROCESSED`** or **`IGNORED`**: return HTTP **`200 OK`** without processing again.
       - Existing **`RECEIVED`**, **`PROCESSING`**, or **retryable `FAILED`**: return HTTP **`200 OK`** acknowledging durable receipt; the internal recovery worker (or active lease holder) handles processing/retries cleanly.
       - Existing **terminal `FAILED`** (`nextRetryAt IS NULL`): return HTTP **`200 OK`** (event is durably stored and alerted to Admin/Finance; gateway retries cannot resolve exhausted/permanent validation failures).

1. **Transaction A — Event Claim (`tx_claim` — Separate Committed Transaction):**
   - **Rule:** Never updates `Payment`, `Refund`, or `Order`, and never holds database locks after committing. Initial claims (`RECEIVED`) and retry claims (`FAILED`) do **not** increment `retryCount` (only `claimVersion` increments); only expired `PROCESSING` lease reclamations increment `retryCount`.
   - Inside a short transaction (`BEGIN` ... `COMMIT`), discover 1 eligible event via **`SELECT ... FOR UPDATE SKIP LOCKED`**:
     ```sql
     SELECT id, status, "retryCount", "maxAttempts", "claimVersion"
     FROM "PaymentWebhookEvent"
     WHERE (
         -- 1. Stranded newly received events (after 15s grace window; immediate fast-path matches by id)
         (status = 'RECEIVED' AND "receivedAt" <= NOW() - INTERVAL '15 seconds')
         OR
         -- 2. Retryable FAILED events ONLY (non-retryable / exhausted FAILED rows have nextRetryAt = NULL!)
         (status = 'FAILED' AND "retryCount" < "maxAttempts" AND "nextRetryAt" IS NOT NULL AND "nextRetryAt" <= NOW())
         OR
         -- 3. Abandoned PROCESSING leases whose deadline has expired (skipped automatically if locked FOR UPDATE by active tx_process)
         (status = 'PROCESSING' AND "leaseExpiresAt" IS NOT NULL AND "leaseExpiresAt" < NOW())
     )
     ORDER BY COALESCE("nextRetryAt", "leaseExpiresAt", "receivedAt") ASC
     LIMIT 1
     FOR UPDATE SKIP LOCKED;
     ```
   - *(Note: When triggered immediately after `tx_ingress` for a single `$eventId`, the claim uses `WHERE id = $eventId AND status = 'RECEIVED' FOR UPDATE SKIP LOCKED` with the same fencing update.)*
   - **Handling Claim Transition Inside `tx_claim`:**
     - **Case 1 (`status IN ('RECEIVED', 'FAILED')`):** `retryCount < maxAttempts` is already satisfied. `retryCount` remains unchanged; only `claimVersion` increments:
       ```sql
       UPDATE "PaymentWebhookEvent"
       SET status = 'PROCESSING',
           "claimedBy" = $workerId,
           "leaseExpiresAt" = NOW() + INTERVAL '5 minutes',
           "lastAttemptAt" = NOW(),
           "claimVersion" = "claimVersion" + 1,
           "updatedAt" = NOW()
       WHERE id = $eventId
       RETURNING id, "claimVersion", "retryCount";
       ```
     - **Case 2 (Reclaiming Expired `PROCESSING` Lease):** The previous worker crashed or timed out past `leaseExpiresAt`, so its abandoned claim counts as 1 unsuccessful attempt (`newRetryCount = retryCount + 1`):
       - **If `retryCount + 1 >= maxAttempts`:** Exhaustion reached — **do not start `tx_process`**. Transition directly to terminal `FAILED`, increment `retryCount` and `claimVersion` (fencing out any lingering old worker), clear `claimedBy = NULL`, `leaseExpiresAt = NULL`, `nextRetryAt = NULL`, set `processingError = 'LEASE_EXPIRED_MAX_ATTEMPTS_EXCEEDED'`, commit, and emit Admin/Finance dead-letter alert.
       - **If `retryCount + 1 < maxAttempts`:** Reassign lease cleanly:
         ```sql
         UPDATE "PaymentWebhookEvent"
         SET status = 'PROCESSING',
             "retryCount" = "retryCount" + 1,
             "claimedBy" = $workerId,
             "leaseExpiresAt" = NOW() + INTERVAL '5 minutes',
             "lastAttemptAt" = NOW(),
             "claimVersion" = "claimVersion" + 1,
             "processingError" = 'RECLAIMED_AFTER_EXPIRED_LEASE',
             "updatedAt" = NOW()
         WHERE id = $eventId
         RETURNING id, "claimVersion", "retryCount";
         ```
   - **`COMMIT tx_claim`**. The worker now holds an exclusive fenced token `($workerId, $expectedClaimVersion)` with zero open database locks.

2. **Transaction B — Event Processing (`tx_process` — Atomic Payment / Refund / Event Commit):**
   - Executed immediately after `tx_claim` commits using the claimed `($eventId, $workerId, $expectedClaimVersion)`.
   - Inside one atomic PostgreSQL transaction (`BEGIN` ... `COMMIT`), follow the **strict lock acquisition order**:
     1. **Lock & Fence `PaymentWebhookEvent` Row First (`FOR UPDATE`):**
        ```sql
        SELECT id, provider, "providerEventId", "eventType", status, "claimedBy", "claimVersion", "leaseExpiresAt", payload
        FROM "PaymentWebhookEvent"
        WHERE id = $eventId
        FOR UPDATE;
        ```
        - **Active-Transaction Protection Across Lease Expiry:** Because Step 1 holds a row-level `FOR UPDATE` lock on `PaymentWebhookEvent` for the duration of `tx_process`, if Worker A's `tx_process` runs long past `leaseExpiresAt`, Worker B's `tx_claim` (`FOR UPDATE SKIP LOCKED`) **skips the locked row and cannot reclaim it while Worker A's transaction remains active**. Only if `tx_process` rolls back (e.g., Worker A crashes/disconnects) or if Worker A stalled *before* acquiring `tx_process` is the committed `PROCESSING` lease reclaimable after `leaseExpiresAt`.
        - Verify **ownership, fencing, and unexpired lease**:
        ```text
        MUST hold: status = 'PROCESSING'
               AND "claimedBy" = $workerId
               AND "claimVersion" = $expectedClaimVersion
               AND "leaseExpiresAt" > NOW()
        ```
        - If `status IN ('PROCESSED', 'IGNORED')` or `(claimedBy, claimVersion)` does not match or `leaseExpiresAt <= NOW()`: **this worker is stale** — roll back `tx_process` immediately without modifying `Payment` or `PaymentWebhookEvent` and exit cleanly (**never call `tx_fail`**!).
     2. **Acquire Payment-Order Advisory Lock:** Derive target `orderId` (via `Payment` lookup by `providerPaymentId`/`providerOrderId`/payload metadata) and execute `SELECT pg_advisory_xact_lock(hashtext('payment:order:' || $orderId))`.
     3. **Lock Target `Payment` Row `FOR UPDATE`:** `SELECT id, "orderId", amount, status FROM "Payment" WHERE id = $paymentId FOR UPDATE`.
     4. **Apply Idempotent Transitions or Classify Non-Retryable Outcomes *(Full Rules in Revision 7 Transition Table & Revision 8 Safeguards)*:**
        - **Currency & Exact Amount Guard:** Normalize gateway currency (`UPPER(TRIM(payload.currency))`) and verify exact equality against `Payment.currency` (e.g., `'INR'`). All amount comparisons use exact **`Prisma.Decimal`** or integer minor-unit (`BigInt`) arithmetic — **never** JavaScript `Number` floating-point math. Mismatches immediately throw `PermanentWebhookValidationError`.
        - **Capture event:** Valid when `Payment.status IN ('INITIATED', 'PENDING', 'AUTHORIZED')` → update `Payment` (`status = 'CAPTURED'`, `paidAt`) and `Order` (`PAID`), committing event as **`PROCESSED`**. Duplicate capture on same already-settled `Payment` commits **`IGNORED`**; second captured `Payment` on already-paid order or late capture on `FAILED`/`EXPIRED` payment throws `PermanentWebhookValidationError` (terminal **`FAILED`** + Admin/Finance alert).
        - **Refund event & 4-Field Duplicate-Refund Check:** First check if a `Refund` row already exists for `providerRefundId`. If found: verify **(a) `existingRefund.paymentId === targetPayment.id`**, **(b) exact `Decimal`/minor-unit `existingRefund.amount === incomingRefundAmount`**, and **(c) `targetPayment.currency === UPPER(TRIM(payload.currency))`** (`Refund` inherits `Payment.currency`). **If all 4 match:** classify as legitimate duplicate and commit **`IGNORED`** without creating another refund or altering financial totals. **If `providerRefundId` matches but `paymentId`, `amount`, or `currency` differs:** throw `PermanentWebhookValidationError` (`REFUND_INTEGRITY_CONFLICT`) so `tx_process` rolls back, original `Refund` stays untouched, no new refund is created, and `tx_fail` marks terminal **`FAILED`** + immediate Admin/Finance alert. Otherwise, if `Payment.status IN ('CAPTURED', 'PARTIALLY_REFUNDED')` and cumulative `SUM(refunds) <= Payment.amount` in `Payment.currency` → upsert `Refund`, update `Payment.status` (`PARTIALLY_REFUNDED`/`REFUNDED`), commit **`PROCESSED`**. Out-of-order refund arriving while `Payment` is still `INITIATED`/`PENDING`/`AUTHORIZED` throws `RetryableWebhookError` (scheduled backoff retry); refund on `FAILED`/`EXPIRED` payment or excess/invalid refund amount throws `PermanentWebhookValidationError` (terminal **`FAILED`** + Admin/Finance alert).
        - **Ignorable / Out-of-Order Stale Non-Terminal Events:** Stale `payment.authorized`/`payment.failed`/`payment.expired` after `CAPTURED`/`PARTIALLY_REFUNDED`/`REFUNDED`, or benign informational webhooks classify inside `tx_process` as **`IGNORED`**.
        - **Retryable Transient Errors:** DB serialization (`40001`), deadlock (`40P01`), timeouts, out-of-order refund awaiting capture, and temporarily missing `Payment` record (`PAYMENT_RECORD_NOT_FOUND_TRANSIENT` when webhook outpaces checkout `COMMIT`) throw `RetryableWebhookError` so `tx_process` rolls back and `tx_fail` schedules backoff retry.
        - **Permanent Business-Validation Failures:** Amount/currency mismatches, excess refunds, order double-capture conflict, and malformed mandatory fields throw `PermanentWebhookValidationError` so `tx_fail` persists **terminal `FAILED`** (`nextRetryAt = NULL`) + immediate Admin/Finance alert.
     5. **Mark Event Terminal (`PROCESSED` or `IGNORED`) with Ownership Predicate & Commit Atomically:**
        ```sql
        UPDATE "PaymentWebhookEvent"
        SET status = $terminalStatus, -- 'PROCESSED' or 'IGNORED'
            "paymentId" = $paymentId,
            "refundId" = $refundId,
            "processedAt" = NOW(),
            "processingError" = $optionalNote,
            "claimedBy" = NULL,
            "leaseExpiresAt" = NULL,
            "nextRetryAt" = NULL,
            "updatedAt" = NOW()
        WHERE id = $eventId
          AND status = 'PROCESSING'
          AND "claimedBy" = $workerId
          AND "claimVersion" = $expectedClaimVersion;
        ```
        Assert `rowCount = 1`, then **`COMMIT tx_process`**. All `Payment`, `Refund`, `Order`, and `PaymentWebhookEvent` changes succeed or roll back together atomically.

3. **Transaction C — Failure (`tx_fail` — Separate Post-Rollback Ownership-Fenced Transaction):**
   - If `tx_process` throws (anything **other than** stale-claim abort), **allow `tx_process` to roll back 100%** (zero partial `Payment`/`Refund`/`Order` writes survive; committed `PROCESSING` lease remains safely fenced).
   - Outside the rolled-back transaction, open a separate short transaction `tx_fail` verifying active claim ownership before transitioning `PROCESSING → FAILED`:
     ```sql
     UPDATE "PaymentWebhookEvent"
     SET status = 'FAILED',
         "processingError" = LEFT($errorCode || ': ' || $errorMessage, 2000),
         "retryCount" = "retryCount" + 1,
         "nextRetryAt" = CASE
           WHEN $isRetryable = false THEN NULL                -- Permanent validation error: NEVER retry
           WHEN "retryCount" + 1 >= "maxAttempts" THEN NULL   -- Exhausted 5 total attempts: NEVER retry
           ELSE $computedNextRetryAt                          -- Retryable transient backoff (+30s, +2m, +10m, +30m)
         END,
         "claimedBy" = NULL,
         "leaseExpiresAt" = NULL,
         "updatedAt" = NOW()
     WHERE id = $eventId
       AND status = 'PROCESSING'
       AND "claimedBy" = $workerId
       AND "claimVersion" = $expectedClaimVersion
     RETURNING id, "retryCount", "nextRetryAt";
     ```
   - Whenever `nextRetryAt` resolves to `NULL` (either permanent validation error or exhausted retries), immediately emit an **Admin/Finance alert** (`AuditLog` + high-priority `Notification`/`AlertRule` to `ADMIN`/`MANAGER` Finance contacts) with `eventId`, `provider`, `providerEventId`, and `processingError` for manual reconciliation.
   - If `rowCount = 0` (meaning the lease expired and another worker incremented `claimVersion` or already completed it), **this worker is stale** — ignore cleanly without overwriting the newer worker's state.

#### Provider Redelivery vs Background Recovery Worker
- **Webhook-Provider Redelivery (External):** Enters at `tx_ingress`, deduplicated by `@@unique([provider, providerEventId])`. Cannot recover events where `tx_ingress` committed `RECEIVED` and returned `200 OK` before a server crash.
- **Background Recovery Worker (Internal):** Polls `tx_claim` periodically via `FOR UPDATE SKIP LOCKED` to claim orphaned `RECEIVED` events, backoff-eligible `FAILED` events, and expired `PROCESSING` leases, routing every attempt through identical `tx_process` + `tx_fail` boundaries.

---

### 2. Crash Recovery Matrix (Every Failure Point Covered)

| Crash / Failure Point | Persisted DB State Immediately After Crash | How System Recovers Safely & Why Stale Workers Never Overwrite |
|---|---|---|
| **1. Server crashes after `tx_ingress` commits (before `tx_claim`)** | `PaymentWebhookEvent` is durably saved with `status = 'RECEIVED'`, `retryCount = 0`, `claimVersion = 0`; `Payment` is untouched (`PENDING`). | After the 15-second grace window (`receivedAt <= NOW() - 15s`), a recovery worker discovers the `RECEIVED` row in `tx_claim`, claims it (`PROCESSING`, `claimVersion = 1`), and completes `tx_process` once. |
| **2. Worker crashes after `tx_claim` commits (before `tx_process` starts)** | `PaymentWebhookEvent` is committed with `status = 'PROCESSING'`, `claimedBy = W1`, `claimVersion = 1`, `leaseExpiresAt = T + 5m`; `Payment` is untouched. | PostgreSQL holds zero locks. Once `NOW() > leaseExpiresAt`, Worker 2's `tx_claim` reclaims the expired lease (`FOR UPDATE SKIP LOCKED`), increments `retryCount` (`0 → 1`) and `claimVersion` (`1 → 2`), assigns `claimedBy = W2`, and processes via `tx_process`. |
| **3. Worker crashes during `tx_process` (mid-payment processing)** | PostgreSQL detects connection drop and automatically aborts uncommitted `tx_process`, rolling back any `Payment`/`Refund`/`Order` changes and releasing all row/advisory locks. `PaymentWebhookEvent` remains in committed `PROCESSING` (`claimVersion = 1`, `leaseExpiresAt = T + 5m`). | Identical safe recovery: once `leaseExpiresAt` expires, Worker 2 reclaims in `tx_claim` (`retryCount = 1`, `claimVersion = 2`) and executes `tx_process` cleanly from a known unmutated `Payment` state. |
| **4. Worker crashes after `tx_process` commits (before returning ACK / clearing in-memory state)** | `Payment`/`Refund`/`Order` and `PaymentWebhookEvent.status = 'PROCESSED'` (or `'IGNORED'`) are **already committed atomically** with `claimedBy = NULL`, `leaseExpiresAt = NULL`. | Recovery workers skip `'PROCESSED'`/`'IGNORED'`; provider redelivery hits `tx_ingress` conflict and returns `200 OK` no-op; **zero** double processing can occur. |
| **5. Lease expires while slow Worker A is still active or paused** | If Worker A is **actively holding `PaymentWebhookEvent FOR UPDATE` inside `tx_process`**, Worker B's `FOR UPDATE SKIP LOCKED` skips the row and cannot reclaim it while Worker A's transaction remains open. If Worker A stalled *before* `tx_process` (or `tx_process` rolled back), Worker B's `tx_claim` updates DB to `claimedBy = W2`, `claimVersion = 2`, new `leaseExpiresAt`. | If Worker A's active `tx_process` still sees `leaseExpiresAt <= NOW()` at its guard check, Worker A rolls back safely without mutating `Payment`; once Worker A is fenced out (`claimVersion = 1` vs DB `2`), both `tx_process` and `tx_fail` match `0` rows and never overwrite Worker B's state. |

---

### 3. Concurrency & Consistent Lock Acquisition Order

- **Strict Single-Order Locking Protocol (Zero Locks Held Across Transactions):**
  - `tx_ingress` commits immediately (`PaymentWebhookEvent` insert only).
  - `tx_claim` commits immediately (`PaymentWebhookEvent` claim only via `SELECT ... FOR UPDATE SKIP LOCKED`).
  - `tx_process` acquires locks strictly inside its own single transaction in deterministic order:
    1. `PaymentWebhookEvent` (`SELECT ... WHERE id = $eventId FOR UPDATE`)
    2. `pg_advisory_xact_lock(hashtext('payment:order:' || orderId))`
    3. `Payment` (`SELECT ... WHERE id = $paymentId FOR UPDATE`)
  - No row lock or advisory lock is ever held while waiting across transaction boundaries or network I/O outside a transaction.
- **Defense-in-Depth Concurrency Protections:**
  1. **`FOR UPDATE SKIP LOCKED` in `tx_claim`:** Guarantees two concurrent workers sweeping the queue never block on or claim the same available `RECEIVED`, retryable `FAILED`, or expired-`PROCESSING` row simultaneously.
  2. **`(claimedBy, claimVersion, leaseExpiresAt)` Fencing:** Prevents a slow/stale worker whose lease expired from either applying `Payment` mutations in `tx_process` or overwriting status via `tx_fail` after another worker (`claimVersion + 1`) took over ownership.
  3. **`pg_advisory_xact_lock(orderId)` + `Payment FOR UPDATE` + DB Capture/Refund Constraints:** Serializes different events targeting the same order (e.g., two providers or rapid `payment.captured` + `refund.created`), while `Payment_one_captured_per_order_key`, `Refund.providerRefundId @unique`, and `SUM(refunds) <= Payment.amount` prevent duplicate capture or over-refund at the SQL constraint level.
  4. **`@@unique([provider, providerEventId])` + `ON CONFLICT DO NOTHING`:** Prevents duplicate webhook ingestion under concurrent gateway deliveries.

---

### 4. Unambiguous Retry Policy (`retryCount`, `maxAttempts`, Error Classification & `claimVersion` Separation)

- **Conceptual Separation (`retryCount`, `maxAttempts` vs `claimVersion`):**
  - **`retryCount`** (`0` at `tx_ingress`) tracks **unsuccessful or abandoned processing attempts** — incremented by **`+1` in `tx_fail`** when a processing attempt fails, OR **`+1` in `tx_claim`** only when reclaiming an **expired `PROCESSING` lease**. **Initial claims (`RECEIVED → PROCESSING`) and scheduled retry claims (`FAILED → PROCESSING`) do NOT increment `retryCount`.**
  - **`maxAttempts`** (default `5`) enforces **`5` total processing attempts = `1` initial attempt + up to `4` scheduled retries**. Enforced consistently in both paths: `tx_fail` checks `"retryCount" + 1 >= "maxAttempts"` (clearing `nextRetryAt = NULL`), and `tx_claim` lease reclamation checks `"retryCount" + 1 >= "maxAttempts"` (moving straight to terminal `FAILED`, `nextRetryAt = NULL` without starting `tx_process`).
  - **`claimVersion`** (`0` at `tx_ingress`) tracks **monotonic claim ownership epochs** — incremented by **`+1` in `tx_claim` on EVERY claim, retry claim, expired-lease reclamation, and lease-exhaustion fence**. Its sole purpose is fencing stale workers; it never measures attempt budget.
- **Backoff Schedule (`tx_fail` Only When `isRetryable = true` and `retryCount` Increments to `k = retryCount + 1`):**
  - Attempt 1 failed (`k = 1`) → `nextRetryAt = NOW() + INTERVAL '30 seconds'` (schedules Retry #1 / Attempt #2)
  - Attempt 2 failed (`k = 2`) → `nextRetryAt = NOW() + INTERVAL '2 minutes'` (schedules Retry #2 / Attempt #3)
  - Attempt 3 failed (`k = 3`) → `nextRetryAt = NOW() + INTERVAL '10 minutes'` (schedules Retry #3 / Attempt #4)
  - Attempt 4 failed (`k = 4`) → `nextRetryAt = NOW() + INTERVAL '30 minutes'` (schedules Retry #4 / Attempt #5)
  - Attempt 5 failed (`k = 5 >= maxAttempts`) → `nextRetryAt = NULL` (5 total attempts exhausted; terminal failure + Admin/Finance alert)
- **Clear Separation Across Event Outcomes:**
  1. **Retryable Processing Failure (`tx_fail`, `$isRetryable = true`):** Rolled-back `tx_process` transitions owned `PROCESSING → FAILED`, `retryCount = retryCount + 1`, sets exponential `nextRetryAt` (or `NULL` + alert if `retryCount + 1 >= maxAttempts`), clears `claimedBy` and `leaseExpiresAt`.
  2. **Permanent Business-Validation Failure (`tx_fail`, `$isRetryable = false`):** Rolled-back `tx_process` transitions owned `PROCESSING → FAILED`, `retryCount = retryCount + 1`, sets **`nextRetryAt = NULL` immediately** (regardless of remaining attempt budget), clears claim fields, and emits an immediate Admin/Finance alert. Because `tx_claim` requires `"nextRetryAt" IS NOT NULL`, permanent failures are never retried automatically.
  3. **Worker Crash After Claim (Expired `PROCESSING` Lease in `tx_claim`):** Reclaiming an expired lease increments `retryCount = retryCount + 1` and `claimVersion = claimVersion + 1`. If `newRetryCount < maxAttempts`, it immediately grants a new lease; if `newRetryCount >= maxAttempts`, `tx_claim` routes directly to terminal `FAILED` (`nextRetryAt = NULL`, claim cleared, Admin/Finance alert raised).
  4. **Retry-Exhausted & Permanent `FAILED` Dead-Letter Events (`nextRetryAt IS NULL`):** Permanently excluded from `tx_claim` discovery. Resolved only after Admin/Finance root-cause remediation (manual payment/order reconciliation or explicit operator requeue).
  5. **`PROCESSED` & `IGNORED` Events:** Terminal successful/ignorable states; never discovered by `tx_claim`, acknowledged with `200 OK` on duplicate `tx_ingress`, and rejected as no-op in `tx_process`.

---

### 5. Updated Webhook Validation Scenarios (`W1`–`W10`)

1. **Scenario W1 — Crash After Ingress Before Claim (`RECEIVED` Stranded):**
   - Commit `tx_ingress` (`status = 'RECEIVED'`, `retryCount = 0`, `claimVersion = 0`, `receivedAt = NOW() - 20s`) and simulate server crash before `tx_claim`. `Payment` remains `PENDING`.
   - Run recovery worker → `tx_claim` commits `PROCESSING` (`claimVersion = 1`, **`retryCount = 0` unchanged**, `claimedBy = W1`, `leaseExpiresAt` set), then `tx_process` commits `Payment = 'CAPTURED'` and `PaymentWebhookEvent.status = 'PROCESSED'`.
2. **Scenario W2 — Two Workers Claiming Events Concurrently (`FOR UPDATE SKIP LOCKED`):**
   - Seed eligible events `E1`, `E2` (and test single contended event `E1`) and run Worker 1 and Worker 2's `tx_claim` concurrently.
   - Verify Worker 1 claims `E1` (`claimVersion = 1`, `retryCount = 0`) and Worker 2 skips locked `E1` cleanly (claiming `E2` or 0 rows), with zero blocking errors and zero double capture.
3. **Scenario W3 — Worker Crash After Claim (Before Processing Starts):**
   - Commit `tx_claim` as Worker 1 (`status = 'PROCESSING'`, `claimedBy = W1`, `claimVersion = 1`, `retryCount = 0`, `leaseExpiresAt = NOW() - 1m` expired); `Payment` stays `PENDING`.
   - Run Worker 2 recovery → `tx_claim` reclaims expired lease (`retryCount = 1`, `claimVersion = 2`, `claimedBy = W2`), then `tx_process` commits `Payment = 'CAPTURED'` and `PaymentWebhookEvent = 'PROCESSED'`.
4. **Scenario W4 — Worker Crash During Processing (`tx_process` Aborted Mid-Payment):**
   - Worker 1 claims event (`claimVersion = 1`, `retryCount = 0`), starts `tx_process`, mutates `Payment` in-tx, and forcibly terminates DB connection before `COMMIT`.
   - Assert PostgreSQL rolls back `Payment` (`PENDING`) while committed `PROCESSING` lease expires (`leaseExpiresAt < NOW()`); Worker 2's `tx_claim` reclaims (`retryCount = 1`, `claimVersion = 2`) and completes capture cleanly once (`PROCESSED`).
5. **Scenario W5 — Active Lock Protection During Lease Expiry & Stale Worker Rejection (`claimVersion` Fencing):**
   - **5a (Active transaction lock):** Worker 1 holds `PaymentWebhookEvent FOR UPDATE` inside an open `tx_process` past `leaseExpiresAt` → Worker 2's `tx_claim` (`FOR UPDATE SKIP LOCKED`) **skips the row** cleanly while Worker 1's transaction remains active.
   - **5b (Post-expiry reassignment & fencing):** Worker 1 pauses *outside* DB lock until `leaseExpiresAt < NOW()` → Worker 2 runs `tx_claim` (`claimedBy = W2`, `claimVersion = 2`, `retryCount = 1`). Worker 1 then attempts `tx_process` AND `tx_fail` with stale `expectedClaimVersion = 1` → **both match `0` rows**; Worker 2 completes `CAPTURED` + `PROCESSED`.
6. **Scenario W6 — Successful Retry After Transient Processing Failure (`tx_fail` Backoff → `tx_claim` → `tx_process`):**
   - Simulate transient `RetryableWebhookError` in `tx_process` (claim `claimVersion = 1`, `retryCount = 0`) → `tx_process` rolls back `Payment`, `tx_fail` commits `status = 'FAILED'`, `retryCount = 1`, `nextRetryAt = NOW() + 30s`, `claimedBy = NULL`, `leaseExpiresAt = NULL`.
   - Verify recovery worker skips while `nextRetryAt > NOW()`; advance time past `nextRetryAt`, run recovery worker → `tx_claim` sets `claimVersion = 2` (**keeping `retryCount = 1` during retry claim**), `tx_process` commits `CAPTURED` + `PROCESSED` (`nextRetryAt = NULL`).
7. **Scenario W7 — Exhausted Attempts (`maxAttempts = 5`, Terminal `FAILED` & Admin/Finance Alert):**
   - **7a (`tx_fail` exhaustion on 5th attempt):** Event with `retryCount = 4, maxAttempts = 5` fails transiently on Attempt #5 in `tx_process` → `tx_fail` sets `status = 'FAILED'`, `retryCount = 5`, `nextRetryAt = NULL`, `claimedBy = NULL`, emitting Admin/Finance dead-letter alert.
   - **7b (Lease-expiry exhaustion):** Event with `status = 'PROCESSING'`, `retryCount = 4, maxAttempts = 5`, `leaseExpiresAt < NOW()` → recovery `tx_claim` increments `retryCount = 5` and `claimVersion`, transitions straight to terminal `FAILED` (`nextRetryAt = NULL`, claim cleared, Admin/Finance alert emitted) without entering `tx_process`. Verify subsequent recovery polls skip both rows permanently.
8. **Scenario W8 — Already `PROCESSED` and `IGNORED` Events Skipped:**
   - Seed `PaymentWebhookEvent` rows in `status = 'PROCESSED'` and `status = 'IGNORED'`.
   - Run recovery `tx_claim`, live `tx_ingress` conflict check, and direct `tx_process` check → assert `0` claims, HTTP `200 OK` no-op, and zero mutations to `Payment`, `Refund`, or `Order`.
9. **Scenario W9 — Duplicate Provider Webhook Delivery Across All Event States:**
   - Deliver duplicate `(provider = 'RAZORPAY', providerEventId = 'evt_dup_1')` HTTP webhook requests when an existing row is in `RECEIVED`, `PROCESSING`, retryable `FAILED`, terminal `FAILED`, `PROCESSED`, or `IGNORED` → assert `tx_ingress` (`ON CONFLICT DO NOTHING`) inserts **0 duplicate rows**, returns **HTTP `200 OK`** across every existing status (never processing `PROCESSED`/`IGNORED` again, and letting the internal worker complete/retry `RECEIVED`/`PROCESSING`/`FAILED`), and `Payment` is settled at most once (`Payment_one_captured_per_order_key`).
10. **Scenario W10 — Non-Retryable Permanent Business-Validation Failure & Alerting:**
    - Deliver capture/refund webhook whose payload fails permanent validation (`AMOUNT_MISMATCH`, `REFUND_EXCEEDS_PAYMENT_AMOUNT`, or `CURRENCY_MISMATCH`) → `tx_process` rolls back with `PermanentWebhookValidationError` (no `Payment`/`Refund` mutation), `tx_fail` commits `status = 'FAILED'`, `retryCount = 1`, **`nextRetryAt = NULL`**, clears claim fields, and emits an immediate Admin/Finance alert; assert recovery worker never picks up the row again on subsequent sweeps.
11. **Scenario W11 — Duplicate Refund Validation (4-Field Match `IGNORED` vs Integrity Conflict Terminal `FAILED`):**
    - **11a (Legitimate Duplicate Refund):** Existing `Refund` (`providerRefundId = 'rfnd_1'`, `paymentId = P1`, `amount = 500.00`, inherited `P1.currency = 'INR'`) → incoming webhook with matching `('rfnd_1', P1, 500.00, 'INR')` → `tx_process` commits event **`IGNORED`**, zero extra `Refund` rows created, `P1` totals unchanged.
    - **11b (Financial-Integrity Conflict):** Same `providerRefundId = 'rfnd_1'` arrives with mismatched `amount = 600.00`, mismatched `currency = 'USD'`, or belonging to a different `Payment` `P2` → `tx_process` rolls back with `PermanentWebhookValidationError` (`REFUND_INTEGRITY_CONFLICT`), original `Refund` (`500.00 INR`) remains completely unmodified, zero new `Refund` rows inserted, `tx_fail` persists **terminal `FAILED`** (`nextRetryAt = NULL`) + immediate Admin/Finance alert.

---

## Final Technical Review – Revision 6

Revision 6 closes the final four edge cases on `PaymentWebhookEvent` while keeping the single **Separate Claim-and-Lease Model with `claimVersion` Fencing** unchanged in migration sequence (#12) and zero-lock-across-transactions guarantees.

### 1. Error Classification, Non-Retryable Failures & Admin/Finance Alerting

| Category | Concrete Error / Condition Examples | Transaction Outcome | `nextRetryAt` & Retry Behavior | Admin/Finance Alerting |
|---|---|---|---|---|
| **Ignorable / Non-Actionable (`IGNORED`)** | Redundant capture (`Payment` already `CAPTURED`/`PARTIALLY_REFUNDED`/`REFUNDED`), stale non-terminal event arriving after capture (`payment.authorized` after `CAPTURED`), benign informational webhook event type (`order.notification`) | Committed cleanly inside **`tx_process`** as `status = 'IGNORED'` (with `processingError` note; zero `Payment`/`Refund` writes) | `nextRetryAt = NULL`; permanently excluded from `tx_claim` | Logged in `PaymentWebhookEvent` for audit; no urgent ops alert needed |
| **Retryable Transient Errors (`FAILED`, Backoff)** | PostgreSQL serialization (`40001`) / deadlock (`40P01`), connection/statement timeout, lock-wait timeout, out-of-order refund arriving before capture, or temporary missing `Payment` record (`PAYMENT_RECORD_NOT_FOUND_TRANSIENT`) | `tx_process` rolls back 100%; **`tx_fail`** transitions `PROCESSING → FAILED`, `retryCount = retryCount + 1`, clears claim fields | Exponential backoff (`+30s`, `+2m`, `+10m`, `+30m`) across attempts 1–4 while `retryCount < maxAttempts` | Alert deferred until total attempt budget (`maxAttempts = 5`) exhausts |
| **Non-Retryable Permanent Business-Validation Failures (`FAILED`, Terminal)** | `AMOUNT_MISMATCH`, `CURRENCY_MISMATCH`, `REFUND_EXCEEDS_PAYMENT_AMOUNT` (`SUM(refunds) > Payment.amount`), order double-capture conflict (`Payment_one_captured_per_order_key`), late capture/refund on `FAILED`/`EXPIRED` payment, malformed mandatory fields | `tx_process` rolls back 100%; **`tx_fail`** transitions `PROCESSING → FAILED`, `retryCount = retryCount + 1`, clears claim fields | **`nextRetryAt = NULL` immediately** — excluded permanently from `tx_claim` discovery (`"nextRetryAt" IS NOT NULL` check) | **Immediate high-priority Admin/Finance alert** via `AuditLog` + `AlertRule`/`Notification` (`ADMIN`, `MANAGER`) with `eventId`, `provider`, `providerEventId`, `orderId`, `processingError` |
| **Exhausted Attempts (`FAILED`, Terminal)** | Reached `retryCount >= maxAttempts` via **either** `tx_fail` (5th total attempt failure) **or** `tx_claim` expired `PROCESSING` lease reclamation (`retryCount + 1 >= maxAttempts`) | Terminal `status = 'FAILED'`, claim/lease fields cleared | **`nextRetryAt = NULL`** — dead-letter state; never claimed automatically again | **Immediate dead-letter Admin/Finance alert** for manual gateway dashboard reconciliation (or explicit operator requeue resetting `retryCount = 0, nextRetryAt = NOW()`) |

### 2. Final `retryCount`, `maxAttempts`, and `claimVersion` Definition

| Lifecycle Event | `status` Transition | `retryCount` Change | `claimVersion` Change | `maxAttempts` Enforcement |
|---|---|---|---|---|
| **Ingress (`tx_ingress`)** | `→ RECEIVED` | Set to `0` | Set to `0` | Default `5` total attempts |
| **Initial Claim (`tx_claim`)** | `RECEIVED → PROCESSING` | **Unchanged (`0`)** | **`+1` (`0 → 1`)** | Checks `retryCount < maxAttempts` |
| **Scheduled Retry Claim (`tx_claim`)** | `FAILED → PROCESSING` (`nextRetryAt IS NOT NULL AND <= NOW()`) | **Unchanged (`k`)** | **`+1` (`v → v + 1`)** | Checks `retryCount < maxAttempts` |
| **Transient or Validation Error (`tx_fail`)** | `PROCESSING → FAILED` | **`+1` (`k → k + 1`)** | Unchanged (cleared `claimedBy`/`lease`) | If `k + 1 >= maxAttempts` (or permanent), `nextRetryAt = NULL` + alert |
| **Expired Lease Reclaim (`tx_claim`, Within Budget)** | `PROCESSING → PROCESSING` (`leaseExpiresAt < NOW()`) | **`+1` (`k → k + 1`)** | **`+1` (`v → v + 1`)** | Permitted only when `k + 1 < maxAttempts` |
| **Expired Lease Reclaim (`tx_claim`, Budget Exhausted)** | `PROCESSING → FAILED` (`leaseExpiresAt < NOW()`) | **`+1` (`k → maxAttempts`)** | **`+1` (`v → v + 1`)** (fences stale worker) | Triggered when `k + 1 >= maxAttempts`; skips `tx_process`, clears `nextRetryAt = NULL` + alert |

- **Why Keeping Them Separate Matters:** `retryCount` measures failed/abandoned attempts against the `maxAttempts` budget (`5` total attempts: `1` initial + up to `4` scheduled retries), whereas `claimVersion` is strictly an ownership fencing epoch protecting concurrency correctness on every claim/reassignment.

### 3. Lease Expiry Concurrency Behavior During Active `tx_process`

1. Inside `tx_process`, **Step 1 immediately executes `SELECT ... FROM "PaymentWebhookEvent" WHERE id = $eventId FOR UPDATE`** and checks `status = 'PROCESSING' AND "claimedBy" = $workerId AND "claimVersion" = $expectedClaimVersion AND "leaseExpiresAt" > NOW()` before touching `Payment`/`Refund`/`Order`.
2. **Active Transaction Safety:** As long as Worker A's `tx_process` transaction remains active holding that `FOR UPDATE` row lock, PostgreSQL **prevents Worker B's `tx_claim` (`SELECT ... FOR UPDATE SKIP LOCKED`) from selecting or reclaiming the event**, even if wall-clock time advances past `leaseExpiresAt`.
3. **Atomic Commit Boundary:** `Payment`, `Refund`, `Order`, and `PaymentWebhookEvent` (`PROCESSED` or `IGNORED`) all commit atomically inside `tx_process`.
4. **Rollback & Reclamation Safety:** If `tx_process` fails or Worker A's DB connection drops, PostgreSQL rolls back all `Payment`/`Refund`/`Order` changes and releases the `FOR UPDATE` lock; the committed `PROCESSING` lease remains recoverable after `leaseExpiresAt` (either via `tx_fail` or `tx_claim` lease reclamation). Once Worker B increments `claimVersion`, Worker A's stale `(claimedBy, claimVersion)` predicate matches `0` rows on both `tx_process` and `tx_fail`, making overwrite impossible.

### 4. Duplicate Webhook HTTP Acknowledgement Contract

| Ingress Outcome | Existing `PaymentWebhookEvent.status` | DB Mutation | HTTP Response Returned to Gateway | Processing / Recovery Mechanism |
|---|---|---|---|---|
| **Invalid HMAC / Signature** | N/A | None | **`401 Unauthorized` / `400 Bad Request`** | Rejected before `tx_ingress`. |
| **`tx_ingress` DB Outage / Failure** | N/A | Transaction fails / rolled back | **`503 Service Unavailable` / `500`** | Gateway retains event and retries HTTP delivery. |
| **New Unique Event Persisted** | Newly inserted `RECEIVED` | 1 row inserted (`retryCount = 0, claimVersion = 0`) | **`200 OK`** | Fast-path dispatch or internal recovery worker claims via `tx_claim`. |
| **Duplicate `(provider, providerEventId)`** | `PROCESSED` or `IGNORED` | `0` rows inserted (`ON CONFLICT DO NOTHING`) | **`200 OK`** | Acknowledged cleanly; **never processed again**. |
| **Duplicate `(provider, providerEventId)`** | `RECEIVED`, `PROCESSING`, or retryable `FAILED` | `0` rows inserted (`ON CONFLICT DO NOTHING`) | **`200 OK`** | Acknowledges durable persistence; internal recovery worker (or active lease holder) completes/retries it safely. |
| **Duplicate `(provider, providerEventId)`** | Terminal `FAILED` (`nextRetryAt IS NULL`) | `0` rows inserted (`ON CONFLICT DO NOTHING`) | **`200 OK`** | Durably stored and alerted to Admin/Finance; gateway retries cannot resolve exhausted/permanent validation failures. |

- **Why Durable Ingress + Internal Recovery Makes `200 OK` Safe:** Once `tx_ingress` commits the `(provider, providerEventId)` row to PostgreSQL (`RECEIVED`), Maushuu owns durable delivery execution via `tx_claim` → `tx_process` / `tx_fail`. Returning `200 OK` on duplicates eliminates gateway retry storms, prevents duplicate row creation via `@@unique([provider, providerEventId])`, and avoids false gateway delivery failures when processing is already underway or queued for internal recovery.

---

## Final Technical Review – Revision 7

Revision 7 aligns retry-limit terminology (`maxAttempts = 5`) consistently across every section and establishes the complete, invariant-compatible **Payment Webhook State-Transition Classification Table**.

---

### 1. Retry-Limit Terminology (`maxAttempts = 5` vs `retryCount`)

- **Why Renamed to `maxAttempts`:** Renaming `PaymentWebhookEvent.maxRetries` to **`maxAttempts Int @default(5)`** eliminates off-by-one ambiguity by explicitly stating that the column bounds **total processing attempts (`5` total = `1` initial attempt + up to `4` scheduled retries)**, while **`retryCount`** (`@default(0)`) continues to track **unsuccessful or abandoned processing attempts** (`0..5`). `claimVersion` stays strictly separate as the monotonic ownership fencing epoch.

| Attempt # | Trigger | `retryCount` Upon Entry (`tx_claim`) | If Attempt Fails (`tx_fail`) or Lease Expires (`tx_claim`) | Backoff Before Next Attempt |
|---|---|---|---|---|
| **Attempt 1 (Initial)** | `RECEIVED → PROCESSING` | `0` (`< 5`) | `retryCount` becomes `1` | **`+30 seconds`** (schedules Retry #1 / Attempt #2) |
| **Attempt 2 (Retry #1)** | `FAILED / Expired → PROCESSING` | `1` (`< 5`) | `retryCount` becomes `2` | **`+2 minutes`** (schedules Retry #2 / Attempt #3) |
| **Attempt 3 (Retry #2)** | `FAILED / Expired → PROCESSING` | `2` (`< 5`) | `retryCount` becomes `3` | **`+10 minutes`** (schedules Retry #3 / Attempt #4) |
| **Attempt 4 (Retry #3)** | `FAILED / Expired → PROCESSING` | `3` (`< 5`) | `retryCount` becomes `4` | **`+30 minutes`** (schedules Retry #4 / Attempt #5) |
| **Attempt 5 (Retry #4 / Final)** | `FAILED / Expired → PROCESSING` | `4` (`< 5`) | `retryCount` becomes `5` (`>= maxAttempts`) | **`nextRetryAt = NULL`** (Terminal `FAILED` + Admin/Finance alert; stops permanently) |

---

### 2. Complete Payment Webhook State-Transition Classification Table

Every webhook event executes inside **`tx_process`** under the deterministic lock order (**1. `PaymentWebhookEvent FOR UPDATE` → 2. `pg_advisory_xact_lock(orderId)` → 3. `Payment FOR UPDATE`**), preserving **`Payment_one_captured_per_order_key`**, **`Refund.providerRefundId @unique`**, **cumulative refund bounds (`SUM(refunds) <= Payment.amount`)**, and **`@@unique([provider, providerEventId])`**:

| # | Webhook Case / Condition | Pre-Condition / DB State Checked Inside `tx_process` | Event Outcome | `Payment` / `Refund` Mutation & `nextRetryAt` | Admin/Finance Alert & Invariant Protected |
|---:|---|---|---|---|---|
| **1** | **Capture — Valid Forward Transition** | `Payment` found, exact `Decimal`/minor-unit `payload.amount === Payment.amount`, `UPPER(TRIM(payload.currency)) === Payment.currency`, `Payment.status IN ('INITIATED', 'PENDING', 'AUTHORIZED')`, no other settled payment for `orderId` | **`PROCESSED`** | Atomically sets `Payment.status = 'CAPTURED'`, `paidAt`, `Order` paid; `nextRetryAt = NULL`, claims cleared | None (normal path). Satisfies `Payment_one_captured_per_order_key`. |
| **2** | **Capture — Duplicate Capture on Same Settled `Payment`** | Same `Payment` is already `CAPTURED`, `PARTIALLY_REFUNDED`, or `REFUNDED` | **`IGNORED`** | No payment change (`processingError = 'REDUNDANT_CAPTURE_ALREADY_SETTLED'`); `nextRetryAt = NULL` | None. Avoids overwriting later refund states (`PARTIALLY_REFUNDED`/`REFUNDED`). |
| **3** | **Capture — Second Different `Payment` Captured on Already-Paid `Order`** | Another `Payment` row for same `orderId` is already `CAPTURED`/`PARTIALLY_REFUNDED`/`REFUNDED` (`Payment_one_captured_per_order_key`) | **Terminal `FAILED`** | `tx_process` rolls back; `tx_fail` logs `ORDER_DOUBLE_CAPTURE_CONFLICT`, `nextRetryAt = NULL` | **Immediate Admin/Finance Alert** (customer double-charged on two gateway attempts — refund extra payment). Enforces `Payment_one_captured_per_order_key`. |
| **4** | **Capture — Late Capture on `FAILED` or `EXPIRED` `Payment`** | `Payment.status IN ('FAILED', 'EXPIRED')` while `orderId` unpaid (late gateway settlement) | **Terminal `FAILED`** | `tx_process` rolls back; `tx_fail` logs `LATE_CAPTURE_ON_EXPIRED_OR_FAILED_PAYMENT`, `nextRetryAt = NULL` | **Immediate Admin/Finance Alert** for manual reconciliation/re-enable or refund; never silently resurrects expired orders. |
| **5** | **Refund — Valid Partial or Full Refund** | `Payment.status IN ('CAPTURED', 'PARTIALLY_REFUNDED')`, new `providerRefundId`, `UPPER(TRIM(payload.currency)) === Payment.currency`, exact `refundAmount > 0`, cumulative `SUM(existing_refunds) + refundAmount <= Payment.amount` | **`PROCESSED`** | Atomically inserts/updates `Refund` (inheriting `Payment.currency`), sets `Payment.status` to `PARTIALLY_REFUNDED` or `REFUNDED`; `nextRetryAt = NULL` | None. Enforces `Refund.providerRefundId @unique`, currency inheritance, and `SUM(refunds) <= Payment.amount`. |
| **6a** | **Refund — Verified Duplicate Refund Event (`providerRefundId` Match + 4-Field Match)** | `Refund` row with matching `providerRefundId` already exists AND matches same `paymentId`, exact `Decimal`/minor-unit `amount`, and `Payment.currency` | **`IGNORED`** | No new refund created, original `Refund` & totals unchanged (`processingError = 'DUPLICATE_PROVIDER_REFUND_VERIFIED'`); `nextRetryAt = NULL` | None. Safe idempotent duplicate verified across all 4 fields (`Refund.providerRefundId @unique`). |
| **6b** | **Refund — Duplicate `providerRefundId` Integrity Conflict (Mismatch)** | `Refund` row with matching `providerRefundId` exists BUT differs on `paymentId`, exact `amount`, or `Payment.currency` | **Terminal `FAILED`** | `tx_process` rolls back; original `Refund` **untouched**; zero new refunds; `tx_fail` logs `REFUND_INTEGRITY_CONFLICT`, `nextRetryAt = NULL` | **Immediate Admin/Finance Alert** for manual reconciliation (must **never** silently mark `IGNORED`). |
| **7** | **Refund — Out-of-Order Arrival Before Capture** | `Payment.status IN ('INITIATED', 'PENDING', 'AUTHORIZED')` (`payment.captured` webhook not processed yet) | **Retryable `FAILED`** | `tx_process` rolls back; `tx_fail` logs `REFUND_ARRIVED_BEFORE_CAPTURE`, `retryCount + 1`, backoff `nextRetryAt` | **Deferred** (escalates to Admin/Finance Alert **only** if still uncaptured after `maxAttempts = 5`). **Not** falsely treated as permanent! |
| **8** | **Refund — Arriving on `FAILED` or `EXPIRED` `Payment`** | `Payment.status IN ('FAILED', 'EXPIRED')` (refund impossible on never-captured payment) | **Terminal `FAILED`** | `tx_process` rolls back; `tx_fail` logs `REFUND_ON_UNCAPTURED_PAYMENT`, `nextRetryAt = NULL` | **Immediate Admin/Finance Alert** for gateway discrepancy review. |
| **9** | **Refund — Invalid Refund Amount (`<= 0` or Exceeds `Payment.amount`)** | `refundAmount <= 0` OR `SUM(existing_refunds) + refundAmount > Payment.amount` | **Terminal `FAILED`** | `tx_process` rolls back; `tx_fail` logs `INVALID_OR_EXCESS_REFUND_AMOUNT`, `nextRetryAt = NULL` | **Immediate Admin/Finance Alert** protecting cumulative refund invariant. |
| **10** | **Duplicate Provider Webhook Event (`(provider, providerEventId)` Conflict)** | Row already exists at `tx_ingress` (`ON CONFLICT ("provider", "providerEventId") DO NOTHING`) | **No Duplicate Row Inserted (`200 OK`)** | Zero DB writes (`PROCESSED`/`IGNORED` skipped permanently; `RECEIVED`/`PROCESSING`/retryable `FAILED` left for worker) | None (deduplicated at ingestion via `@@unique([provider, providerEventId])`). |
| **11** | **Stale / Out-of-Order Non-Terminal Event After Settlement** | `payment.authorized`, `payment.pending`, `payment.failed`, or `payment.expired` arriving when `Payment.status IN ('CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED')` | **`IGNORED`** | No payment change (`processingError = 'STALE_PRE_CAPTURE_EVENT'`); `nextRetryAt = NULL` | None. Forward-only state machine protects `Payment_one_captured_per_order_key`. |
| **12** | **Temporary Missing `Payment` / Checkout Record** | Lookup by `providerPaymentId`/`providerOrderId` returns `0` rows (e.g., webhook arrives milliseconds before checkout `tx` commits) | **Retryable `FAILED`** | `tx_process` rolls back; `tx_fail` logs `PAYMENT_RECORD_NOT_FOUND_TRANSIENT`, `retryCount + 1`, backoff `nextRetryAt` | Escalates to **Admin/Finance Alert only after attempt #5 (`maxAttempts = 5`)** if record remains missing (likely orphan payment). |
| **13** | **Permanent Amount or Currency Mismatch** | Exact `Decimal`/minor-unit `payload.amount != Payment.amount` (for capture) OR `UPPER(TRIM(payload.currency)) != Payment.currency` | **Terminal `FAILED`** | `tx_process` rolls back; `tx_fail` logs `AMOUNT_OR_CURRENCY_MISMATCH`, `nextRetryAt = NULL` | **Immediate Admin/Finance Alert** (tampered or misconfigured checkout price/currency). |
| **14a** | **Unexpected State / Concurrency Error (Transient Class)** | PostgreSQL `40001` (serialization), `40P01` (deadlock), `55P03` / statement timeout, or transitional intermediate gateway status awaiting upstream state commit | **Retryable `FAILED`** | `tx_process` rolls back; `tx_fail` logs `TRANSIENT_CONCURRENCY_OR_STATE_WAIT`, backoff `nextRetryAt` | Alert deferred until `maxAttempts = 5` exhausts. |
| **14b** | **Unexpected Informational Gateway Event (`eventType` Unmapped)** | Valid signed gateway notification type with no financial balance effect (e.g., informational ping/status telemetry) | **`IGNORED`** | Zero `Payment`/`Refund` writes; `processingError = 'UNHANDLED_INFORMATIONAL_EVENT_TYPE'`; `nextRetryAt = NULL` | Logged for audit; no urgent alert. |
| **14c** | **Unexpected Corrupt Payload or Invariant Violation** | Missing required IDs/amounts after schema check, negative capture amount, or unrecoverable state corruption | **Terminal `FAILED`** | `tx_process` rolls back; `tx_fail` logs `PERMANENT_PAYLOAD_OR_INVARIANT_ERROR`, `nextRetryAt = NULL` | **Immediate Admin/Finance Alert**. |

---

### 3. Revision 7 Consistency Verification Checklist

- [x] **`maxAttempts` vs `retryCount`:** `maxAttempts = 5` is total attempts (`1` initial + `4` retries); `retryCount` tracks unsuccessful/abandoned attempts (`0..5`); zero `maxRetries` references remain on `PaymentWebhookEvent`.
- [x] **`nextRetryAt` Gate Consistency:** Permanent validation failures and exhausted rows set `nextRetryAt = NULL`; retryable failures always set a future `nextRetryAt`; `tx_claim` strictly requires `"nextRetryAt" IS NOT NULL AND "nextRetryAt" <= NOW()`.
- [x] **Terminal & Completed Isolation:** `PROCESSED`, `IGNORED`, and terminal `FAILED` (`nextRetryAt IS NULL` or `retryCount >= maxAttempts`) events cannot be selected by `tx_claim` and never re-mutate payments.
- [x] **Fencing & Atomicity Preserved:** Stale workers cannot modify newer claims (`claimedBy`, `claimVersion`, active `FOR UPDATE` row lock), and `Payment`/`Refund`/`Order` updates commit atomically with `PaymentWebhookEvent` completion inside `tx_process`.

---

## Final Technical Review – Revision 8

Revision 8 finalizes the last **three design corrections** (duplicate refund validation, explicit ISO 4217 currency handling, and zero-invention nutrition conversion safeguards) while preserving Migration Sequence **#8–#14** and all locked business decisions.

---

### 1. Strengthened Duplicate Refund Validation (`PaymentWebhookEvent` & `Refund`, Migration #12)

- **Exact 4-Field Duplicate-Check Rule (Inside `tx_process` Under Advisory + Row Locks):**
  Before treating any incoming refund webhook whose `providerRefundId` matches an existing `Refund` row as a duplicate, the backend verifies all four fields using exact decimal / minor-unit arithmetic and normalized uppercase ISO 4217 currency:
  1. **Same `Payment`:** `existingRefund.paymentId === targetPayment.id`
  2. **Exact Amount Match:** `Decimal(incomingRefundAmount)` === `Decimal(existingRefund.amount)` (or exact integer minor-unit `BigInt` equality; never JS `Number` float comparison)
  3. **Exact Currency Match:** `UPPER(TRIM(payload.currency)) === targetPayment.currency` (inherited by `existingRefund` via `paymentId`)
  4. **Matching `providerRefundId`:** `existingRefund.providerRefundId === incomingProviderRefundId`
- **Explicit Branching:**
  - **Case A — All 4 Values Match:** Treat as a legitimate duplicate delivery → commit `PaymentWebhookEvent.status = 'IGNORED'` (`processingError = 'DUPLICATE_PROVIDER_REFUND_VERIFIED'`, `nextRetryAt = NULL`) without creating a second `Refund` or altering `Payment`/refund totals.
  - **Case B — `providerRefundId` Matches, But `paymentId`, `amount`, or `currency` Differs:** Financial-integrity conflict → throw `PermanentWebhookValidationError('REFUND_INTEGRITY_CONFLICT')`. `tx_process` rolls back 100%, **original `Refund` is untouched**, **zero new `Refund` rows are inserted**, and `tx_fail` commits **terminal `FAILED`** (`nextRetryAt = NULL`, `claimedBy = NULL`, `leaseExpiresAt = NULL`) while emitting an **immediate Admin/Finance Alert** (`AuditLog` + `AlertRule`/`Notification`) for manual gateway reconciliation. Never silently mark `IGNORED`.
- **Concurrency & Idempotency Preserved:** Uses existing `@@unique([provider, providerEventId])`, `tx_claim` + `claimVersion` fencing, `PaymentWebhookEvent FOR UPDATE` → `pg_advisory_xact_lock(orderId)` → `Payment FOR UPDATE`, and `Refund.providerRefundId @unique`.

---

### 2. Explicit Payment & Refund Currency Handling (`Payment`, `Refund`, Migration #12 — Tightened to INR-Only in Revision 9)

- **`Payment.currency` Schema Specification (Tightened to INR-Only in Revision 9):**
  - `currency String @default("INR") @db.VarChar(3)` (`VARCHAR(3) NOT NULL DEFAULT 'INR'`) on `Payment` enforced by **`Payment_currency_supported_inr`** (`CHECK ("currency" = 'INR')`), replacing the earlier format-only uppercase regex so unsupported ISO currencies (`'USD'`, `'EUR'`) cannot be persisted during initial launch.
- **Single Consistent Decision for `Refund` Currency — Strict Inheritance from Parent `Payment`:**
  - `Refund` **inherits `'INR'` strictly from its original `Payment.currency` via the required `Refund.paymentId` FK** (no separate mutable `Refund.currency` column that could diverge from the parent payment).
  - A refund cannot introduce a different currency, and no multi-currency FX conversion logic is introduced.
- **Gateway Comparison & Exact Financial Arithmetic:**
  - Incoming webhook currency is normalized (`UPPER(TRIM(payload.currency))`) and compared strictly against `Payment.currency` (`'INR'`); any non-INR or missing currency fails permanently (`CURRENCY_MISMATCH` / `MISSING_OR_MISMATCHED_CURRENCY`) and never settles `Payment`.
  - All payment, refund, cumulative-sum (`SUM(existing_refunds) + incoming <= Payment.amount`), and duplicate-refund comparisons use **exact `Prisma.Decimal` string arithmetic or integer minor-unit (`BigInt` paise) conversion**—never JavaScript IEEE-754 floating-point `Number` arithmetic.
  - Currency or amount mismatches roll back `tx_process` and transition via `tx_fail` to **terminal `FAILED`** (`nextRetryAt = NULL`) + immediate **Admin/Finance Alert**.

---

### 3. Nutrition Calculation & Unit-Conversion Safeguards (Migration #8 — Refined with Provenance & `TO_TASTE` Rule in Revision 9)

Every calculation preserves exact source-menu quantities (`MealIngredient.quantity`), measurement units (`MealIngredient.unit`), and physical states (`MealIngredient.measurementState`) without inventing values, densities, piece weights, calibration sources, yields, or macro figures:

| Rule | Exact Safeguard Behavior & Failure Diagnostic |
|---|---|
| **A. Mass Measurements (`GRAM`, `KG`)** | Exact deterministic conversion (`1 KG = 1000 GRAM`). |
| **B. Volume Measurements (`ML`, `LITER`, `TSP`, `TBSP`, `CUP`)** | Convert within volume family (`1 LITER = 1000 mL`, `TSP = 5 mL`, `TBSP = 15 mL`, `CUP = 240 mL`), **never automatically treating volume as grams**. For `VERIFIED` meal nutrition, requires positive `Ingredient.densityGramsPerMl` (`> 0`), recorded `densitySource`, and `densityStatus = VERIFIED`. Missing density returns **`MISSING_UNIT_CONVERSION_FACTOR`**; `PROVISIONAL`/`UNVERIFIED` density may compute only a non-`VERIFIED` preview (**`UNVERIFIED_UNIT_CONVERSION_FACTOR`**). |
| **C. Count Measurements (`PIECE`)** | Mass derivation from `PIECE` for `VERIFIED` meal nutrition strictly requires calibrated positive `Ingredient.gramsPerPiece` (`> 0`), recorded `gramsPerPieceSource`, and `gramsPerPieceStatus = VERIFIED`. Missing weight returns **`MISSING_UNIT_CONVERSION_FACTOR`**; `PROVISIONAL`/`UNVERIFIED` piece weight computes only a non-`VERIFIED` preview (**`UNVERIFIED_UNIT_CONVERSION_FACTOR`**). |
| **D. `TO_TASTE` (`isToTaste = true` / `unit = TO_TASTE`)** | Must **never** receive an invented quantity or fabricated macro estimate. Evaluated deterministically under the Revision 9 `TO_TASTE` Materiality Rule: `(1)` `VERIFIED` strictly zero-macro ingredient (`0` impact) does not block `VERIFIED`; `(2)` missing/unverified ingredient nutrition stays `UNVERIFIED` (**`UNMEASURED_TO_TASTE_UNBOUNDED_NUTRITION`**); `(3)` non-zero verified nutrition stays `UNVERIFIED` (**`UNMEASURED_TO_TASTE_MATERIALITY_UNAPPROVED`**) unless measured or covered by owner decision **`DEC-TO-TASTE-01`**. |
| **E. State Conversion (`RAW`, `DRY`, `SOAKED`, `BOILED`, `COOKED`, `ROASTED`, `SAUTEED`, `PREPARED`)** | Converting between `MealIngredient.measurementState` and `Ingredient.nutritionBasisState` requires an exact **verified** `IngredientYieldFactor` row (`(ingredientId, fromState, toState)`, `yieldFactor > 0`, `fromState <> toState`, `status = VERIFIED`). **Never assume `1.0` or substitute another state's yield factor** when missing/unverified — return **`MISSING_OR_UNVERIFIED_YIELD_FACTOR`**. |
| **F. Verification Governance (`Meal.nutritionStatus`)** | A `Meal` must **never** transition to `VERIFIED` if any blocking diagnostic holds: `(1)` significant ingredient lacks verified nutrition (`UNVERIFIED_OR_MISSING_INGREDIENT_NUTRITION`), `(2)` required density/`gramsPerPiece` missing (`MISSING_UNIT_CONVERSION_FACTOR`) or non-`VERIFIED` (`UNVERIFIED_UNIT_CONVERSION_FACTOR`), `(3)` required `IngredientYieldFactor` missing or `UNVERIFIED` (`MISSING_OR_UNVERIFIED_YIELD_FACTOR`), or `(4)` `TO_TASTE` has unbounded nutrition (`UNMEASURED_TO_TASTE_UNBOUNDED_NUTRITION`) or unapproved non-zero materiality (`UNMEASURED_TO_TASTE_MATERIALITY_UNAPPROVED`). |

#### Nutrition Safeguard, Session Issuance & Migration Security Scenarios (`N1`–`N27`, Migration #8)
#### Nutrition Safeguard, Session Issuance & Migration Security Scenarios (`N1`–`N30`, Migration #8)
1. **Scenario N1 — Volume Without `densityGramsPerMl`:** `MealIngredient` uses `15 ML` cooking oil (`Ingredient.nutritionBasisState = RAW`, `densityGramsPerMl = NULL`) → calculation rejects `1g = 1mL`, returns `MISSING_UNIT_CONVERSION_FACTOR`, and blocks `VERIFIED` (`Meal.nutritionStatus = UNVERIFIED`). Setting `densityGramsPerMl = 0.9200` with `densitySource` + authorized `verify_ingredient_conversion_factor(...)` (`densityStatus = VERIFIED`) allows `VERIFIED` mass derivation (`13.800 g`).
2. **Scenario N2 — `PIECE` Without `gramsPerPiece`:** Recipe specifies `2 PIECE` paneer/chapati with `gramsPerPiece = NULL` → returns `MISSING_UNIT_CONVERSION_FACTOR` and keeps `Meal` `UNVERIFIED` until positive `gramsPerPiece` (`> 0`), recorded `gramsPerPieceSource`, and authorized `gramsPerPieceStatus = VERIFIED` are stored.
3. **Scenario N3 — Missing or Unverified State `IngredientYieldFactor`:** Recipe specifies `120 GRAM` `BOILED` chickpeas while nutrition is stored as `DRY`, with no `(chickpeas, DRY, BOILED)` row (or row has `status = UNVERIFIED`) → refuses `1.0` fallback, returns `MISSING_OR_UNVERIFIED_YIELD_FACTOR`, and enforces `Meal.nutritionStatus = UNVERIFIED`.
4. **Scenario N4 — Deterministic `TO_TASTE` Cases:** Verified zero-macro salt/water (`caloriesPer100 = 0`, all macros `= 0`) allows `VERIFIED`; unverified `TO_TASTE` returns `UNMEASURED_TO_TASTE_UNBOUNDED_NUTRITION` (`Meal = UNVERIFIED`); verified non-zero `TO_TASTE` oil/lemon/cheese returns `UNMEASURED_TO_TASTE_MATERIALITY_UNAPPROVED` (`Meal = UNVERIFIED`) pending `DEC-TO-TASTE-01`.
5. **Scenario N5 — Value/Source Edit Auto-Reset to `UNVERIFIED`, Anti-Bypass & Meal Invalidation:**
   - Recipe uses `15 ML` oil (`Ingredient.densityGramsPerMl = 0.9200`, `densityStatus = VERIFIED`) and linked `Meal.nutritionStatus = VERIFIED`.
   - When an ordinary edit or SQL update alters `densityGramsPerMl` (`0.9150`) or `densitySource` — **even if the caller attempts to preserve `'VERIFIED'`** — the application edit handler rejects/strips status columns, column-level privileges bar status updates from `maushuu_app_runtime`, and `trg_ingredient_conversion_guard` (`BEFORE UPDATE`) forces `densityStatus = UNVERIFIED` while `trg_ingredient_conversion_invalidate_meals` (`AFTER UPDATE`) sets every linked `Meal.nutritionStatus = NEEDS_RECALCULATION` inside the exact same transaction.
   - Same holds for `gramsPerPiece`/`gramsPerPieceSource` → `gramsPerPieceStatus = UNVERIFIED` + `Meal.nutritionStatus = NEEDS_RECALCULATION`. Attempting DB insert/update with `densityStatus = VERIFIED` while `densityGramsPerMl IS NULL` or `densitySource` is blank fails `SQLSTATE 23514` (`Ingredient_density_verified_requires_value`). Also, a `PROVISIONAL` preview factor (`densityStatus = PROVISIONAL`) computes only a `PROVISIONAL` preview and emits `UNVERIFIED_UNIT_CONVERSION_FACTOR` blocking `Meal.nutritionStatus = VERIFIED`.
6. **Scenario N6 — Authorized Verification (`UNVERIFIED → VERIFIED`), `AuditLog` Actor Attribution & Meal Invalidation Lifecycle:**
   - Starting from `densityStatus = UNVERIFIED` (positive `densityGramsPerMl`, non-empty `densitySource`) and a linked `Meal` holding an older calculation, an authorized `ADMIN` (`MANAGE:kitchen.bom_ingredients` — sole role granted this permission in [`prisma/seed.ts`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/seed.ts)) with an active, non-revoked, unexpired `UserSession` (`User.status = 'ACTIVE'`, unlocked, `mustChangePassword = false`) invokes `verify_ingredient_conversion_factor(ingredientId, 'DENSITY', expectedValue, expectedSource, rawSessionToken, ipAddress)` (passing the original opaque token, never a stored hash).
   - Inside one transaction: live `UserSession` + `User` + `MANAGE:kitchen.bom_ingredients` RBAC are verified in PostgreSQL, `Ingredient` is locked `FOR UPDATE`, positive unchanged value/source are confirmed, `densityStatus` updates to `VERIFIED`, `AuditLog` records `actorId = v_actor_id`, `actorType = 'STAFF'`, `action = 'INGREDIENT_DENSITY_VERIFIED'`, `entityType = 'Ingredient'`, `entityId`, `oldValue`, `newValue`, `ipAddress`, AND `trg_ingredient_conversion_invalidate_meals` updates every linked `Meal.nutritionStatus` to **`NEEDS_RECALCULATION`**.
   - Linked meals remain `NEEDS_RECALCULATION` until explicitly recalculated with the verified factor (recalculation never auto-sets `Meal.nutritionStatus = VERIFIED`), and only after zero blocking diagnostics may an authorized nutritionist/admin explicitly sign off `Meal.nutritionStatus = VERIFIED` (recording `Meal.nutritionVerifiedById`, `Meal.nutritionVerifiedAt`, and `AuditLog`).
7. **Scenario N7 — Direct SQL Promotion Attempt Blocked (`SQLSTATE 42501`):**
   - Ordinary SQL running under `maushuu_app_runtime` executing `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED' WHERE "id" = ...` (or `INSERT ... ('VERIFIED')`, or `SET ROLE maushuu_conversion_verifier`) fails immediately with **`SQLSTATE 42501`** via column-level privilege revocation (`REVOKE UPDATE ("densityStatus", "gramsPerPieceStatus")`) and `trg_ingredient_conversion_guard` (`CURRENT_USER <> 'maushuu_conversion_verifier'`). Status remains `UNVERIFIED` and zero `AuditLog` verification entry is created.
8. **Scenario N8 — Verified Seed RBAC Authorization Matrix, Revoked/Expired Sessions & Account Restrictions (`SQLSTATE 42501`):**
   - Verified directly against [`prisma/seed.ts`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/seed.ts) (`ROLE_PERMISSION_MAP`, lines 160–301):
     - **`CUSTOMER`:** Has **0** `kitchen.bom_ingredients` permissions → fails with `SQLSTATE 42501` (`CONVERSION_VERIFICATION_FORBIDDEN`).
     - **`KITCHEN`** (`CREATE`, `READ`, `UPDATE` on `kitchen.bom_ingredients` only — **no `MANAGE`**) and **`MANAGER`** (`READ`, `UPDATE` only — **no `MANAGE`**): fail with `SQLSTATE 42501` (`CONVERSION_VERIFICATION_FORBIDDEN`). *(Unlike `DELIVERY` and `CUSTOMER_SUPPORT`, `KITCHEN` and `MANAGER` can edit ingredients, so RBAC differentiation inside PostgreSQL is mandatory.)*
     - **Authorized `ADMIN`:** Sole seeded role holding `MANAGE:kitchen.bom_ingredients` → verification succeeds, promotes status, writes `AuditLog`, and invalidates meals.
     - **Revoked Session (`revokedAt IS NOT NULL`):** Fails with `SQLSTATE 42501` (`UNAUTHENTICATED_SESSION`).
     - **Expired Session (`expiresAt <= NOW()` sliding OR `absoluteExpiresAt <= NOW()` absolute):** Fails with `SQLSTATE 42501` (`UNAUTHENTICATED_SESSION`).
     - **Restricted Account (`User.status` in `SUSPENDED` / `INACTIVE` / `PENDING_ACTIVATION`, `lockedUntil > NOW()`, or `mustChangePassword = true`):** Fails with `SQLSTATE 42501` (`UNAUTHENTICATED_SESSION` / `ACCOUNT_RESTRICTED`).
     - **Revoked Permission / Role Removed:** Removing the user's `UserRole(ADMIN)` or deleting `RolePermission(MANAGE:kitchen.bom_ingredients)` causes immediate rejection (`SQLSTATE 42501`, `CONVERSION_VERIFICATION_FORBIDDEN`) without relying on stale JWT/client claims.
9. **Scenario N9 — Concurrent Value/Source Modification During Verification Rejected (`SQLSTATE 40001`):**
   - If another transaction edits `densityGramsPerMl`/`densitySource` (or `gramsPerPiece`/`gramsPerPieceSource`) before `verify_ingredient_conversion_factor(...)` acquires `FOR UPDATE`, the `IS DISTINCT FROM` check against `p_expected_value`/`p_expected_source` aborts with **`SQLSTATE 40001`** (`CONVERSION_FACTOR_CHANGED_CONCURRENTLY`), preventing accidental verification of unreviewed changes.
10. **Scenarios `N10`–`N17` — Database Impersonation, Session Hash Protection & Role-Isolation Tests:**
   - Full **Setup / Execution Identity / Expected Result / Cleanup** protocols are specified in [`Final Technical Review – Revision 12`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-12): **`N10`** (`SELECT UserSession.tokenHash` denied `42501`), **`N11`** (direct `densityStatus` promotion denied `42501`), **`N12`** (direct `gramsPerPieceStatus` promotion denied `42501`), **`N13`** (invalid/fabricated raw token rejected `42501`), **`N14`** (valid authorized raw token succeeds + real `AuditLog.actorId`), **`N15`** (revoked/expired raw token rejected `42501`), **`N16`** (`SET ROLE maushuu_conversion_verifier` / impersonation rejected `42501`), and **`N17`** (writable session GUC / spoofed `actorId` ignored/blocked `42501`).
11. **Scenarios `N18`–`N30` — Isolated Session Issuance, `mustChangePassword` Consistency, Migration Role Switching, Final Privilege Reconciliation & Ownership Transfer Verification:**
   - Full **Setup / Execution Identity / Expected Result / Cleanup** protocols are specified in [`Final Technical Review – Revision 13`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-13), [`Final Technical Review – Revision 14`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-14), [`Final Technical Review – Revision 15`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-15), [`Final Technical Review – Revision 16 – Final PostgreSQL Security and Verification Corrections`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-16--final-postgresql-security-and-verification-corrections), [`Final Technical Review – Revision 17 – PostgreSQL PUBLIC ACL, Table-Existence & Column REFERENCES Verification Corrections`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-17--postgresql-public-acl-table-existence--column-references-verification-corrections), and [`Final Technical Review – Revision 18 – Migration #8 SQL Fixes, Type-Only Function Identity & Global/Schema Default-ACL Corrections`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-18--migration-8-sql-fixes-type-only-function-identity--globalschema-default-acl-corrections): **`N18`**–**`N23`** (isolated session issuance + raw token/hash non-exposure), **`N24`** (full staging Prisma 7 `migrate deploy` with Phase 1 `_prisma_migrations` ownership pre-transfer + `BEGIN; SET LOCAL ROLE ...; COMMIT;` + rollback), **`N25`** (`<app_login_role>` isolation), **`N26`** (5-part `<auth_login_role>` session revocation + isolation test), **`N27`** (`mustChangePassword = true` restricted flow), **`N28`** *(updated Revision 18)* (`V5-EXIST-Rev17` + `V5B-Rev18` 14-col `"User"` breakdown, `REFERENCES`, runtime & auth issuer bounds, valid `NULLIF(...)`, & `DEC-AUTH-REG-01`), **`N29`** *(updated Revision 18)* (Phase 1 `_prisma_migrations` pre-transfer → 3-phase `ALTER FUNCTION ... OWNER TO` → `V8A-Rev18`/`V8B-Rev18` named+type signatures, `pg_proc.proowner`, global/schema `pg_default_acl`), and **`N30`** *(updated Revision 18)* (`V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev18`, `V5C-Rev18`, `V8A-Rev18`, `V8B-Rev18`).

---

## Final Technical Review – Revision 9

This final revision applies **only** the three remaining technical corrections requested after Revision 8, preserving Wave B Migration Sequence `#8`–`#14` and all five previously locked Business Decisions:

### 1. INR-Only Payment Currency Validation (`Payment.currency`, Migration #12)

- **Schema & Database Constraint:**
  - `Payment.currency` remains `String @default("INR") @db.VarChar(3)` (`VARCHAR(3) NOT NULL DEFAULT 'INR'`).
  - Replace the Revision 8 format-only constraint with an exact supported-currency constraint for the initial launch:
    ```sql
    ALTER TABLE "Payment"
      ADD CONSTRAINT "Payment_currency_supported_inr"
      CHECK ("currency" = 'INR');
    ```
  - **Why:** A regex format check only verifies three uppercase ASCII letters and would allow unsupported currencies (`'USD'`, `'EUR'`, `'GBP'`) to be inserted into PostgreSQL. Since Maushuu launches strictly in Indian Rupees (`'INR'`), enforcing `"currency" = 'INR'` at the database layer blocks unsupported currencies even on direct SQL writes while preserving uppercase 3-letter ISO 4217 representation.
- **Gateway Normalization, Strict Comparison & Non-INR Rejection:**
  - Application webhook/callback validation normalizes incoming gateway currency via `UPPER(TRIM(payload.currency))` and compares it strictly (`===`) against stored `Payment.currency` (`'INR'`).
  - A non-INR payment event (`'USD'`, `'EUR'`, missing/empty currency, etc.) **must never be accepted as a successful payment**. In `tx_process`, any currency mismatch rolls back the payment mutation immediately, leaves `Payment.status` untouched, and transitions `PaymentWebhookEvent` via `tx_fail` to **terminal `FAILED`** (`failureCode = 'CURRENCY_MISMATCH'` / `'MISSING_OR_MISMATCHED_CURRENCY'`, `nextRetryAt = NULL`, non-retryable) plus an immediate **Admin/Finance Alert**.
- **`Refund` Inheritance & Future Multi-Currency Path:**
  - `Refund` continues to **inherit `'INR'` strictly from its original `Payment.currency` via `Refund.paymentId`**. Zero FX conversion logic or separate mutable refund currency column is introduced.
  - Supporting additional currencies after launch requires a **deliberate future schema migration** updating `Payment_currency_supported_inr` paired with formal **business-policy approval** (gateway settlement rules, FX/reporting policy, and invoice/refund currency rules).
- **Scenario W12 — Non-INR Payment Webhook Rejected:**
  - Order `Payment` is stored with `currency = 'INR'`, `amount = 4999.00`. Gateway delivers a captured webhook carrying `"currency": "USD"`. `tx_process` normalizes `"USD" !== "INR"`, aborts before modifying `Payment.status` or `Order.status`, marks `PaymentWebhookEvent.status = FAILED` (`nextRetryAt = NULL`, `CURRENCY_MISMATCH`), and triggers an Admin/Finance alert. Direct SQL attempting `INSERT INTO "Payment" (..., "currency") VALUES (..., 'USD')` fails `SQLSTATE 23514` (`Payment_currency_supported_inr`).

---

### 2. Density & Piece-Weight Verification Provenance (`Ingredient`, Migration #8)

- **Schema Additions on `Ingredient` (Reusing Existing `NutritionVerificationStatus`):**
  - Rather than introducing a redundant second verification status enum, Migration #8 reuses existing `NutritionVerificationStatus` (`UNVERIFIED`, `PROVISIONAL`, `VERIFIED`, `NEEDS_RECALCULATION`) for conversion calibration statuses (restricting `densityStatus` and `gramsPerPieceStatus` via `CHECK` constraints to `UNVERIFIED`, `PROVISIONAL`, or `VERIFIED`, while reserving `NEEDS_RECALCULATION` for derived `Meal.nutritionStatus` invalidation):
    ```prisma
    model Ingredient {
      // ... existing nutritionBasisState, nutritionStatus, nutritionSource ...
      densityGramsPerMl    Decimal?                    @db.Decimal(6, 4)
      densitySource        String?
      densityStatus        NutritionVerificationStatus @default(UNVERIFIED)
      gramsPerPiece        Decimal?                    @db.Decimal(8, 2)
      gramsPerPieceSource  String?
      gramsPerPieceStatus  NutritionVerificationStatus @default(UNVERIFIED)
    }
    ```
  - **PostgreSQL `CHECK` Constraints Enforcing Provenance:**
    ```sql
    ALTER TABLE "Ingredient"
      ADD CONSTRAINT "Ingredient_density_positive"
      CHECK ("densityGramsPerMl" IS NULL OR "densityGramsPerMl" > 0);

    ALTER TABLE "Ingredient"
      ADD CONSTRAINT "Ingredient_density_verified_requires_value"
      CHECK (
        ("densityStatus" <> 'NEEDS_RECALCULATION')
        AND ("densityStatus" <> 'VERIFIED'
             OR ("densityGramsPerMl" IS NOT NULL
                 AND "densityGramsPerMl" > 0
                 AND NULLIF(BTRIM("densitySource"), '') IS NOT NULL))
      );

    ALTER TABLE "Ingredient"
      ADD CONSTRAINT "Ingredient_grams_per_piece_positive"
      CHECK ("gramsPerPiece" IS NULL OR "gramsPerPiece" > 0);

    ALTER TABLE "Ingredient"
      ADD CONSTRAINT "Ingredient_grams_per_piece_verified_requires_value"
      CHECK (
        ("gramsPerPieceStatus" <> 'NEEDS_RECALCULATION')
        AND ("gramsPerPieceStatus" <> 'VERIFIED'
             OR ("gramsPerPiece" IS NOT NULL
                 AND "gramsPerPiece" > 0
                 AND NULLIF(BTRIM("gramsPerPieceSource"), '') IS NOT NULL))
      );
    ```
- **Six Mandatory Conversion Provenance Rules (A–F):**
  - **Rule A (Density Required for `VERIFIED`):** Missing, `<= 0`, or sourceless `densityGramsPerMl` cannot carry `densityStatus = VERIFIED` (`Ingredient_density_verified_requires_value`).
  - **Rule B (Piece Weight Required for `VERIFIED`):** Missing, `<= 0`, or sourceless `gramsPerPiece` cannot carry `gramsPerPieceStatus = VERIFIED` (`Ingredient_grams_per_piece_verified_requires_value`).
  - **Rule C (`VERIFIED` Meal Contribution Gate):** A density or piece-weight factor contributes to a **`VERIFIED`** `Meal` nutrition calculation **only** when: `(1)` positive value is present (`> 0`), `(2)` `densitySource` / `gramsPerPieceSource` is recorded (citation or internal kitchen calibration log), **and** `(3)` `densityStatus` / `gramsPerPieceStatus` equals `VERIFIED`.
  - **Rule D (`PROVISIONAL` / `UNVERIFIED` Isolation):** `PROVISIONAL` or `UNVERIFIED` conversion factors may **only** produce calculation previews explicitly labeled **`PROVISIONAL`** or **`UNVERIFIED`** (emitting **`UNVERIFIED_UNIT_CONVERSION_FACTOR`**) and **must never** be promoted to `Meal.nutritionStatus = VERIFIED`.
  - **Rule E (Automatic Status Reset & Bidirectional Meal Invalidation — Updated in Revisions 10–11):** Any update to `densityGramsPerMl` or `densitySource` automatically resets `densityStatus = UNVERIFIED` (and any update to `gramsPerPiece` or `gramsPerPieceSource` resets `gramsPerPieceStatus = UNVERIFIED`) AND marks every linked `Meal.nutritionStatus` row as **`NEEDS_RECALCULATION`** within the same database transaction. Moreover, **any change to `densityStatus` or `gramsPerPieceStatus` in either direction** (including `UNVERIFIED → VERIFIED` and `PROVISIONAL → VERIFIED`) invalidates all linked `Meal.nutritionStatus` rows to **`NEEDS_RECALCULATION`** in the same transaction, and direct SQL/app promotion to `VERIFIED` outside `verify_ingredient_conversion_factor(...)` is blocked at the PostgreSQL boundary (`trg_ingredient_conversion_guard`, `trg_ingredient_conversion_invalidate_meals`; full specification in [`Final Technical Review – Revision 10`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-10) and [`Final Technical Review – Revision 11`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-11)).
  - **Rule F (Strict Zero-Invention Policy):** Neither schema seeds nor application calculators may ever invent default densities (e.g., `1g = 1mL`), piece weights, kitchen calibration measurements, or bibliographic sources.

---

### 3. Deterministic `TO_TASTE` Materiality Rule (`MealIngredient`, Migration #8 & Decision `DEC-TO-TASTE-01`)

To make `TO_TASTE` evaluation completely deterministic and auditable without inventing arbitrary numeric calorie or gram cutoffs:

1. **Zero Fabricated Mass or Macros:** Any `MealIngredient` with `isToTaste = true` or `unit = TO_TASTE` **never** receives an invented weight, volume, or estimated nutrient figure in calculations.
2. **Three-Branch Deterministic Classification:**
   - **Branch 1 — Provably Zero-Macro (`VERIFIED` `0` across all nutrients):**
     If `Ingredient.nutritionStatus = VERIFIED` AND `caloriesPer100 = 0` AND `proteinPer100 = 0` AND `carbsPer100 = 0` AND `fatPer100 = 0` AND `fibrePer100 = 0` (e.g., plain water, pure table salt), total macro contribution is mathematically `0` regardless of quantity (`>= 0`). This ingredient does **not** block `Meal.nutritionStatus = VERIFIED`, while its `isToTaste = true` provenance remains logged in the calculation trace.
   - **Branch 2 — Missing or Unverified Ingredient Nutrition:**
     If `Ingredient.nutritionStatus <> VERIFIED` or any required per-100g macro field is `NULL`, the unmeasured ingredient's nutritional impact is **unbounded**. `Meal.nutritionStatus` **must remain `UNVERIFIED`** with diagnostic code **`UNMEASURED_TO_TASTE_UNBOUNDED_NUTRITION`**.
   - **Branch 3 — Verified Non-Zero Macros (`caloriesPer100 > 0` or any macro `> 0`, e.g., oil, ghee, butter, sugar, jaggery, lemon juice, cheese):**
     An unmeasured ingredient with positive energy/macro density **must never be assumed negligible without evidence**. Therefore, `Meal.nutritionStatus` **must remain `UNVERIFIED`** with diagnostic code **`UNMEASURED_TO_TASTE_MATERIALITY_UNAPPROVED`**.
3. **Explicit Business-Owner Policy Decision Flagged — `DEC-TO-TASTE-01` (Zero Invented Numeric Thresholds):**
   - Resolving Branch 3 so such meals can achieve `VERIFIED` requires an explicit **business-owner + nutritionist decision (`DEC-TO-TASTE-01`)**:
     - **Option A (Strict Weighed-Quantity Rule — Active Default Until Decided):** Replace `TO_TASTE` on non-zero-macro ingredients with a kitchen-measured quantity (`GRAM`, or `ML`/`PIECE` with `VERIFIED` conversion provenance) before `Meal.nutritionStatus` can be signed off as `VERIFIED`.
     - **Option B (Approved Written Materiality Policy):** Business owner & nutritionist formally approve a written materiality standard (defining exact permitted ingredients/cutoffs and standardized culinary portion caps) prior to implementing any numeric exemption rule in application code.
   - *No numeric threshold is assumed or invented in this specification.*

---

## Final Technical Review – Revision 10

This revision applies **only** the conversion-factor verification invalidation corrections for `Ingredient.densityGramsPerMl` and `Ingredient.gramsPerPiece`, preserving all other Revision 9 decisions (including `Payment_currency_supported_inr`, density/piece provenance columns, deterministic `TO_TASTE` materiality rules / `DEC-TO-TASTE-01`) and Wave B Migration Sequence `#8`–`#14`:

### 1. Conversion Value or Source Edit → Mandatory Reset to `UNVERIFIED` + Meal Invalidation (Same Transaction)

Whenever `Ingredient.densityGramsPerMl` or `Ingredient.densitySource` changes (`IS DISTINCT FROM`):
1. `Ingredient.densityStatus` **must reset atomically to `UNVERIFIED`** (`NEW."densityStatus" := 'UNVERIFIED'`).
2. Every linked `Meal.nutritionStatus` row (resolved via `MealIngredient.ingredientId`) **must be marked `NEEDS_RECALCULATION`**.
3. Both mutations commit or roll back **inside the exact same PostgreSQL transaction**.

Symmetrically, whenever `Ingredient.gramsPerPiece` or `Ingredient.gramsPerPieceSource` changes (`IS DISTINCT FROM`):
1. `Ingredient.gramsPerPieceStatus` **must reset atomically to `UNVERIFIED`** (`NEW."gramsPerPieceStatus" := 'UNVERIFIED'`).
2. Every linked `Meal.nutritionStatus` row **must be marked `NEEDS_RECALCULATION`**.
3. Both mutations execute **inside the same database transaction**.

---

### 2. Bidirectional Status-Change Meal Invalidation

Whenever `Ingredient.densityStatus` or `Ingredient.gramsPerPieceStatus` changes **in either direction**:
- **Covered Transitions:** `UNVERIFIED → VERIFIED`, `PROVISIONAL → VERIFIED`, `UNVERIFIED → PROVISIONAL`, `PROVISIONAL → UNVERIFIED`, `VERIFIED → PROVISIONAL`, and `VERIFIED → UNVERIFIED`.
- **Mandatory Effect:** All affected `Meal.nutritionStatus` rows are invalidated to **`NEEDS_RECALCULATION`** inside the same database transaction.
- **Why Bidirectional:** A meal previously calculated under `UNVERIFIED` or `PROVISIONAL` inputs (or holding any earlier stored macros) must **never** continue being treated as current after the factor transitions to `VERIFIED`; recalculation and explicit meal verification sign-off remain mandatory before `Meal.nutritionStatus` can be treated as `VERIFIED`.

---

### 3. Explicit Re-Verification Workflow & Actor Auditability

Returning `densityStatus` or `gramsPerPieceStatus` to `VERIFIED` (and subsequently returning affected meals to `VERIFIED`) requires an explicit multi-step workflow:

1. **Dedicated Conversion-Factor Verification Action (No Value/Source Mutation Allowed):**
   - Invoked via a dedicated RBAC-authorized verification service/action calling PostgreSQL **`verify_ingredient_conversion_factor(...)`** *(see [`Final Technical Review – Revision 11`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-11) for the complete database-enforced privilege boundary replacing the earlier Revision 10 trigger)*, separate from ordinary ingredient edit endpoints.
   - Preconditions enforced inside a single transaction locking the `Ingredient` row `FOR UPDATE`:
     - Requested conversion value is strictly positive (`> 0`).
     - Recorded source (`densitySource` / `gramsPerPieceSource`) is non-empty (`NULLIF(BTRIM(...), '') IS NOT NULL`).
     - Value and source match the existing committed row verbatim (if changed concurrently or via ordinary update, `verify_ingredient_conversion_factor(...)` aborts with `40001` and `trg_ingredient_conversion_guard` forces `UNVERIFIED`).
   - Updates `densityStatus = VERIFIED` (or `gramsPerPieceStatus = VERIFIED`).
   - Records verification actor and action in existing **`AuditLog`** (`actorId`, `actorType`, `action` = `'INGREDIENT_DENSITY_VERIFIED'` or `'INGREDIENT_GRAMS_PER_PIECE_VERIFIED'`, `entityType = 'Ingredient'`, `entityId`, `oldValue`, `newValue`, `ipAddress`, `createdAt`) — using existing `AuditLog` without adding redundant schema tables or columns.
   - Inside that same transaction, `trg_ingredient_conversion_invalidate_meals` marks every linked `Meal.nutritionStatus = NEEDS_RECALCULATION`.
2. **Post-Verification Meal Recalculation:**
   - Recalculate all linked meals using the newly verified factor. Recalculation **never** auto-sets `Meal.nutritionStatus = VERIFIED`.
3. **Explicit Meal Sign-Off:**
   - Only after recalculation completes with zero blocking diagnostics (`MISSING_UNIT_CONVERSION_FACTOR`, `UNVERIFIED_UNIT_CONVERSION_FACTOR`, `MISSING_OR_UNVERIFIED_YIELD_FACTOR`, `UNVERIFIED_OR_MISSING_INGREDIENT_NUTRITION`, `UNMEASURED_TO_TASTE_*`) may an authorized nutritionist/admin explicitly sign off `Meal.nutritionStatus = VERIFIED` (recording existing `Meal.nutritionVerifiedById`, `Meal.nutritionVerifiedAt`, and `AuditLog`).

---

### 4. Anti-Bypass Safeguards (Application Layer + Revision 11 Database Authorization Boundary)

- **Application Service Separation *(Cannot Prevent Direct SQL Bypass Alone — Enforced at DB Layer in Revision 11)*:**
  - Ordinary ingredient creation sets `densityStatus = UNVERIFIED` and `gramsPerPieceStatus = UNVERIFIED`.
  - Ordinary ingredient update endpoints (`updateIngredient`) **strip/reject** `densityStatus` and `gramsPerPieceStatus` fields cleanly; a client cannot modify `densityGramsPerMl`/`densitySource`/`gramsPerPiece`/`gramsPerPieceSource` and simultaneously keep `VERIFIED`.
  - Dedicated verification endpoints call `verify_ingredient_conversion_factor(...)` and refuse any payload attempting to alter the factor value or source.
- **Database Trigger Enforcement *(Superseded in Revision 11 by `trg_ingredient_conversion_guard`, column-level `REVOKE UPDATE`, and `verify_ingredient_conversion_factor` — see Revision 11 DDL below; `trg_ingredient_conversion_invalidate_meals` upgraded to `SECURITY DEFINER`)*:**
  ```sql
  CREATE OR REPLACE FUNCTION fn_ingredient_conversion_reset_status()
  RETURNS TRIGGER AS $$
  BEGIN
    IF (NEW."densityGramsPerMl" IS DISTINCT FROM OLD."densityGramsPerMl")
       OR (NEW."densitySource" IS DISTINCT FROM OLD."densitySource") THEN
      NEW."densityStatus" := 'UNVERIFIED';
    END IF;

    IF (NEW."gramsPerPiece" IS DISTINCT FROM OLD."gramsPerPiece")
       OR (NEW."gramsPerPieceSource" IS DISTINCT FROM OLD."gramsPerPieceSource") THEN
      NEW."gramsPerPieceStatus" := 'UNVERIFIED';
    END IF;

    RETURN NEW;
  END;
  $$ LANGUAGE plpgsql;

  CREATE TRIGGER "trg_ingredient_conversion_reset_status"
    BEFORE UPDATE ON "Ingredient"
    FOR EACH ROW
    EXECUTE FUNCTION fn_ingredient_conversion_reset_status();

  CREATE OR REPLACE FUNCTION fn_ingredient_conversion_invalidate_meals()
  RETURNS TRIGGER AS $$
  BEGIN
    IF (NEW."densityGramsPerMl" IS DISTINCT FROM OLD."densityGramsPerMl")
       OR (NEW."densitySource" IS DISTINCT FROM OLD."densitySource")
       OR (NEW."densityStatus" IS DISTINCT FROM OLD."densityStatus")
       OR (NEW."gramsPerPiece" IS DISTINCT FROM OLD."gramsPerPiece")
       OR (NEW."gramsPerPieceSource" IS DISTINCT FROM OLD."gramsPerPieceSource")
       OR (NEW."gramsPerPieceStatus" IS DISTINCT FROM OLD."gramsPerPieceStatus") THEN
      UPDATE "Meal" m
      SET "nutritionStatus" = 'NEEDS_RECALCULATION',
          "updatedAt" = NOW()
      FROM "MealIngredient" mi
      WHERE mi."mealId" = m."id"
        AND mi."ingredientId" = NEW."id";
    END IF;

    RETURN NULL;
  END;
  $$ LANGUAGE plpgsql;

  CREATE TRIGGER "trg_ingredient_conversion_invalidate_meals"
    AFTER UPDATE OF
      "densityGramsPerMl",
      "densitySource",
      "densityStatus",
      "gramsPerPiece",
      "gramsPerPieceSource",
      "gramsPerPieceStatus"
    ON "Ingredient"
    FOR EACH ROW
    EXECUTE FUNCTION fn_ingredient_conversion_invalidate_meals();
  ```
- **Schema & Policy Constraints Preserved:**
  - Reuses existing `NutritionVerificationStatus` enum (`UNVERIFIED`, `PROVISIONAL`, `VERIFIED`, `NEEDS_RECALCULATION`), keeping `Ingredient_density_verified_requires_value` and `Ingredient_grams_per_piece_verified_requires_value` active (`densityStatus`/`gramsPerPieceStatus <> 'NEEDS_RECALCULATION'`).
  - Zero fabricated calibration measurements, densities, piece weights, or citations are introduced anywhere.
- **Validation Coverage:** Enforced end-to-end by updated **`Scenario N5`** and new **`Scenario N6`** above.

---

## Final Technical Review – Revision 11

> **[SUPERSEDED IN PART BY REVISION 12]:** Revision 11's `p_session_token_hash` function parameter, optional framing of `"UserSession"."tokenHash"` read revocation, and partial role grants are **superseded** by [`Final Technical Review – Revision 12`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-12). In Revision 12, `maushuu_app_runtime` is **strictly prohibited** from reading `"UserSession"."tokenHash"`, and `verify_ingredient_conversion_factor` + `authenticate_user_session` accept the **raw opaque session token** (`p_raw_session_token`) and compute SHA-256 internally inside `SECURITY DEFINER`.

This revision closes the remaining direct-SQL authorization gap in Revision 10 while preserving **all** Revision 9–10 decisions (`Payment_currency_supported_inr`, density/piece provenance, bidirectional meal invalidation, `DEC-TO-TASTE-01`, all five locked Business Decisions, and Migration Sequence `#8`–`#14`).

### 1. Security Gap Closed From Revision 10

Revision 10 ensured that changing `densityGramsPerMl`, `densitySource`, `gramsPerPiece`, or `gramsPerPieceSource` resets status to `UNVERIFIED`, and that status changes invalidate linked meals. However, direct SQL running on a standard read/write database connection could still independently execute:

```sql
UPDATE "Ingredient"
SET "densityStatus" = 'VERIFIED'
WHERE "id" = '...';
```

whenever `densityGramsPerMl > 0` and `densitySource` were already present — firing meal invalidation without proving the promotion came from an authorized RBAC verification action or recording an actor in `AuditLog`. **Application-layer separation alone cannot prevent direct SQL bypass.** Revision 11 establishes a PostgreSQL-enforced authorization boundary.

---

### 2. Three-Role PostgreSQL Privilege Boundary & Trusted Operation Identification

To prevent ordinary `UPDATE` statements and unauthorized SQL callers from promoting `densityStatus` or `gramsPerPieceStatus` to `VERIFIED` — without relying on a client-supplied `actorId` or freely writable session GUC variables (`SET LOCAL` / `current_setting`) — Migration #8 and runtime DB configuration separate privileges across three PostgreSQL roles:

| PostgreSQL Role | Type & Membership | Exact Privileges & Trust Role |
|---|---|---|
| **`maushuu_migration_owner`** | Schema/table/trigger owner (used **only** for migrations; **never** used by the web runtime) | Owns tables and `fn_ingredient_conversion_guard` / `fn_ingredient_conversion_invalidate_meals`. Not granted to runtime connections. |
| **`maushuu_app_runtime`** | Least-privilege runtime role used by Next.js/Prisma `DATABASE_URL` (non-superuser, non-owner, **NOT** a member of `maushuu_conversion_verifier`) | `SELECT, INSERT, DELETE` on `"Ingredient"`, column-restricted **`UPDATE` on `"Ingredient"` excluding `"densityStatus"` and `"gramsPerPieceStatus"`**, `EXECUTE` on `verify_ingredient_conversion_factor(...)`. Cannot `SET ROLE maushuu_conversion_verifier` (`42501`), cannot `ALTER`/`DROP` triggers or functions, and cannot directly `UPDATE` protected status columns. |
| **`maushuu_conversion_verifier`** | Dedicated `NOLOGIN` role (not granted to `maushuu_app_runtime`) owning **only** `verify_ingredient_conversion_factor(...)` | Minimal privileges: `SELECT` and column-restricted `UPDATE ("densityStatus", "gramsPerPieceStatus", "updatedAt")` on `"Ingredient"`; `SELECT` on `"User"`, `"UserSession"`, `"UserRole"`, `"Role"`, `"RolePermission"`, `"Permission"`; `INSERT` on `"AuditLog"`. |

- **How PostgreSQL Identifies a Trusted Verification Operation (Anti-Impersonation):**
  1. **Kernel Column Privileges:** `maushuu_app_runtime` does not hold `UPDATE` privilege on `"Ingredient"."densityStatus"` or `"Ingredient"."gramsPerPieceStatus"`; direct `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED'` is rejected by PostgreSQL authorization (`SQLSTATE 42501`) before any row write.
  2. **Non-Spoofable `CURRENT_USER` Guard (`trg_ingredient_conversion_guard`):** A `BEFORE INSERT OR UPDATE` trigger checks PostgreSQL's kernel-managed **`CURRENT_USER`**. Because `verify_ingredient_conversion_factor(...)` is `SECURITY DEFINER` owned by `maushuu_conversion_verifier`, PostgreSQL temporarily switches `CURRENT_USER` to `'maushuu_conversion_verifier'` only inside that controlled function body. Ordinary `INSERT`/`UPDATE` statements run with `CURRENT_USER = 'maushuu_app_runtime'`, which cannot `SET ROLE maushuu_conversion_verifier`, cannot forge `CURRENT_USER`, and does **not** rely on any client-supplied `actorId` or writable session variable.
  3. **Live Session + RBAC Attribution Inside PostgreSQL *(Signature Superseded in Revision 12 — `[SUPERSEDED BY REVISION 12]`)*:** Revision 11 drafted `p_session_token_hash`; **Revision 12 supersedes this** so `verify_ingredient_conversion_factor(...)` accepts **`p_raw_session_token`** (`TEXT`) and computes SHA-256 internally (`encode(sha256(convert_to(p_raw_session_token, 'UTF8')), 'hex')`) against `"UserSession"` (`revokedAt IS NULL`, `expiresAt > NOW()`, `absoluteExpiresAt > NOW()`) joined to `"User"` (`status = 'ACTIVE'`, unlocked, `mustChangePassword = false`), then verifies **`Permission(action = 'MANAGE', resource = 'kitchen.bom_ingredients')`** (seeded in [`prisma/seed.ts`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/seed.ts) via `UserRole` → `Role` → `RolePermission` → `Permission`).

---

### 3. Complete PostgreSQL DDL Specification (Migration #8)

```sql
-- 1. Create controlled verifier role and least-privilege runtime role (idempotent role provisioning)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_conversion_verifier') THEN
    CREATE ROLE maushuu_conversion_verifier NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_app_runtime') THEN
    CREATE ROLE maushuu_app_runtime NOLOGIN NOINHERIT;
  END IF;
END $$;

REVOKE maushuu_conversion_verifier FROM maushuu_app_runtime;
REVOKE ALL ON TABLE "Ingredient" FROM PUBLIC, maushuu_app_runtime, maushuu_conversion_verifier;

-- Runtime app role: full normal Ingredient access EXCEPT UPDATE on protected verification status columns
GRANT SELECT, INSERT, DELETE ON TABLE "Ingredient" TO maushuu_app_runtime;
GRANT UPDATE (
  -- [SUPERSEDED BY REVISION 16: "Ingredient" has no "description" column in prisma/schema.prisma or Section 6.2; removed in Revision 16 Section 2 Step 2E]
  "name", "description", "isActive", "updatedAt",
  "baseUnit", "brandName", "category",
  "caloriesPer100", "proteinPer100", "carbsPer100", "fatPer100", "fibrePer100",
  "nutritionBasisState", "nutritionStatus", "nutritionSource",
  "densityGramsPerMl", "densitySource",
  "gramsPerPiece", "gramsPerPieceSource",
  "expectedWastagePct"
) ON TABLE "Ingredient" TO maushuu_app_runtime;

-- Verifier role: minimal privileges needed only by verify_ingredient_conversion_factor(...)
GRANT SELECT ON TABLE "Ingredient", "User", "UserSession", "UserRole", "Role", "RolePermission", "Permission"
  TO maushuu_conversion_verifier;
GRANT UPDATE ("densityStatus", "gramsPerPieceStatus", "updatedAt")
  ON TABLE "Ingredient" TO maushuu_conversion_verifier;
GRANT INSERT ON TABLE "AuditLog" TO maushuu_conversion_verifier;

-- 2. BEFORE INSERT OR UPDATE guard (replaces Revision 10 fn_ingredient_conversion_reset_status)
CREATE OR REPLACE FUNCTION fn_ingredient_conversion_guard()
RETURNS TRIGGER AS $$
BEGIN
  -- Auto-reset corresponding verification status whenever value or source changes
  IF TG_OP = 'UPDATE' THEN
    IF (NEW."densityGramsPerMl" IS DISTINCT FROM OLD."densityGramsPerMl")
       OR (NEW."densitySource" IS DISTINCT FROM OLD."densitySource") THEN
      NEW."densityStatus" := 'UNVERIFIED';
    END IF;

    IF (NEW."gramsPerPiece" IS DISTINCT FROM OLD."gramsPerPiece")
       OR (NEW."gramsPerPieceSource" IS DISTINCT FROM OLD."gramsPerPieceSource") THEN
      NEW."gramsPerPieceStatus" := 'UNVERIFIED';
    END IF;
  END IF;

  -- Block any unprivileged INSERT or UPDATE promoting/setting VERIFIED outside maushuu_conversion_verifier
  IF TG_OP = 'INSERT' THEN
    IF NEW."densityStatus" = 'VERIFIED' OR NEW."gramsPerPieceStatus" = 'VERIFIED' THEN
      IF CURRENT_USER <> 'maushuu_conversion_verifier' THEN
        RAISE EXCEPTION 'Direct INSERT with VERIFIED conversion status is forbidden; use verify_ingredient_conversion_factor()'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF (NEW."densityStatus" = 'VERIFIED' AND OLD."densityStatus" IS DISTINCT FROM 'VERIFIED')
       OR (NEW."gramsPerPieceStatus" = 'VERIFIED' AND OLD."gramsPerPieceStatus" IS DISTINCT FROM 'VERIFIED') THEN
      IF CURRENT_USER <> 'maushuu_conversion_verifier' THEN
        RAISE EXCEPTION 'Direct promotion of conversion status to VERIFIED is forbidden; use verify_ingredient_conversion_factor()'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "trg_ingredient_conversion_reset_status" ON "Ingredient";
DROP FUNCTION IF EXISTS fn_ingredient_conversion_reset_status();

CREATE TRIGGER "trg_ingredient_conversion_guard"
  BEFORE INSERT OR UPDATE ON "Ingredient"
  FOR EACH ROW
  EXECUTE FUNCTION fn_ingredient_conversion_guard();

-- 3. Preserve AFTER UPDATE bidirectional meal invalidation trigger (SECURITY DEFINER so Meal update always succeeds)
CREATE OR REPLACE FUNCTION fn_ingredient_conversion_invalidate_meals()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (NEW."densityGramsPerMl" IS DISTINCT FROM OLD."densityGramsPerMl")
     OR (NEW."densitySource" IS DISTINCT FROM OLD."densitySource")
     OR (NEW."densityStatus" IS DISTINCT FROM OLD."densityStatus")
     OR (NEW."gramsPerPiece" IS DISTINCT FROM OLD."gramsPerPiece")
     OR (NEW."gramsPerPieceSource" IS DISTINCT FROM OLD."gramsPerPieceSource")
     OR (NEW."gramsPerPieceStatus" IS DISTINCT FROM OLD."gramsPerPieceStatus") THEN
    UPDATE "Meal" m
    SET "nutritionStatus" = 'NEEDS_RECALCULATION',
        "updatedAt" = NOW()
    FROM "MealIngredient" mi
    WHERE mi."mealId" = m."id"
      AND mi."ingredientId" = NEW."id";
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_ingredient_conversion_invalidate_meals"
  AFTER UPDATE OF
    "densityGramsPerMl",
    "densitySource",
    "densityStatus",
    "gramsPerPiece",
    "gramsPerPieceSource",
    "gramsPerPieceStatus"
  ON "Ingredient"
  FOR EACH ROW
  EXECUTE FUNCTION fn_ingredient_conversion_invalidate_meals();

-- 4. [SUPERSEDED BY REVISION 12 — Do NOT deploy p_session_token_hash signature below;
--    use Revision 12 raw-token verify_ingredient_conversion_factor(p_raw_session_token) instead]
CREATE OR REPLACE FUNCTION verify_ingredient_conversion_factor(
  p_ingredient_id      TEXT,
  p_factor_type        TEXT,       -- 'DENSITY' | 'GRAMS_PER_PIECE'
  p_expected_value     NUMERIC,
  p_expected_source    TEXT,
  p_session_token_hash TEXT,
  p_ip_address         TEXT DEFAULT NULL
)
RETURNS "Ingredient"
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id       TEXT;
  v_has_permission BOOLEAN := false;
  v_ingredient     "Ingredient"%ROWTYPE;
  v_updated        "Ingredient"%ROWTYPE;
  v_old_status     "NutritionVerificationStatus";
  v_value          NUMERIC;
  v_source         TEXT;
  v_audit_action   TEXT;
BEGIN
  IF p_factor_type NOT IN ('DENSITY', 'GRAMS_PER_PIECE') THEN
    RAISE EXCEPTION 'INVALID_CONVERSION_FACTOR_TYPE: %', p_factor_type USING ERRCODE = '22023';
  END IF;

  -- Authenticate actor from live UserSession + active User (never trust client-supplied actorId)
  SELECT us."userId"
  INTO v_actor_id
  FROM "UserSession" us
  JOIN "User" u ON u."id" = us."userId"
  WHERE us."tokenHash" = p_session_token_hash
    AND us."revokedAt" IS NULL
    AND us."expiresAt" > NOW()
    AND us."absoluteExpiresAt" > NOW()
    AND u."status" = 'ACTIVE'
  LIMIT 1;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED_SESSION: Valid active session required to verify conversion factors'
      USING ERRCODE = '42501';
  END IF;

  -- Enforce seeded RBAC permission (MANAGE:kitchen.bom_ingredients)
  SELECT EXISTS (
    SELECT 1
    FROM "UserRole" ur
    JOIN "RolePermission" rp ON rp."roleId" = ur."roleId"
    JOIN "Permission" p ON p."id" = rp."permissionId"
    WHERE ur."userId" = v_actor_id
      AND p."action" = 'MANAGE'
      AND p."resource" = 'kitchen.bom_ingredients'
  ) INTO v_has_permission;

  IF NOT v_has_permission THEN
    RAISE EXCEPTION 'CONVERSION_VERIFICATION_FORBIDDEN: Actor % lacks MANAGE:kitchen.bom_ingredients', v_actor_id
      USING ERRCODE = '42501';
  END IF;

  -- Lock Ingredient row FOR UPDATE before checking value/source/status
  SELECT *
  INTO v_ingredient
  FROM "Ingredient"
  WHERE "id" = p_ingredient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INGREDIENT_NOT_FOUND: %', p_ingredient_id USING ERRCODE = 'P0002';
  END IF;

  IF p_factor_type = 'DENSITY' THEN
    v_value        := v_ingredient."densityGramsPerMl";
    v_source       := v_ingredient."densitySource";
    v_old_status   := v_ingredient."densityStatus";
    v_audit_action := 'INGREDIENT_DENSITY_VERIFIED';
  ELSE
    v_value        := v_ingredient."gramsPerPiece";
    v_source       := v_ingredient."gramsPerPieceSource";
    v_old_status   := v_ingredient."gramsPerPieceStatus";
    v_audit_action := 'INGREDIENT_GRAMS_PER_PIECE_VERIFIED';
  END IF;

  IF v_value IS NULL OR v_value <= 0 THEN
    RAISE EXCEPTION 'INVALID_CONVERSION_VALUE: Positive value required before verification' USING ERRCODE = '22023';
  END IF;

  IF NULLIF(BTRIM(v_source), '') IS NULL THEN
    RAISE EXCEPTION 'MISSING_CONVERSION_SOURCE: Non-empty source required before verification' USING ERRCODE = '22023';
  END IF;

  -- Confirm value and source did not change concurrently before verification lock
  IF (v_value IS DISTINCT FROM p_expected_value) OR (v_source IS DISTINCT FROM p_expected_source) THEN
    RAISE EXCEPTION 'CONVERSION_FACTOR_CHANGED_CONCURRENTLY: Re-review updated value/source before verifying'
      USING ERRCODE = '40001';
  END IF;

  IF v_old_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'CONVERSION_FACTOR_ALREADY_VERIFIED' USING ERRCODE = '22023';
  END IF;

  -- Promote status (passes trg_ingredient_conversion_guard as CURRENT_USER = maushuu_conversion_verifier
  -- and fires trg_ingredient_conversion_invalidate_meals marking linked Meals NEEDS_RECALCULATION)
  IF p_factor_type = 'DENSITY' THEN
    UPDATE "Ingredient"
    SET "densityStatus" = 'VERIFIED',
        "updatedAt" = NOW()
    WHERE "id" = p_ingredient_id
    RETURNING * INTO v_updated;
  ELSE
    UPDATE "Ingredient"
    SET "gramsPerPieceStatus" = 'VERIFIED',
        "updatedAt" = NOW()
    WHERE "id" = p_ingredient_id
    RETURNING * INTO v_updated;
  END IF;

  -- Mandatory atomic AuditLog attribution with DB-authenticated v_actor_id
  INSERT INTO "AuditLog" (
    "id", "actorId", "actorType", "action",
    "entityId", "entityType", "oldValue", "newValue", "ipAddress", "createdAt"
  ) VALUES (
    gen_random_uuid()::text,
    v_actor_id,
    'STAFF',
    v_audit_action,
    p_ingredient_id,
    'Ingredient',
    jsonb_build_object(
      'factorType', p_factor_type,
      'status', v_old_status::text,
      'value', v_value,
      'source', v_source
    ),
    jsonb_build_object(
      'factorType', p_factor_type,
      'status', 'VERIFIED',
      'value', v_value,
      'source', v_source
    ),
    p_ip_address,
    NOW()
  );

  RETURN v_updated;
END;
$$ LANGUAGE plpgsql;

ALTER FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  OWNER TO maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) TO maushuu_app_runtime;
```

---

### 4. Connection-Architecture Limitations & Mandatory Production Hardening

We explicitly document two architectural limitations under single-connection PostgreSQL setups rather than overclaiming enforcement:

1. **Superuser / Table-Owner Connection Limitation:**
   - If the runtime application (or local developer session) connects to PostgreSQL as a **superuser** (`postgres`) or as the table owner (`maushuu_migration_owner`), PostgreSQL superusers and table owners can run direct `UPDATE`, `SET ROLE`, or `ALTER TABLE ... DISABLE TRIGGER`, bypassing both column privileges and trigger checks.
   - **Mandatory Prerequisite:** Production `DATABASE_URL` **must** connect as a login role inheriting strictly **`maushuu_app_runtime`** (non-superuser, non-owner, without membership in `maushuu_conversion_verifier`). Migration/owner credentials must remain isolated in CI/CD deployment jobs with `pgaudit` logging on any direct `Ingredient` DDL/DML by owner/superuser accounts.
2. **[SUPERSEDED BY REVISION 12] Shared Runtime Read Access to `"UserSession"."tokenHash"`:**
   - Revision 11 noted `"UserSession"."tokenHash"` exposure only as an optional production hardening note. **Revision 12 supersedes this and elevates `REVOKE SELECT ("tokenHash") ON "UserSession"` to a mandatory security requirement**, replacing `p_session_token_hash` with `p_raw_session_token` across `verify_ingredient_conversion_factor(...)` and `authenticate_user_session(...)` (see [`Final Technical Review – Revision 12`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-12)).

---

### 5. Revision 11 Validation Coverage Matrix

| Scenario | Verified Condition | Expected Outcome |
|---|---|---|
| **Scenario N7** | Direct SQL as `maushuu_app_runtime` runs `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED'` (or `INSERT` with `'VERIFIED'`, or `SET ROLE maushuu_conversion_verifier`) | Fails immediately with `SQLSTATE 42501` (column privilege + `trg_ingredient_conversion_guard`); status unchanged; zero `AuditLog` row |
| **Scenario N8** | Unauthorized user (`KITCHEN`, `CUSTOMER`, or revoked/expired `UserSession`) calls `verify_ingredient_conversion_factor(...)` | Fails with `SQLSTATE 42501` (`CONVERSION_VERIFICATION_FORBIDDEN` / `UNAUTHENTICATED_SESSION`); status remains `UNVERIFIED` |
| **Scenario N6** | Authorized `ADMIN` (`MANAGE:kitchen.bom_ingredients`) with live `UserSession` calls `verify_ingredient_conversion_factor(...)` with valid positive value + non-empty source | Locks `Ingredient FOR UPDATE`, promotes status to `VERIFIED`, writes `AuditLog` (`actorId = v_actor_id`), and `trg_ingredient_conversion_invalidate_meals` sets linked `Meal.nutritionStatus = NEEDS_RECALCULATION` |
| **Scenario N5** | Any ordinary update changes `densityGramsPerMl`/`densitySource` or `gramsPerPiece`/`gramsPerPieceSource` while trying to keep `VERIFIED` | App strips status + DB privilege blocks column + `trg_ingredient_conversion_guard` forces `UNVERIFIED` + linked meals become `NEEDS_RECALCULATION` |
| **Scenario N9** | Concurrent transaction edits conversion value/source before `verify_ingredient_conversion_factor(...)` acquires `FOR UPDATE` | Aborts with `SQLSTATE 40001` (`CONVERSION_FACTOR_CHANGED_CONCURRENTLY`) |

---

## Final Technical Review – Revision 12

> **[SUPERSEDED IN PART BY REVISION 13]:** Revision 12's `GRANT INSERT (...) ON TABLE "UserSession" TO maushuu_app_runtime` and implicit assumption that `SET ROLE maushuu_migration_owner` occurs automatically during Prisma migrations are **superseded** by [`Final Technical Review – Revision 13`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-13). In Revision 13, `"UserSession"` `INSERT` is **revoked** from `maushuu_app_runtime` and isolated to `maushuu_auth_issuer` via `issue_user_session(...)`, and Prisma 7 migration role switching uses `ALTER ROLE <migration_login_role> SET role = 'maushuu_migration_owner'` + top-of-migration `SET LOCAL ROLE maushuu_migration_owner`.

Revision 12 resolves the three remaining security, role-provisioning, and RBAC-verification blockers identified during Revision 11 review while preserving **all** previously approved decisions (`Payment_currency_supported_inr`, density/piece conversion provenance, bidirectional meal invalidation, `DEC-TO-TASTE-01`, Menu Option B, `DAILY_FULFILLMENT` idempotency & slot `RESTRICT`, FEFO shortage blocking, nutrition verification safeguards, payment webhook claim-and-lease recovery, all five locked Business Decisions, and Migration Sequence `#8`–`#14`).

---

### 1. Mandatory Session Authentication Security *(Supersedes Revision 11 Section 3.4 & Section 4.2)*

Under Revision 11, allowing `maushuu_app_runtime` to retain general `SELECT` on `"UserSession"."tokenHash"` created a direct impersonation vector: anyone with access to the ordinary runtime DB connection could read an active `ADMIN`'s stored `tokenHash` and pass it into `verify_ingredient_conversion_factor(...)`. **Revision 12 makes stored session-hash isolation a mandatory database security requirement—never optional hardening.**

#### 1.1 Mandatory `"UserSession"."tokenHash"` Isolation
1. `maushuu_app_runtime` **must NOT** hold `SELECT` privilege on `"UserSession"."tokenHash"`.
2. Every query, view, materialized view, or diagnostic readout accessible to `maushuu_app_runtime` or `PUBLIC` **must omit `"UserSession"."tokenHash"`** (PostgreSQL also blocks non-column-owners from viewing `pg_stats.most_common_vals` / histogram bounds when column-level `SELECT` is withheld).
3. Phase 1.2B session verification (and conversion verification) passes the **original opaque 256-bit session token** (`p_raw_session_token`) received on the authenticated HTTP cookie/request into a `SECURITY DEFINER` function owned by `maushuu_conversion_verifier`:
   - **`verify_ingredient_conversion_factor(p_ingredient_id, p_factor_type, p_expected_value, p_expected_source, p_raw_session_token, p_ip_address)`** — for conversion verification.
   - **`authenticate_user_session(p_raw_session_token)`** — companion `SECURITY DEFINER` function for normal Phase 1.2B middleware/session validation so Next.js/Prisma never needs `SELECT` on `"UserSession"."tokenHash"` (returns only `sessionId`, `userId`, `expiresAt`, `absoluteExpiresAt`, `lastUsedAt`, never `tokenHash`).
4. **Raw Token Handling & Logging Hygiene:** The raw session token is **never** stored in `"UserSession"` or `"AuditLog"`, never returned in `RETURNS` rows, never interpolated into `RAISE EXCEPTION` messages, and production PostgreSQL configuration **must** enforce `log_parameter_max_length = 0` (preventing bind-parameter capture of `p_raw_session_token` in PostgreSQL logs).
5. **No Bypassable Helper Functions:** Trigger functions `fn_ingredient_conversion_guard()` and `fn_ingredient_conversion_invalidate_meals()` return `TRIGGER` (cannot be called directly via SQL), and `REVOKE ALL ON FUNCTION ... FROM PUBLIC` locks every helper function. Ordinary runtime callers **cannot** supply `userId`, `actorId`, `role`, or `permission` as proof of identity.

#### 1.2 Authoritative PostgreSQL Session & Conversion-Verification DDL (Migration #8)

```sql
-- 1. Enforce mandatory UserSession column isolation for maushuu_app_runtime (ZERO access to tokenHash)
REVOKE ALL ON TABLE "UserSession" FROM PUBLIC, maushuu_app_runtime, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "userId", "createdAt", "expiresAt", "absoluteExpiresAt",
  "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
) ON TABLE "UserSession" TO maushuu_app_runtime;
-- [SUPERSEDED BY REVISION 13: Direct INSERT on "UserSession" and SELECT on "User"."passwordHash"
--  are REVOKED from maushuu_app_runtime in Revision 13; see issue_user_session() + maushuu_auth_issuer]
GRANT UPDATE ("lastUsedAt", "revokedAt", "expiresAt") ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT DELETE ON TABLE "UserSession" TO maushuu_app_runtime;

-- Replace Revision 11 signature explicitly (drop old hash-accepting signature if present)
DROP FUNCTION IF EXISTS verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT);

-- 2. Trusted Phase 1.2B raw-token session authentication helper (returns metadata only, never tokenHash)
CREATE OR REPLACE FUNCTION authenticate_user_session(
  p_raw_session_token TEXT
)
RETURNS TABLE (
  "sessionId"         TEXT,
  "userId"            TEXT,
  "expiresAt"         TIMESTAMP(3),
  "absoluteExpiresAt" TIMESTAMP(3),
  "lastUsedAt"        TIMESTAMP(3)
)
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_computed_token_hash TEXT;
BEGIN
  IF p_raw_session_token IS NULL OR BTRIM(p_raw_session_token) = '' THEN
    RETURN;
  END IF;

  -- Uses PostgreSQL built-in pg_catalog.sha256(bytea), matching Node.js lowercase UTF-8 hex SHA-256
  v_computed_token_hash := encode(sha256(convert_to(p_raw_session_token, 'UTF8')), 'hex');

  RETURN QUERY
  SELECT
    us."id",
    us."userId",
    us."expiresAt",
    us."absoluteExpiresAt",
    us."lastUsedAt"
  FROM "UserSession" us
  JOIN "User" u ON u."id" = us."userId"
  WHERE us."tokenHash" = v_computed_token_hash
    AND us."revokedAt" IS NULL
    AND us."expiresAt" > NOW()
    AND us."absoluteExpiresAt" > NOW()
    AND u."status" = 'ACTIVE'
    AND (u."lockedUntil" IS NULL OR u."lockedUntil" <= NOW())
    AND u."mustChangePassword" = false
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

ALTER FUNCTION authenticate_user_session(TEXT) OWNER TO maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION authenticate_user_session(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION authenticate_user_session(TEXT) TO maushuu_app_runtime;

-- 3. Authoritative conversion-factor verification function (raw opaque token + internal SHA-256)
CREATE OR REPLACE FUNCTION verify_ingredient_conversion_factor(
  p_ingredient_id     TEXT,
  p_factor_type       TEXT,       -- 'DENSITY' | 'GRAMS_PER_PIECE'
  p_expected_value    NUMERIC,
  p_expected_source   TEXT,
  p_raw_session_token TEXT,
  p_ip_address        TEXT DEFAULT NULL
)
RETURNS "Ingredient"
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_computed_token_hash TEXT;
  v_session_id          TEXT;
  v_actor_id            TEXT;
  v_has_permission      BOOLEAN := false;
  v_ingredient          "Ingredient"%ROWTYPE;
  v_updated             "Ingredient"%ROWTYPE;
  v_old_status          "NutritionVerificationStatus";
  v_value               NUMERIC;
  v_source              TEXT;
  v_audit_action        TEXT;
BEGIN
  IF p_factor_type NOT IN ('DENSITY', 'GRAMS_PER_PIECE') THEN
    RAISE EXCEPTION 'INVALID_CONVERSION_FACTOR_TYPE: %', p_factor_type USING ERRCODE = '22023';
  END IF;

  IF p_raw_session_token IS NULL OR BTRIM(p_raw_session_token) = '' THEN
    RAISE EXCEPTION 'UNAUTHENTICATED_SESSION: Valid active session token required'
      USING ERRCODE = '42501';
  END IF;

  -- Compute SHA-256 internally inside SECURITY DEFINER (raw token never stored, logged, or echoed)
  v_computed_token_hash := encode(sha256(convert_to(p_raw_session_token, 'UTF8')), 'hex');

  SELECT us."id", us."userId"
  INTO v_session_id, v_actor_id
  FROM "UserSession" us
  JOIN "User" u ON u."id" = us."userId"
  WHERE us."tokenHash" = v_computed_token_hash
    AND us."revokedAt" IS NULL
    AND us."expiresAt" > NOW()
    AND us."absoluteExpiresAt" > NOW()
    AND u."status" = 'ACTIVE'
    AND (u."lockedUntil" IS NULL OR u."lockedUntil" <= NOW())
    AND u."mustChangePassword" = false
  LIMIT 1;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED_SESSION: Invalid, revoked, expired, or account-restricted session'
      USING ERRCODE = '42501';
  END IF;

  -- Enforce current RBAC assignment from DB (prisma/seed.ts: ADMIN-only MANAGE:kitchen.bom_ingredients)
  SELECT EXISTS (
    SELECT 1
    FROM "UserRole" ur
    JOIN "RolePermission" rp ON rp."roleId" = ur."roleId"
    JOIN "Permission" p ON p."id" = rp."permissionId"
    WHERE ur."userId" = v_actor_id
      AND p."action" = 'MANAGE'
      AND p."resource" = 'kitchen.bom_ingredients'
  ) INTO v_has_permission;

  IF NOT v_has_permission THEN
    RAISE EXCEPTION 'CONVERSION_VERIFICATION_FORBIDDEN: Authenticated actor lacks MANAGE:kitchen.bom_ingredients'
      USING ERRCODE = '42501';
  END IF;

  -- Lock Ingredient row FOR UPDATE before checking value/source/status
  SELECT *
  INTO v_ingredient
  FROM "Ingredient"
  WHERE "id" = p_ingredient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INGREDIENT_NOT_FOUND: %', p_ingredient_id USING ERRCODE = 'P0002';
  END IF;

  IF p_factor_type = 'DENSITY' THEN
    v_value        := v_ingredient."densityGramsPerMl";
    v_source       := v_ingredient."densitySource";
    v_old_status   := v_ingredient."densityStatus";
    v_audit_action := 'INGREDIENT_DENSITY_VERIFIED';
  ELSE
    v_value        := v_ingredient."gramsPerPiece";
    v_source       := v_ingredient."gramsPerPieceSource";
    v_old_status   := v_ingredient."gramsPerPieceStatus";
    v_audit_action := 'INGREDIENT_GRAMS_PER_PIECE_VERIFIED';
  END IF;

  IF v_value IS NULL OR v_value <= 0 THEN
    RAISE EXCEPTION 'INVALID_CONVERSION_VALUE: Positive value required before verification' USING ERRCODE = '22023';
  END IF;

  IF NULLIF(BTRIM(v_source), '') IS NULL THEN
    RAISE EXCEPTION 'MISSING_CONVERSION_SOURCE: Non-empty source required before verification' USING ERRCODE = '22023';
  END IF;

  -- Confirm value and source did not change concurrently before verification lock
  IF (v_value IS DISTINCT FROM p_expected_value) OR (v_source IS DISTINCT FROM p_expected_source) THEN
    RAISE EXCEPTION 'CONVERSION_FACTOR_CHANGED_CONCURRENTLY: Re-review updated value/source before verifying'
      USING ERRCODE = '40001';
  END IF;

  IF v_old_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'CONVERSION_FACTOR_ALREADY_VERIFIED' USING ERRCODE = '22023';
  END IF;

  -- Promote status (passes trg_ingredient_conversion_guard as CURRENT_USER = maushuu_conversion_verifier
  -- and fires trg_ingredient_conversion_invalidate_meals marking linked Meals NEEDS_RECALCULATION)
  IF p_factor_type = 'DENSITY' THEN
    UPDATE "Ingredient"
    SET "densityStatus" = 'VERIFIED',
        "updatedAt" = NOW()
    WHERE "id" = p_ingredient_id
    RETURNING * INTO v_updated;
  ELSE
    UPDATE "Ingredient"
    SET "gramsPerPieceStatus" = 'VERIFIED',
        "updatedAt" = NOW()
    WHERE "id" = p_ingredient_id
    RETURNING * INTO v_updated;
  END IF;

  -- Mandatory AuditLog entry (records DB-resolved v_actor_id and sessionId, NEVER raw token or tokenHash)
  INSERT INTO "AuditLog" (
    "id", "actorId", "actorType", "action",
    "entityId", "entityType", "oldValue", "newValue", "ipAddress", "createdAt"
  ) VALUES (
    gen_random_uuid()::text,
    v_actor_id,
    'STAFF',
    v_audit_action,
    p_ingredient_id,
    'Ingredient',
    jsonb_build_object(
      'factorType', p_factor_type,
      'status', v_old_status::text,
      'value', v_value,
      'source', v_source,
      'sessionId', v_session_id
    ),
    jsonb_build_object(
      'factorType', p_factor_type,
      'status', 'VERIFIED',
      'value', v_value,
      'source', v_source,
      'sessionId', v_session_id
    ),
    p_ip_address,
    NOW()
  );

  RETURN v_updated;
END;
$$ LANGUAGE plpgsql;

ALTER FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  OWNER TO maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) TO maushuu_app_runtime;
```

---

### 2. Complete PostgreSQL Role Provisioning & Deployment Specification

#### 2.1 Role Inventory, Ownership, Memberships & Explicit Login Pattern

| Role Name | Role Flags | Who Connects With It? | Exact Ownership & Membership Rules |
|---|---|---|---|
| **`maushuu_migration_owner`** | `NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | Never used at runtime; granted only to `<migration_login_role>` during CI/CD migrations | **Owns** schema `public` application tables, indexes, sequences, constraints, and trigger functions (`fn_ingredient_conversion_guard`, `fn_ingredient_conversion_invalidate_meals`). Member of no other role. |
| **`maushuu_app_runtime`** | `NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | Never logs in directly; granted solely to `<app_login_role>` | **Owns zero tables/functions.** Holds `USAGE` on schema `public`, normal DML on operational tables, column-restricted `UPDATE` on `"Ingredient"` (excluding `"densityStatus"`, `"gramsPerPieceStatus"`), column-restricted `SELECT` on `"UserSession"` (excluding `"tokenHash"`), and `EXECUTE` on `verify_ingredient_conversion_factor` + `authenticate_user_session`. *(Revision 13 adds `REVOKE INSERT ON "UserSession"` and `REVOKE SELECT ("passwordHash") ON "User"`.)* **NOT** a member of `maushuu_conversion_verifier`, `maushuu_auth_issuer`, or `maushuu_migration_owner`. |
| **`maushuu_conversion_verifier`** | `NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | **Nobody** logs in as or inherits this role (`GRANT` to other roles forbidden) | **Owns only** `verify_ingredient_conversion_factor(...)`, `authenticate_user_session(...)`, and *(Revision 13)* `issue_user_session(...)` (`SECURITY DEFINER`). Holds minimal `SELECT` on `"User"`, `"UserSession"`, `"UserRole"`, `"Role"`, `"RolePermission"`, `"Permission"`, `"Ingredient"`; `UPDATE ("densityStatus", "gramsPerPieceStatus", "updatedAt")` on `"Ingredient"`; `INSERT` on `"AuditLog"` *(and `"UserSession"` via `issue_user_session` in Revision 13)*. |
| **`<app_login_role>`** *(e.g., `maushuu_app_login` — provisioned per environment via secrets manager; no credentials invented here)* | `LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION` | **Used by the Next.js / Prisma runtime `DATABASE_URL`** | Member **strictly** of `maushuu_app_runtime` ONLY (`GRANT maushuu_app_runtime TO <app_login_role> WITH INHERIT TRUE, SET FALSE` in Revision 13). Cannot `SET ROLE` to `maushuu_conversion_verifier`, `maushuu_auth_issuer`, or `maushuu_migration_owner`. |
| **`<migration_login_role>`** *(CI/CD deployment role only)* | `LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | Used **only** by `prisma migrate deploy` / deployment runner | Member of `maushuu_migration_owner` (`WITH INHERIT FALSE, SET TRUE` + `ALTER ROLE <migration_login_role> SET role = 'maushuu_migration_owner'` + top-of-migration `SET LOCAL ROLE` in Revision 13). Never configured in `DATABASE_URL` of the live web runtime. |

#### 2.2 Complete PostgreSQL Provisioning Script *(Credentials Intentionally Omitted)*

```sql
-- STEP A: Create the three NOLOGIN roles + separate runtime/migration LOGIN roles (inject passwords externally)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_migration_owner') THEN
    CREATE ROLE maushuu_migration_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_app_runtime') THEN
    CREATE ROLE maushuu_app_runtime NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_conversion_verifier') THEN
    CREATE ROLE maushuu_conversion_verifier NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

-- Provision dedicated LOGIN roles without hardcoding credentials in VCS:
--   CREATE ROLE <app_login_role>       LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
--   CREATE ROLE <migration_login_role> LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
-- Assign exclusive memberships (zero cross-role leakage):
--   GRANT maushuu_app_runtime     TO <app_login_role>;
--   GRANT maushuu_migration_owner TO <migration_login_role>;

REVOKE maushuu_conversion_verifier FROM PUBLIC, maushuu_app_runtime, maushuu_migration_owner;
REVOKE maushuu_migration_owner     FROM PUBLIC, maushuu_app_runtime, maushuu_conversion_verifier;

-- STEP B: Schema USAGE & lockdown of PUBLIC DDL/execution
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO maushuu_migration_owner;
GRANT USAGE ON SCHEMA public TO maushuu_app_runtime, maushuu_conversion_verifier;

-- STEP C: Prevent unintended inherited privileges on future objects created by maushuu_migration_owner
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC;

-- Normal operational tables created by maushuu_migration_owner default to DML access for maushuu_app_runtime;
-- sensitive tables ("Ingredient", "UserSession", "AuditLog") immediately override defaults in explicit REVOKE/GRANT blocks.
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO maushuu_app_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO maushuu_app_runtime;

-- STEP D: Explicit table & column permissions (re-applied at end of Migration #8+)
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, maushuu_app_runtime;
REVOKE ALL ON TABLE "Ingredient" FROM PUBLIC, maushuu_app_runtime, maushuu_conversion_verifier;
GRANT SELECT, INSERT, DELETE ON TABLE "Ingredient" TO maushuu_app_runtime;
GRANT UPDATE (
  -- [SUPERSEDED BY REVISION 16: "Ingredient" has no "description" column in prisma/schema.prisma or Section 6.2; removed in Revision 16 Section 2 Step 2E]
  "name", "description", "isActive", "updatedAt",
  "baseUnit", "brandName", "category",
  "caloriesPer100", "proteinPer100", "carbsPer100", "fatPer100", "fibrePer100",
  "nutritionBasisState", "nutritionStatus", "nutritionSource",
  "densityGramsPerMl", "densitySource",
  "gramsPerPiece", "gramsPerPieceSource",
  "expectedWastagePct"
) ON TABLE "Ingredient" TO maushuu_app_runtime;

REVOKE ALL ON TABLE "UserSession" FROM PUBLIC, maushuu_app_runtime, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "userId", "createdAt", "expiresAt", "absoluteExpiresAt",
  "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
) ON TABLE "UserSession" TO maushuu_app_runtime;
-- [SUPERSEDED BY REVISION 13: INSERT ON "UserSession" is REVOKED from maushuu_app_runtime in Revision 13]
GRANT UPDATE ("lastUsedAt", "revokedAt", "expiresAt") ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT DELETE ON TABLE "UserSession" TO maushuu_app_runtime;

-- Verifier NOLOGIN role minimal grants (read-only auth + RBAC + protected Ingredient columns + append-only AuditLog)
GRANT SELECT ON TABLE "Ingredient", "User", "UserSession", "UserRole", "Role", "RolePermission", "Permission"
  TO maushuu_conversion_verifier;
GRANT UPDATE ("densityStatus", "gramsPerPieceStatus", "updatedAt")
  ON TABLE "Ingredient" TO maushuu_conversion_verifier;
GRANT INSERT ON TABLE "AuditLog" TO maushuu_conversion_verifier;

-- Function ownership & minimal EXECUTE grants
ALTER FUNCTION fn_ingredient_conversion_guard() OWNER TO maushuu_migration_owner;
ALTER FUNCTION fn_ingredient_conversion_invalidate_meals() OWNER TO maushuu_migration_owner;
REVOKE ALL ON FUNCTION fn_ingredient_conversion_guard() FROM PUBLIC, maushuu_app_runtime;
REVOKE ALL ON FUNCTION fn_ingredient_conversion_invalidate_meals() FROM PUBLIC, maushuu_app_runtime;

ALTER FUNCTION authenticate_user_session(TEXT) OWNER TO maushuu_conversion_verifier;
ALTER FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  OWNER TO maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION authenticate_user_session(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION authenticate_user_session(TEXT) TO maushuu_app_runtime;
GRANT EXECUTE ON FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) TO maushuu_app_runtime;
```

#### 2.3 Security Rationale Summary
- **Who owns tables & migrations:** `maushuu_migration_owner` owns all schema tables, indexes, constraints, and trigger functions (`trg_ingredient_conversion_guard`, `trg_ingredient_conversion_invalidate_meals`).
- **Who the application connects as:** Next.js/Prisma connects strictly as `<app_login_role>`, which inherits solely from `maushuu_app_runtime`.
- **Who owns `SECURITY DEFINER` verification functions:** `maushuu_conversion_verifier` (`NOLOGIN NOINHERIT`) owns `verify_ingredient_conversion_factor(...)` and `authenticate_user_session(...)`, isolating `SELECT "UserSession"."tokenHash"` and `UPDATE "Ingredient"("densityStatus", "gramsPerPieceStatus")` strictly inside those audited functions. (`fn_ingredient_conversion_invalidate_meals` is owned by `maushuu_migration_owner` so `"Meal"` invalidation always succeeds.)
- **Why `CURRENT_USER` is trusted in `trg_ingredient_conversion_guard`:** PostgreSQL sets `CURRENT_USER` at the C/kernel level upon entering `SECURITY DEFINER` (`maushuu_conversion_verifier`). `<app_login_role>` / `maushuu_app_runtime` is never a member of `maushuu_conversion_verifier`, so `SET ROLE maushuu_conversion_verifier` fails `42501`, and ordinary SQL cannot spoof `CURRENT_USER`.
- **Why ordinary runtime SQL cannot promote conversion statuses:** Both kernel column privilege checking (`REVOKE UPDATE ("densityStatus", "gramsPerPieceStatus")`) AND `trg_ingredient_conversion_guard` independently reject direct promotion with `SQLSTATE 42501`.
- **Why app login must never be superuser or table owner:** Superusers bypass all `GRANT`/`REVOKE` checks and triggers (`ENABLE`/`DISABLE TRIGGER`), and table owners automatically hold unrestricted `UPDATE` on all table columns (`"densityStatus"`, `"gramsPerPieceStatus"`, `"UserSession"."tokenHash"`), `ALTER FUNCTION`, and `DISABLE TRIGGER` — rendering the boundary void.

#### 2.4 Ordered Deployment Checklist & SQL Verification Queries
1. Pre-create `maushuu_migration_owner`, `maushuu_app_runtime`, `maushuu_conversion_verifier`, `<migration_login_role>`, and `<app_login_role>` via infrastructure/secrets provisioning (never store passwords in repo).
2. Transfer existing object ownership in `public` to `maushuu_migration_owner` (`REASSIGN OWNED` / per-object `ALTER TABLE ... OWNER TO maushuu_migration_owner`), set `log_parameter_max_length = 0`, and apply `REVOKE CREATE ON SCHEMA public FROM PUBLIC` + `ALTER DEFAULT PRIVILEGES`.
3. *(Superseded in detail by Revision 13 Blocker 2)* Execute Migration #8 with executable role switching (`ALTER ROLE <migration_login_role> SET role = 'maushuu_migration_owner'` + top-of-migration `SET LOCAL ROLE maushuu_migration_owner`), provisioning `"_prisma_migrations"` ownership/lockdown, `trg_ingredient_conversion_guard`, `trg_ingredient_conversion_invalidate_meals`, `authenticate_user_session`, `verify_ingredient_conversion_factor`, `issue_user_session`, and column/role `REVOKE`/`GRANT` blocks (including `REVOKE INSERT ON "UserSession"` and `REVOKE SELECT ("passwordHash") ON "User"` from `maushuu_app_runtime`).
4. Execute Migrations `#9`–`#13` as `maushuu_migration_owner` (`<migration_login_role>` with `SET role` default + per-migration `SET LOCAL ROLE maushuu_migration_owner`), verifying each new sensitive column/function retains explicit `REVOKE`s.
5. Configure runtime `DATABASE_URL` strictly with `<app_login_role>` (member only of `maushuu_app_runtime`).
6. Run the read-only verification queries below after deployment and assert zero violations:

```sql
-- V1: Verify role flags and confirm runtime login is non-superuser and belongs only to maushuu_app_runtime
SELECT r.rolname, r.rolsuper, r.rolcanlogin, r.rolinherit, m_parent.rolname AS member_of
FROM pg_roles r
LEFT JOIN pg_auth_members am ON am.member = r.oid
LEFT JOIN pg_roles m_parent ON m_parent.oid = am.roleid
WHERE r.rolname IN ('maushuu_migration_owner', 'maushuu_app_runtime', 'maushuu_conversion_verifier')
ORDER BY r.rolname;

-- V2: Confirm table owners (all application tables owned by maushuu_migration_owner)
SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- V3: Confirm maushuu_app_runtime has FALSE for sensitive column privileges
SELECT
  has_column_privilege('maushuu_app_runtime', '"UserSession"', 'tokenHash', 'SELECT')        AS runtime_can_read_tokenhash,       -- MUST BE false
  has_column_privilege('maushuu_app_runtime', '"Ingredient"',  'densityStatus', 'UPDATE')    AS runtime_can_upd_density_status,   -- MUST BE false
  has_column_privilege('maushuu_app_runtime', '"Ingredient"',  'gramsPerPieceStatus', 'UPDATE') AS runtime_can_upd_piece_status, -- MUST BE false
  pg_has_role('maushuu_app_runtime', 'maushuu_conversion_verifier', 'MEMBER')               AS runtime_in_verifier_role;         -- MUST BE false

-- V4: Verify SECURITY DEFINER functions, search_path lock, owners, and PUBLIC execute revocation
-- [SUPERSEDED BY REVISION 17: has_function_privilege('PUBLIC', ...) is invalid in PostgreSQL because PUBLIC
--  is a pseudo-role (not a pg_roles entry); use V5C-Rev17 & V8A-Rev17 with aclexplode() + grantee = 0 instead]
SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef, p.proconfig,
       has_function_privilege('PUBLIC', p.oid, 'EXECUTE') AS public_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('verify_ingredient_conversion_factor', 'authenticate_user_session',
                    'fn_ingredient_conversion_guard', 'fn_ingredient_conversion_invalidate_meals');
```

---

### 3. Verified Seed RBAC Audit ([`prisma/seed.ts`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/seed.ts))

Direct read-only inspection of `ROLE_PERMISSION_MAP` (`prisma/seed.ts:160-301`) confirms the **exact** `kitchen.bom_ingredients` permission distribution across all six seeded roles:

| `RoleName` | Exact `kitchen.bom_ingredients` Grants (`prisma/seed.ts`) | Holds `MANAGE:kitchen.bom_ingredients`? | Expected Conversion-Verification Result |
|---|---|---|---|
| **`ADMIN`** (`L275-L300`) | `MANAGE:kitchen.bom_ingredients` (`L290`) | **Yes (Sole Role)** | **Authorized** (`verify_ingredient_conversion_factor` succeeds when session active & account unrestricted) |
| **`KITCHEN`** (`L187-L203`) | `CREATE:kitchen.bom_ingredients` (`L197`), `READ:kitchen.bom_ingredients` (`L198`), `UPDATE:kitchen.bom_ingredients` (`L199`) | **No** | **Rejected (`42501`, `CONVERSION_VERIFICATION_FORBIDDEN`)** |
| **`MANAGER`** (`L218-L250`) | `READ:kitchen.bom_ingredients` (`L236`), `UPDATE:kitchen.bom_ingredients` (`L237`) | **No** | **Rejected (`42501`, `CONVERSION_VERIFICATION_FORBIDDEN`)** |
| **`CUSTOMER`** (`L161-L186`) | None | **No** | **Rejected (`42501`, `CONVERSION_VERIFICATION_FORBIDDEN`)** |
| **`DELIVERY`** (`L204-L217`) | None | **No** | **Rejected (`42501`, `CONVERSION_VERIFICATION_FORBIDDEN`)** |
| **`CUSTOMER_SUPPORT`** (`L251-L274`) | None | **No** | **Rejected (`42501`, `CONVERSION_VERIFICATION_FORBIDDEN`)** |

---

### 4. Database Impersonation & Security Validation Scenarios (`N10`–`N17`)

Each validation scenario below executes inside a test transaction (rolled back on cleanup unless specified) and proves end-to-end DB-layer enforcement:

1. **Scenario N10 — Runtime DB Role Cannot `SELECT "UserSession"."tokenHash"`:**
   - **Setup:** Seed an active `ADMIN` `"User"` and an active `"UserSession"` row holding `tokenHash = encode(sha256(convert_to('secret-token-n10', 'UTF8')), 'hex')`.
   - **Execution Identity:** `<app_login_role>` / `SET LOCAL ROLE maushuu_app_runtime`.
   - **Action:** Run `SELECT "tokenHash" FROM "UserSession";` and `SELECT * FROM "UserSession";`. Also query `SELECT * FROM pg_stats WHERE tablename = 'UserSession' AND attname = 'tokenHash';`.
   - **Expected Result:** Both `SELECT`s referencing `"tokenHash"` fail immediately with **`SQLSTATE 42501` (`permission denied for table UserSession`)**; `pg_stats` returns **0 rows** for `tokenHash`; safe query selecting only explicit non-hash columns (`"id", "userId", "expiresAt"`) succeeds.
   - **Cleanup:** `ROLLBACK;` (discard test `User`/`UserSession` rows).

2. **Scenario N11 — Runtime DB Role Cannot Directly Promote `densityStatus` to `'VERIFIED'`:**
   - **Setup:** Insert `Ingredient` with `densityGramsPerMl = 0.9200`, `densitySource = 'USDA FoodData Central #171413'`, `densityStatus = 'UNVERIFIED'`.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Execute `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED' WHERE "id" = :ingId;`, and separately execute `INSERT INTO "Ingredient" (..., "densityGramsPerMl", "densitySource", "densityStatus") VALUES (..., 0.9200, 'USDA', 'VERIFIED');`.
   - **Expected Result:** `UPDATE` fails **`SQLSTATE 42501`** at PostgreSQL column privilege check (`REVOKE UPDATE ("densityStatus")`); `INSERT` fails **`SQLSTATE 42501`** inside `trg_ingredient_conversion_guard` (`Direct INSERT with VERIFIED conversion status is forbidden`); zero `AuditLog` entries written.
   - **Cleanup:** `ROLLBACK;`.

3. **Scenario N12 — Runtime DB Role Cannot Directly Promote `gramsPerPieceStatus` to `'VERIFIED'`:**
   - **Setup:** Insert `Ingredient` with `gramsPerPiece = 35.00`, `gramsPerPieceSource = 'Kitchen calibration batch #12'`, `gramsPerPieceStatus = 'UNVERIFIED'`.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Execute `UPDATE "Ingredient" SET "gramsPerPieceStatus" = 'VERIFIED' WHERE "id" = :ingId;` and `INSERT ... "gramsPerPieceStatus" = 'VERIFIED'`.
   - **Expected Result:** `UPDATE` fails **`SQLSTATE 42501`** (column privilege denial on `"gramsPerPieceStatus"`) and `INSERT` fails **`SQLSTATE 42501`** (`trg_ingredient_conversion_guard`); status stays `'UNVERIFIED'`.
   - **Cleanup:** `ROLLBACK;`.

4. **Scenario N13 — Invalid or Fabricated Raw Session Token Rejected:**
   - **Setup:** Active `ADMIN` session exists in DB (`'real-admin-token-hash'`), plus unverified `Ingredient` with `densityGramsPerMl = 0.9200`, `densitySource = 'USDA'`.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Call `SELECT * FROM verify_ingredient_conversion_factor(:ingId, 'DENSITY', 0.9200, 'USDA', 'fabricated-or-empty-token', '127.0.0.1');` (also test passing the **hex hash string itself** instead of the raw token).
   - **Expected Result:** Fails with **`SQLSTATE 42501` (`UNAUTHENTICATED_SESSION`)** because PostgreSQL hashes the passed argument internally; passing a hash instead of the raw token hashes it a second time and never matches `UserSession.tokenHash`. Error message does not echo the token. Zero `AuditLog` written; `Ingredient` stays `'UNVERIFIED'`.
   - **Cleanup:** `ROLLBACK;`.

5. **Scenario N14 — Valid Authorized `ADMIN` Raw Session Token Succeeds & Records True Actor:**
   - **Setup:** Active `User` (`status = 'ACTIVE'`, `lockedUntil = NULL`, `mustChangePassword = false`) assigned `RoleName.ADMIN` (`MANAGE:kitchen.bom_ingredients`), active unrevoked non-expired `UserSession` whose `tokenHash = encode(sha256(convert_to('raw-admin-token-n14', 'UTF8')), 'hex')`, `Ingredient` (`densityStatus = 'UNVERIFIED'`, `densityGramsPerMl = 0.9200`, `densitySource = 'USDA'`), and linked `Meal` (`nutritionStatus = 'VERIFIED'`).
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`) calling `verify_ingredient_conversion_factor(:ingId, 'DENSITY', 0.9200, 'USDA', 'raw-admin-token-n14', '203.0.113.10')`.
   - **Expected Result:** Succeeds: `Ingredient.densityStatus` becomes `'VERIFIED'`; `AuditLog` inserts 1 row with `actorId = <real_admin_user_id>`, `action = 'INGREDIENT_DENSITY_VERIFIED'`, `oldValue`/`newValue` containing `sessionId` (and **zero** raw token or `tokenHash`); `trg_ingredient_conversion_invalidate_meals` marks linked `Meal.nutritionStatus = 'NEEDS_RECALCULATION'`.
   - **Cleanup:** `ROLLBACK;` (or delete test fixture rows).

6. **Scenario N15 — Revoked, Sliding-Expired, Absolute-Expired, or Account-Restricted Session Fails:**
   - **Setup:** Four fixtures each paired with an `ADMIN` user: `(a)` `UserSession.revokedAt = NOW() - INTERVAL '1 minute'`, `(b)` `UserSession.expiresAt = NOW() - INTERVAL '1 second'`, `(c)` `UserSession.absoluteExpiresAt = NOW() - INTERVAL '1 second'`, `(d)` valid session on `User` with `status = 'SUSPENDED'` (plus variants `lockedUntil = NOW() + INTERVAL '10 minutes'` and `mustChangePassword = true`).
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`) calling `verify_ingredient_conversion_factor(...)` with each fixture's valid raw token.
   - **Expected Result:** Every sub-case fails with **`SQLSTATE 42501` (`UNAUTHENTICATED_SESSION`)**; `Ingredient` remains `'UNVERIFIED'`, linked meals stay unchanged, and zero `AuditLog` rows are inserted.
   - **Cleanup:** `ROLLBACK;`.

7. **Scenario N16 — Runtime Role Cannot Assume `maushuu_conversion_verifier` Identity:**
   - **Setup:** Connected strictly as `<app_login_role>` (inherits `maushuu_app_runtime` only; not superuser, not table owner).
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Execute `SET ROLE maushuu_conversion_verifier;`, `SET SESSION AUTHORIZATION maushuu_conversion_verifier;`, and `ALTER FUNCTION fn_ingredient_conversion_guard() SECURITY INVOKER;` / `DROP TRIGGER "trg_ingredient_conversion_guard" ON "Ingredient";`.
   - **Expected Result:** All privilege-escalation and DDL-tampering statements fail immediately with **`SQLSTATE 42501`** (`permission denied to set role` / `must be superuser to set session authorization` / `must be owner of function or table`).
   - **Cleanup:** No database changes occurred.

8. **Scenario N17 — Writable Session Variables & Client-Supplied Identity Cannot Bypass Guard:**
   - **Setup:** Connected as `<app_login_role>` (`maushuu_app_runtime`); unverified `Ingredient` exists.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Within a transaction, set arbitrary custom GUCs (`SET LOCAL app.current_actor_id = '<admin_id>'; SET LOCAL app.bypass_verification = 'true';`), call `verify_ingredient_conversion_factor(...)` with an invalid/non-admin raw token, AND attempt `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED'` relying on session variables.
   - **Expected Result:** Custom GUCs are completely ignored (neither `trg_ingredient_conversion_guard` nor `verify_ingredient_conversion_factor` reads `current_setting` or any client-supplied `actorId`); `verify_ingredient_conversion_factor` rejects with **`SQLSTATE 42501`** and direct `UPDATE` fails **`SQLSTATE 42501`**.
   - **Cleanup:** `ROLLBACK;`.

---

### 5. Remaining Technical Limitations & Mandatory Architectural Controls

Even with Revision 12's PostgreSQL security boundary, three system boundaries remain and are documented transparently:

1. **In-Memory Compromise of the Application Web Server (`<app_login_role>`):**
   - While `maushuu_app_runtime` cannot query `"UserSession"."tokenHash"` from PostgreSQL, the Next.js server process naturally handles live user cookies in HTTP request memory for authenticated `ADMIN` requests. Compromising the Next.js server OS process or HTTP middleware itself would expose live requests/tokens in memory. Defence: short-lived admin sessions, RBAC checks at the API edge plus DB boundary, strict CSP/XSS cookies (`HttpOnly`, `Secure`, `SameSite=Lax`), and `AuditLog` + alerts on every verification action.
2. **Provisioning Discipline (Dev vs Staging/Production):**
   - If any environment configures `DATABASE_URL` with a PostgreSQL superuser (`postgres`) or `maushuu_migration_owner`, PostgreSQL privilege boundaries do not bind that session. Using `<app_login_role>` (inheriting `maushuu_app_runtime` only) is **mandatory** in staging/production and in security validation runs (`N10`–`N17`).
3. **Mandatory Phase 1.2B Auth Alignment & Server Log Redaction:**
   - Because `maushuu_app_runtime` is prohibited from executing `SELECT "tokenHash" FROM "UserSession"`, Phase 1.2B session verification middleware **must** validate incoming raw session tokens via **`authenticate_user_session(p_raw_session_token)`** rather than querying `prisma.userSession.findUnique({ where: { tokenHash } })` directly as `maushuu_app_runtime`.
   - PostgreSQL server config **must** set **`log_parameter_max_length = 0`** (PostgreSQL 13+) and omit `p_raw_session_token` from application error logs so raw session tokens never appear in DB slow-query or error logs.

---

### 6. Document Revision History Summary

| Revision | Focus & Key Additions | Status |
|---|---|---|
| **Revision 1–4** | Initial plan, payment webhook idempotency & partial unique 1-captured index, menu exact-1-default gate + parent `FOR UPDATE` locking, non-null `inventoryBatchId`, `Tax` XOR | Foundational baseline incorporated |
| **Revision 5–7** | Separate webhook claim-and-lease recovery (`claimVersion`), retry/error taxonomy, `maxAttempts = 5` terminology, payment transition classification | Payment webhook spec locked |
| **Revision 8–9** | 4-field duplicate-refund integrity validation, INR-only currency (`Payment_currency_supported_inr`), density/piece provenance columns, deterministic `TO_TASTE` materiality rule (`DEC-TO-TASTE-01`) | Currency & provenance baseline locked (`^[A-Z]{3}$` regex superseded by INR check) |
| **Revision 10** | Value/source edits reset status to `UNVERIFIED`; bidirectional status-change meal invalidation (`NEEDS_RECALCULATION`) | Reset & invalidation logic preserved; naive app/trigger boundary superseded by Revisions 11–12 |
| **Revision 11** | Three-role PostgreSQL boundary, `trg_ingredient_conversion_guard`, `verify_ingredient_conversion_factor` (`p_session_token_hash`) | `p_session_token_hash` & optional `tokenHash` revocation **superseded by Revision 12** |
| **Revision 12** | **Mandatory** `REVOKE SELECT ("tokenHash")` on `"UserSession"`, raw-token SHA-256 inside `verify_ingredient_conversion_factor` & `authenticate_user_session`, complete 3-role `NOLOGIN` + app `LOGIN` provisioning + `ALTER DEFAULT PRIVILEGES`, `prisma/seed.ts` RBAC audit, impersonation scenarios `N10`–`N17` | Valid parts preserved; `GRANT INSERT` on `"UserSession"` to `maushuu_app_runtime` & implicit `SET ROLE` for Prisma migrations **superseded by Revision 13** |

---

## Final Technical Review – Revision 13

> **[SUPERSEDED IN PART BY REVISION 14]:** Four items in Revision 13 are **superseded** by [`Final Technical Review – Revision 14`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-14): `(1)` the out-of-order `GRANT UPDATE ("revokedAt") ON "UserSession" TO maushuu_auth_issuer` before `REVOKE ALL ON "UserSession"`, `(2)` the inaccurate statement that Prisma 7 wraps PostgreSQL `migration.sql` in a transaction automatically (replaced by explicit `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`), `(3)` adding a dedicated Tier C for Authentication-Service compromise (`C1`–`C3`), and `(4)` adding `mustChangePassword = false` enforcement to `issue_user_session(...)` alongside the restricted forced-password-change flow.

Revision 13 resolves the two remaining architectural blockers identified during Revision 12 review—**Blocker 1 (`UserSession` forgery via runtime `INSERT`)** and **Blocker 2 (non-automatic `SET ROLE` during Prisma 7 migrations and `"_prisma_migrations"` ownership)**—while preserving **all** valid Revision 12 decisions (`Payment_currency_supported_inr`, conversion-factor provenance, `REVOKE SELECT ("tokenHash")`, raw-token SHA-256 verification via `verify_ingredient_conversion_factor` and `authenticate_user_session`, verified `prisma/seed.ts` RBAC, bidirectional meal invalidation, `DEC-TO-TASTE-01`, Menu Option B, `DAILY_FULFILLMENT` idempotency & slot `RESTRICT`, FEFO shortage blocking, webhook claim-and-lease recovery, all five locked Business Decisions, and Migration Sequence `#8`–`#14`).

---

### 1. Blocker 1 Resolution: Isolated Session-Issuance Security Boundary

#### 1.1 Attack Path Under Revision 12 & Why Naive DB Wrappers Fail
1. **The Revision 12 Forgery Vector:** Revision 12 revoked `SELECT ("tokenHash")` on `"UserSession"` from `maushuu_app_runtime`, but retained `GRANT INSERT ("id", "userId", "tokenHash", ...) ON TABLE "UserSession" TO maushuu_app_runtime`. Because `maushuu_app_runtime` can query `"User"` (`id`, `email`) and `"UserRole"`/`"Role"`, a caller holding ordinary `<app_login_role>` DB access could:
   - Query the UUID of an active `ADMIN` (`RoleName.ADMIN`).
   - Generate any arbitrary string `evil_raw_token`, compute its SHA-256 hex digest locally, and `INSERT` a row `(gen_random_uuid(), admin_user_id, sha256(evil_raw_token), ...)` directly into `"UserSession"`.
   - Call `verify_ingredient_conversion_factor(..., evil_raw_token, ...)`. PostgreSQL computes `sha256(evil_raw_token)`, finds the attacker's forged active `ADMIN` row in `"UserSession"`, confirms `MANAGE:kitchen.bom_ingredients`, promotes `"Ingredient"."densityStatus" = 'VERIFIED'`, and attributes the `AuditLog` to the victim `ADMIN`.
2. **Why Replacing Direct `INSERT` With a Runtime-Executable Wrapper Fails:** Merely revoking direct `INSERT` on `"UserSession"` and granting `EXECUTE` on `create_user_session(p_user_id, p_token_hash)` (`SECURITY DEFINER`) back to `maushuu_app_runtime` solves **nothing** — the same compromised SQL caller could still invoke `create_user_session(admin_id, sha256(evil_raw_token))` without verifying credentials.

#### 1.2 Separated Database Privilege & Trusted Session-Issuance Architecture
Revision 13 strips **all** session-creation and password-hash-reading privileges from `maushuu_app_runtime` and isolates authentication/issuance to a separate PostgreSQL role and service boundary:

1. **Mandatory Privilege Removal From `maushuu_app_runtime`:**
   - **`REVOKE INSERT ON TABLE "UserSession"`** (no `INSERT` on any column for `maushuu_app_runtime`).
   - Keep **`REVOKE SELECT ("tokenHash")` and `REVOKE UPDATE ("userId", "tokenHash")` on `"UserSession"`** (retaining only non-secret column `SELECT` minus `"tokenHash"`, `UPDATE ("lastUsedAt", "revokedAt", "expiresAt")` for sliding renewal/logout, and `DELETE` for cleanup).
   - **`REVOKE SELECT ("passwordHash") ON TABLE "User"`** from `maushuu_app_runtime` (grant explicit non-hash `SELECT` columns on `"User"` so compromised runtime SQL cannot exfiltrate Argon2id password hashes or launch offline cracking).
2. **New Dedicated `NOLOGIN NOINHERIT` Role — `maushuu_auth_issuer`:**
   - Used exclusively via a separate login role **`<auth_login_role>`** (`AUTH_DATABASE_URL`, never configured in the business ORM connection pool `DATABASE_URL`).
   - **`maushuu_auth_issuer` holds strictly narrow auth-boundary grants:**
     - `SELECT` on `"User"` (including `"passwordHash"` for Argon2id verification), `"UserRole"`, `"Role"`, `"AccountToken"` (for onboarding/reset flows).
     - Column-restricted `UPDATE ("failedLoginAttempts", "lockedUntil", "lastLoginAt", "passwordHash", "passwordChangedAt", "mustChangePassword", "status", "updatedAt")` on `"User"` (for lockout counters, activation, and password resets).
     - `UPDATE ("revokedAt")` on `"UserSession"` (for session revocation upon password change/reset).
     - `INSERT` on `"AuditLog"` (failed login / lockout / auth auditing).
     - **Exclusive `EXECUTE` on `issue_user_session(p_user_id, p_token_hash, p_ip_address, p_user_agent)`** (`SECURITY DEFINER`, owned by `maushuu_conversion_verifier`, explicitly `REVOKED` from `PUBLIC` and `maushuu_app_runtime`).
   - **`maushuu_auth_issuer` has ZERO privileges to:** `UPDATE "Ingredient"`, `verify_ingredient_conversion_factor(...)`, `_prisma_migrations`, or `SET ROLE maushuu_conversion_verifier` / `maushuu_migration_owner`.
3. **Password Verification & Session Issuance Flow (`Authentication Service` → `issue_user_session`):**
   - Because PostgreSQL 18 does not verify Argon2id PHC digests natively (Phase 1.2A uses Node.js `argon2` with `64 MiB` / `timeCost: 3` / `parallelism: 1`), password verification happens inside the **trusted Authentication Service** (`AUTH_DATABASE_URL` / `<auth_login_role>`), **never** inside PostgreSQL or the general runtime pool:
     1. Authentication Service fetches `"User"` (`id`, `passwordHash`, `status`, `failedLoginAttempts`, `lockedUntil`, `mustChangePassword`) using `<auth_login_role>` (`maushuu_auth_issuer`).
     2. Checks `status = 'ACTIVE'` and `(lockedUntil IS NULL OR lockedUntil <= NOW())`. If account is not eligible, rejects login and logs `AUTH_LOGIN_BLOCKED` in `AuditLog`.
     3. Runs Argon2id verification (`argon2.verify(user.passwordHash, submittedPassword)`). On mismatch: atomically increments `failedLoginAttempts` (setting `lockedUntil = NOW() + 15 minutes` at threshold `5`), writes `AUTH_LOGIN_FAILED` to `AuditLog`, and exits — **zero call to `issue_user_session`**.
     4. Only after Argon2id succeeds: resets `failedLoginAttempts = 0`, `lockedUntil = NULL`, updates `lastLoginAt = NOW()`, generates a CSPRNG 256-bit `rawSessionToken` in memory, computes lowercase hex SHA-256 `tokenHash`, and invokes **`issue_user_session(user.id, tokenHash, ipAddress, userAgent)`** via `<auth_login_role>`.
     5. Inside PostgreSQL (`SECURITY DEFINER`), `issue_user_session(...)` re-verifies `User.status = 'ACTIVE'`, `(lockedUntil IS NULL OR lockedUntil <= NOW())`, AND *(added in Revision 14)* `mustChangePassword = false` (`AUTH_PASSWORD_CHANGE_REQUIRED` if true), looks up authoritative `UserRole` → `Role` in DB to compute policy expiry (`30 days` sliding `expiresAt`; `90 days` `absoluteExpiresAt` for `ADMIN`/`KITCHEN`/`DELIVERY`/`MANAGER`/`CUSTOMER_SUPPORT`, or `180 days` for `CUSTOMER`-only accounts — never client-supplied), inserts into `"UserSession"`, writes `AUTH_SESSION_ISSUED` to `"AuditLog"` (`actorId`, `sessionId`, `ipAddress` — **never** `p_token_hash` or raw token), and returns `(sessionId, expiresAt, absoluteExpiresAt)`.
     6. Authentication Service sets the `HttpOnly; Secure; SameSite=Lax` cookie holding `rawSessionToken` and never logs/persists `rawSessionToken` or `tokenHash` in HTTP bodies or logs.

#### 1.3 PostgreSQL DDL for `issue_user_session(...)` & Auth Isolation (Migration #8)

```sql
CREATE OR REPLACE FUNCTION issue_user_session(
  p_user_id    TEXT,
  p_token_hash TEXT,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS TABLE (
  "sessionId"         TEXT,
  "expiresAt"         TIMESTAMP(3),
  "absoluteExpiresAt" TIMESTAMP(3)
)
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_status      "UserStatus";
  v_locked_until     TIMESTAMP(3);
  v_is_staff_or_admin BOOLEAN := false;
  v_session_id       TEXT;
  v_now              TIMESTAMP(3) := NOW();
  v_expires_at       TIMESTAMP(3);
  v_abs_expires_at   TIMESTAMP(3);
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVALID_SESSION_TOKEN_HASH_FORMAT' USING ERRCODE = '22023';
  END IF;

  SELECT u."status", u."lockedUntil"
  INTO v_user_status, v_locked_until
  FROM "User" u
  WHERE u."id" = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AUTH_USER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_user_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'AUTH_USER_NOT_ACTIVE: %', v_user_status USING ERRCODE = '42501';
  END IF;

  IF v_locked_until IS NOT NULL AND v_locked_until > v_now THEN
    RAISE EXCEPTION 'AUTH_USER_LOCKED' USING ERRCODE = '42501';
  END IF;
  -- [SUPERSEDED BY REVISION 14: Authoritative issue_user_session() in Revision 14 ALSO selects
  --  and rejects u."mustChangePassword" = true with AUTH_PASSWORD_CHANGE_REQUIRED (42501); deploy Revision 14 DDL]

  -- Compute authoritative session bounds from DB-assigned roles (never client-supplied TTL)
  SELECT EXISTS (
    SELECT 1
    FROM "UserRole" ur
    JOIN "Role" r ON r."id" = ur."roleId"
    WHERE ur."userId" = p_user_id
      AND r."name" IN ('ADMIN', 'KITCHEN', 'DELIVERY', 'MANAGER', 'CUSTOMER_SUPPORT')
  ) INTO v_is_staff_or_admin;

  v_expires_at     := v_now + INTERVAL '30 days';
  v_abs_expires_at := CASE WHEN v_is_staff_or_admin
                           THEN v_now + INTERVAL '90 days'
                           ELSE v_now + INTERVAL '180 days'
                      END;
  v_session_id     := gen_random_uuid()::text;

  INSERT INTO "UserSession" (
    "id", "userId", "tokenHash", "createdAt", "expiresAt",
    "absoluteExpiresAt", "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
  ) VALUES (
    v_session_id, p_user_id, p_token_hash, v_now, v_expires_at,
    v_abs_expires_at, v_now, NULL, p_ip_address, p_user_agent
  );

  INSERT INTO "AuditLog" (
    "id", "actorId", "actorType", "action",
    "entityId", "entityType", "newValue", "ipAddress", "createdAt"
  ) VALUES (
    gen_random_uuid()::text,
    p_user_id,
    CASE WHEN v_is_staff_or_admin THEN 'STAFF' ELSE 'CUSTOMER' END,
    'AUTH_SESSION_ISSUED',
    v_session_id,
    'UserSession',
    jsonb_build_object(
      'sessionId', v_session_id,
      'expiresAt', v_expires_at,
      'absoluteExpiresAt', v_abs_expires_at
    ),
    p_ip_address,
    v_now
  );

  RETURN QUERY SELECT v_session_id, v_expires_at, v_abs_expires_at;
END;
$$ LANGUAGE plpgsql;

-- [SUPERSEDED BY REVISION 15: REVOKE/GRANT EXECUTE must execute BEFORE ALTER FUNCTION ... OWNER TO
--  as part of the 3-Phase Ownership-Transfer Procedure in Revision 15 Section 2]
ALTER FUNCTION issue_user_session(TEXT, TEXT, TEXT, TEXT) OWNER TO maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION issue_user_session(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, maushuu_app_runtime;
GRANT EXECUTE ON FUNCTION issue_user_session(TEXT, TEXT, TEXT, TEXT) TO maushuu_auth_issuer;
```

#### 1.4 Honest Threat Model *(Superseded by Revision 14 Expanded 4-Tier Threat Model — Adding Tier C Auth-Service Compromise)*

*(The 3-tier summary below is superseded by Section 3 of [`Final Technical Review – Revision 14`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-14), which splits out dedicated Tier C sub-tiers `C1`–`C3` for Authentication-Service code, credential, and container/OS compromise.)*

---

### 2. Blocker 2 Resolution: Executable Prisma 7 / PostgreSQL 18 Migration Role Switching & `"_prisma_migrations"`

#### 2.1 Why Role Membership Alone Fails in Prisma 7 + PostgreSQL 18
In PostgreSQL, `GRANT maushuu_migration_owner TO <migration_login_role>` grants privilege membership, **not** automatic `CURRENT_USER` identity switching. When Prisma 7 (`prisma7.config.ts`) opens a PostgreSQL connection as `<migration_login_role>`:
- `CURRENT_USER` remains `<migration_login_role>`.
- Any `CREATE TABLE`, `CREATE FUNCTION`, or `CREATE TABLE "_prisma_migrations"` executed by Prisma becomes owned by `<migration_login_role>`, **NOT** `maushuu_migration_owner`.
- Critically, `ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public` **does not trigger** when objects are created while `CURRENT_USER = '<migration_login_role>'`!

#### 2.2 Two-Layer Executable Switching Mechanism for Prisma 7 (`prisma7.config.ts`) + PostgreSQL 18

1. **Layer 1 — Persistent PostgreSQL Role Default on `<migration_login_role>` (Direct Connection, Zero PgBouncer Transaction Pooling):**
   ```sql
   -- Allow <migration_login_role> to SET ROLE maushuu_migration_owner cleanly (NOINHERIT avoids ambiguity)
   GRANT maushuu_migration_owner TO <migration_login_role> WITH INHERIT FALSE, SET TRUE;

   -- PostgreSQL executes SET role = 'maushuu_migration_owner' automatically at backend session startup
   ALTER ROLE <migration_login_role> IN DATABASE "meal_service" SET role = 'maushuu_migration_owner';
   ```
   - **Why this works for ALL Prisma 7 operations:** The moment `prisma migrate deploy` connects using direct (non-transaction-pooled) `DATABASE_URL=<migration_login_role>`, PostgreSQL automatically initializes `CURRENT_USER = 'maushuu_migration_owner'` (`SESSION_USER = '<migration_login_role>'`) **before** Prisma executes its first `_prisma_migrations` query OR opens the migration transaction.
2. **Layer 2 — Mandatory Explicit Transaction Wrapper Inside Every Transactional Wave B `migration.sql` (#8–#14) *([SUPERSEDED BY REVISION 14]: Prisma Does NOT Auto-Wrap PG Migrations in a Transaction)*:**
   > **Correction in Revision 14:** Revision 13 previously stated that Prisma 7 automatically runs PostgreSQL `migration.sql` files inside one transaction. **That is false:** Prisma Migrate does **not** automatically wrap PostgreSQL migrations in a transaction by default. Without explicit `BEGIN;` and `COMMIT;`, `SET LOCAL ROLE` does not persist across statements. Deploy using the exact `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;` wrapper specified in Revision 14 Section 2!
   - **Important PgBouncer Note:** Never route Prisma 7 migrations through PgBouncer **transaction pooling** (`SET role` GUC defaults do not persist across pooled backends after `DISCARD ALL`). Always run `npx prisma migrate deploy --config prisma7.config.ts` over a direct PostgreSQL 18 TCP/TLS connection.

#### 2.3 Exact Management & Lockdown of `"_prisma_migrations"`
- **How Prisma 7 Uses `"_prisma_migrations"`:** During `prisma migrate deploy`, Prisma checks `SELECT ... FROM public."_prisma_migrations"`, runs `CREATE TABLE IF NOT EXISTS public."_prisma_migrations" (...)` on fresh DBs, inserts a row (`started_at`, `checksum`, `migration_name`) before running `migration.sql`, and updates `finished_at` / `applied_steps_count` (or `rolled_back_at`) afterward.
- **Ownership & Privileges:**
  - Owned strictly by **`maushuu_migration_owner`** (pre-deployment transfer `ALTER TABLE IF EXISTS public."_prisma_migrations" OWNER TO maushuu_migration_owner;`). Because Layer 1 (`ALTER ROLE ... SET role = 'maushuu_migration_owner'`) sets `CURRENT_USER` before Prisma runs its pre/post queries, Prisma both creates (on clean DBs) and updates `"_prisma_migrations"` seamlessly as `maushuu_migration_owner`.
  - **`REVOKE ALL ON TABLE public."_prisma_migrations" FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;`** — zero business runtime or auth access to migration metadata.

#### 2.4 Complete Revision 13 Role Architecture & Provisioning Script *(Zero Invented Credentials)*

| PostgreSQL Role | Flags | Runtime / Usage Boundary | Key Privileges & Restrictions |
|---|---|---|---|
| **`maushuu_migration_owner`** | `NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | Target `CURRENT_USER` for CI/CD migrations | Owns all schema tables (incl. `"_prisma_migrations"`), sequences, triggers, and `fn_ingredient_conversion_guard` / `fn_ingredient_conversion_invalidate_meals`. Never used at runtime. |
| **`maushuu_app_runtime`** | `NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | Runtime business API (`DATABASE_URL` via `<app_login_role>`) | Schema `USAGE`; normal DML minus `"Ingredient"("densityStatus", "gramsPerPieceStatus")` `UPDATE`, minus `"UserSession"."tokenHash"` `SELECT`, **minus ALL `"UserSession"` `INSERT`**, **minus `"User"."passwordHash"` `SELECT`**, and zero access to `"_prisma_migrations"` or `issue_user_session(...)`. |
| **`maushuu_auth_issuer`** | `NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | Isolated Authentication Service (`AUTH_DATABASE_URL` via `<auth_login_role>`) | Narrow login/onboarding/reset access (`SELECT "User"`, auth `UPDATE` on `"User"`, `SELECT` `"UserRole"`/`"Role"`/`"AccountToken"`, `UPDATE ("revokedAt")` `"UserSession"`, `INSERT "AuditLog"`) + **exclusive `EXECUTE` on `issue_user_session(...)`**. Zero access to `"Ingredient"`, `verify_ingredient_conversion_factor`, `"_prisma_migrations"`, or other roles. |
| **`maushuu_conversion_verifier`** | `NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE` | Non-login `SECURITY DEFINER` owner (`SET` revoked from everyone) | Owns `verify_ingredient_conversion_factor(...)`, `authenticate_user_session(...)`, and `issue_user_session(...)`. Narrow grants on auth/RBAC/session tables, `"Ingredient"("densityStatus", "gramsPerPieceStatus", "updatedAt")` `UPDATE`, `"UserSession"` `INSERT`, `"AuditLog"` `INSERT`. |
| **`<migration_login_role>`** | `LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION` | CI/CD `prisma migrate deploy` job ONLY | `GRANT maushuu_migration_owner TO <migration_login_role> WITH INHERIT FALSE, SET TRUE;` + `ALTER ROLE <migration_login_role> IN DATABASE "meal_service" SET role = 'maushuu_migration_owner';`. Absent from runtime containers. |
| **`<app_login_role>`** | `LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION` | Runtime `DATABASE_URL` | `GRANT maushuu_app_runtime TO <app_login_role> WITH INHERIT TRUE, SET FALSE;` (`SET FALSE` ensures zero role-switching). |
| **`<auth_login_role>`** | `LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION` | Isolated Auth Service `AUTH_DATABASE_URL` | `GRANT maushuu_auth_issuer TO <auth_login_role> WITH INHERIT TRUE, SET FALSE;`. |

```sql
-- Authoritative Revision 13 Role & Privilege Provisioning (Credentials Omitted — Inject Externally)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_migration_owner') THEN
    CREATE ROLE maushuu_migration_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_app_runtime') THEN
    CREATE ROLE maushuu_app_runtime NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_auth_issuer') THEN
    CREATE ROLE maushuu_auth_issuer NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maushuu_conversion_verifier') THEN
    CREATE ROLE maushuu_conversion_verifier NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

-- External DBA/Infra provisioning of LOGIN roles (never commit passwords):
--   CREATE ROLE <migration_login_role> LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
--   CREATE ROLE <app_login_role>       LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
--   CREATE ROLE <auth_login_role>      LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
--
--   GRANT maushuu_migration_owner TO <migration_login_role> WITH INHERIT FALSE, SET TRUE;
--   ALTER ROLE <migration_login_role> IN DATABASE "meal_service" SET role = 'maushuu_migration_owner';
--
--   GRANT maushuu_app_runtime TO <app_login_role> WITH INHERIT TRUE, SET FALSE;
--   GRANT maushuu_auth_issuer TO <auth_login_role> WITH INHERIT TRUE, SET FALSE;

REVOKE maushuu_conversion_verifier FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_migration_owner;
REVOKE maushuu_auth_issuer         FROM PUBLIC, maushuu_app_runtime, maushuu_conversion_verifier, maushuu_migration_owner;
REVOKE maushuu_migration_owner     FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO maushuu_migration_owner;
GRANT USAGE ON SCHEMA public TO maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO maushuu_app_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO maushuu_app_runtime;

-- Protect "_prisma_migrations"
ALTER TABLE IF EXISTS public."_prisma_migrations" OWNER TO maushuu_migration_owner;
REVOKE ALL ON TABLE public."_prisma_migrations"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

-- Protect "User": revoke passwordHash SELECT from maushuu_app_runtime
-- [SUPERSEDED BY REVISION 15 — Missing Verifier SELECT on "User"]
-- Revision 13 revoked ALL on "User" from maushuu_conversion_verifier and never restored SELECT on
-- ("id", "status", "lockedUntil", "mustChangePassword"), breaking all 3 SECURITY DEFINER functions.
-- Also superseded by Revision 15's Single Authoritative Final Permission Block + 3-Phase OWNER TO procedure!
REVOKE ALL ON TABLE "User" FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "email", "phone", "status", "mustChangePassword", "passwordChangedAt",
  "lastLoginAt", "failedLoginAttempts", "lockedUntil", "emailVerifiedAt", "phoneVerifiedAt",
  "createdAt", "updatedAt"
) ON TABLE "User" TO maushuu_app_runtime;
GRANT INSERT, UPDATE (
  "email", "phone", "status", "mustChangePassword", "lastLoginAt",
  "emailVerifiedAt", "phoneVerifiedAt", "updatedAt"
) ON TABLE "User" TO maushuu_app_runtime;
GRANT SELECT ("id", "status", "lockedUntil", "mustChangePassword")
  ON TABLE "User" TO maushuu_conversion_verifier;

-- [SUPERSEDED BY REVISION 14 — Out-of-Order UserSession GRANT/REVOKE]
-- In Revision 13, granting UPDATE("revokedAt") to maushuu_auth_issuer BEFORE REVOKE ALL ON "UserSession"
-- accidentally wiped out maushuu_auth_issuer's revocation grant. Use the corrected grant-ordered
-- UserSession DDL in Revision 14 Section 1 (REVOKE ALL first, then per-role GRANTs)!
GRANT SELECT ON TABLE "User", "UserRole", "Role", "AccountToken" TO maushuu_auth_issuer;
GRANT UPDATE (
  "failedLoginAttempts", "lockedUntil", "lastLoginAt",
  "passwordHash", "passwordChangedAt", "mustChangePassword", "status", "updatedAt"
) ON TABLE "User" TO maushuu_auth_issuer;
GRANT INSERT ON TABLE "AuditLog" TO maushuu_auth_issuer;

REVOKE ALL ON TABLE "UserSession" FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "userId", "createdAt", "expiresAt", "absoluteExpiresAt",
  "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
) ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT UPDATE ("lastUsedAt", "revokedAt", "expiresAt") ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT DELETE ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT SELECT ("id", "userId", "revokedAt") ON TABLE "UserSession" TO maushuu_auth_issuer;
GRANT UPDATE ("revokedAt") ON TABLE "UserSession" TO maushuu_auth_issuer;
GRANT SELECT, INSERT ON TABLE "UserSession" TO maushuu_conversion_verifier;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
GRANT EXECUTE ON FUNCTION authenticate_user_session(TEXT) TO maushuu_app_runtime;
GRANT EXECUTE ON FUNCTION verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  TO maushuu_app_runtime;
GRANT EXECUTE ON FUNCTION issue_user_session(TEXT, TEXT, TEXT, TEXT) TO maushuu_auth_issuer;
```

#### 2.5 Practical Prisma 7 + PostgreSQL 18 Deployment Sequence & Verification Queries
1. Bootstrap the 4 `NOLOGIN` roles + 3 `LOGIN` roles (`<migration_login_role>`, `<app_login_role>`, `<auth_login_role>`), set `ALTER ROLE <migration_login_role> IN DATABASE "meal_service" SET role = 'maushuu_migration_owner'`, configure `log_parameter_max_length = 0`, and transfer existing public table ownership (`_prisma_migrations` + existing tables) to `maushuu_migration_owner`.
2. In the CI/CD migration runner (direct PostgreSQL connection with `DATABASE_URL` pointing to `<migration_login_role>` — **matching `prisma7.config.ts` `process.env["DATABASE_URL"]`**): run `npx prisma migrate deploy --config prisma7.config.ts`. Every migration (`#8`–`#13`, `#14`) runs its preamble `SET LOCAL ROLE maushuu_migration_owner;` + `CURRENT_USER` guard and re-applies privilege locks on sensitive tables/functions.
3. Configure runtime business containers (`DATABASE_URL=<app_login_role>`) and isolated Auth Service containers (`AUTH_DATABASE_URL=<auth_login_role>`) — neither container ever holds `<migration_login_role>`.
4. Run post-deployment verification queries (`V1`–`V7`, supplementing Revision 12 `V1`–`V4`):

```sql
-- V5: Confirm runtime CANNOT INSERT into UserSession, CANNOT SELECT User.passwordHash, CANNOT call issue_user_session, and CANNOT access _prisma_migrations
SELECT
  has_table_privilege('maushuu_app_runtime', '"UserSession"', 'INSERT')                   AS runtime_can_insert_session,      -- MUST BE false
  has_column_privilege('maushuu_app_runtime', '"User"', 'passwordHash', 'SELECT')         AS runtime_can_read_pw_hash,        -- MUST BE false
  has_table_privilege('maushuu_app_runtime', '"_prisma_migrations"', 'SELECT')            AS runtime_can_read_prisma_mig,     -- MUST BE false
  has_function_privilege('maushuu_app_runtime', 'issue_user_session(text,text,text,text)', 'EXECUTE') AS runtime_can_issue_session, -- MUST BE false
  has_function_privilege('maushuu_auth_issuer', 'verify_ingredient_conversion_factor(text,text,numeric,text,text,text)', 'EXECUTE') AS auth_can_verify_conv; -- MUST BE false

-- V6: Confirm <migration_login_role> lands cleanly on maushuu_migration_owner on fresh connection
SELECT current_user AS effective_role, session_user AS login_role; -- expect ('maushuu_migration_owner', '<migration_login_role>')

-- V7: Confirm all application tables including _prisma_migrations are owned by maushuu_migration_owner
SELECT tablename, tableowner FROM pg_tables
WHERE schemaname = 'public' AND tableowner <> 'maushuu_migration_owner'; -- MUST RETURN 0 ROWS
```

---

### 3. New Security & Migration Validation Scenarios (`N18`–`N26`)

1. **Scenario N18 — Direct Runtime Attempt to Create an `ADMIN` Session Blocked (`SQLSTATE 42501`):**
   - **Setup:** Active `ADMIN` user exists in `"User"`.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Execute `INSERT INTO "UserSession" ("id", "userId", "tokenHash", "expiresAt", "absoluteExpiresAt") VALUES (gen_random_uuid()::text, :adminUserId, encode(sha256('evil'), 'hex'), NOW() + INTERVAL '30 days', NOW() + INTERVAL '90 days');` AND attempt `SELECT * FROM issue_user_session(:adminUserId, encode(sha256('evil'), 'hex'), '127.0.0.1', 'curl');`.
   - **Expected Result:** Both fail immediately with **`SQLSTATE 42501` (`permission denied for table UserSession` / `permission denied for function issue_user_session`)**; zero rows added to `"UserSession"`, and subsequent `verify_ingredient_conversion_factor(..., 'evil', ...)` fails **`SQLSTATE 42501`**.
   - **Cleanup:** `ROLLBACK;`.

2. **Scenario N19 — Attempt to Issue/Reassign Session for Another User via Runtime Connection Blocked (`SQLSTATE 42501`):**
   - **Setup:** Authenticated customer `user_A` session exists alongside target `user_B` (`ADMIN`).
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Attempt `UPDATE "UserSession" SET "userId" = :userBId, "tokenHash" = encode(sha256('hijack'), 'hex') WHERE "id" = :userASessionId;` or `INSERT` for `user_B`.
   - **Expected Result:** Fails **`SQLSTATE 42501`** (`UPDATE` is restricted solely to `"lastUsedAt"`, `"revokedAt"`, `"expiresAt"`; `INSERT` is revoked completely). `"UserSession"` ownership cannot be hijacked.
   - **Cleanup:** `ROLLBACK;`.

3. **Scenario N20 — Legitimate `CUSTOMER` Session Issuance After Successful Authentication:**
   - **Setup:** Active `CUSTOMER` account (`status = 'ACTIVE'`, valid Argon2id `passwordHash`, `RoleName.CUSTOMER` only) verifies password in Authentication Service (`<auth_login_role>` / `maushuu_auth_issuer`).
   - **Execution Identity:** `<auth_login_role>` (`maushuu_auth_issuer`) invoking `issue_user_session(:customerId, :sha256Hex, '198.51.100.5', 'Mozilla/5.0')`.
   - **Expected Result:** Inserts 1 `"UserSession"` row with `30-day` sliding `expiresAt` and `180-day` `absoluteExpiresAt`, records `AuditLog` (`action = 'AUTH_SESSION_ISSUED'`, `actorType = 'CUSTOMER'`), returns `("sessionId", "expiresAt", "absoluteExpiresAt")` only, and `authenticate_user_session(:rawToken)` validates the token cleanly for `<app_login_role>`.
   - **Cleanup:** `ROLLBACK;` (or delete test fixture).

4. **Scenario N21 — Legitimate `ADMIN` Session Issuance & Subsequent Conversion Verification:**
   - **Setup:** Active `ADMIN` user (`status = 'ACTIVE'`, `lockedUntil = NULL`, `mustChangePassword = false`) completes Argon2id verification in Authentication Service (`<auth_login_role>`).
   - **Execution Identity:** `<auth_login_role>` calls `issue_user_session(:adminId, :sha256Hex, ...)` → followed by `<app_login_role>` calling `verify_ingredient_conversion_factor(..., :rawAdminToken, ...)`.
   - **Expected Result:** `issue_user_session` assigns `30-day` sliding / `90-day` staff/admin `absoluteExpiresAt` and logs `AUTH_SESSION_ISSUED`; subsequent `verify_ingredient_conversion_factor` authenticates `:rawAdminToken`, confirms `MANAGE:kitchen.bom_ingredients`, promotes `"Ingredient"`, logs `INGREDIENT_DENSITY_VERIFIED` with `actorId = :adminId`, and invalidates linked `"Meal"` rows.
   - **Cleanup:** `ROLLBACK;`.

5. **Scenario N22 — Rejected Session Issuance Without Successful Authentication:**
   - **Setup:** `(a)` Wrong password in Authentication Service (`argon2.verify = false`), `(b)` `User.status = 'SUSPENDED'` or `'PENDING_ACTIVATION'`, `(c)` `User.lockedUntil = NOW() + INTERVAL '10 minutes'`, `(d)` malformed/non-64-hex `p_token_hash`.
   - **Execution Identity:** Authentication Service / `<auth_login_role>` (`maushuu_auth_issuer`).
   - **Action:** Wrong password increments `failedLoginAttempts` (locks at 5) and logs `AUTH_LOGIN_FAILED` without invoking `issue_user_session`; calling `issue_user_session` directly on inactive/locked/malformed cases fails DB guard.
   - **Expected Result:** Case `(a)` never invokes `issue_user_session`; `(b)` & `(c)` abort with **`SQLSTATE 42501` (`AUTH_USER_NOT_ACTIVE` / `AUTH_USER_LOCKED`)**; `(d)` aborts with **`SQLSTATE 22023` (`INVALID_SESSION_TOKEN_HASH_FORMAT`)**. Zero `"UserSession"` rows created.
   - **Cleanup:** `ROLLBACK;`.

6. **Scenario N23 — Raw Token & `tokenHash` Never Exposed in Responses, Logs, or Statistics:**
   - **Setup:** Complete `N20` / `N21` / `N14` lifecycle against PostgreSQL configured with `log_parameter_max_length = 0`.
   - **Execution Identity:** Auditor / `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Inspect `issue_user_session` returns, `authenticate_user_session` returns, `verify_ingredient_conversion_factor` returns, `AuditLog` (`oldValue`/`newValue`), error payloads from `N13`/`N15`, `pg_stats`, and DB logs.
   - **Expected Result:** Zero occurrences of plaintext `rawToken` or `tokenHash` in any return column, `AuditLog` JSON, error message, accessible runtime `UserSession` query, `pg_stats`, or PostgreSQL logs.
   - **Cleanup:** `ROLLBACK;`.

7. **Scenario N24 — Executable Prisma 7 `migrate deploy` Role Switching & `"_prisma_migrations"` Verification *(Expanded in Revision 14 Section 5 with Explicit `BEGIN`/`COMMIT` + Rollback Proof)*:**
   - **Setup:** Clean staging DB provisioned per Section 2.4 (`ALTER ROLE <migration_login_role> IN DATABASE ... SET role = 'maushuu_migration_owner'`), `DATABASE_URL=<migration_login_role>`.
   - **Execution Identity:** CI/CD migration runner invoking `npx prisma migrate deploy --config prisma7.config.ts`.
   - **Action:** Apply Wave B migration containing top-of-file `SET LOCAL ROLE maushuu_migration_owner;` + `CURRENT_USER` guard; then run `V6`, `V7`, and `V3`.
   - **Expected Result:** `prisma migrate deploy` records migration in `public."_prisma_migrations"`, `current_user = 'maushuu_migration_owner'` (`session_user = '<migration_login_role>'`), **every** table (including `"_prisma_migrations"`), sequence, and trigger function is owned by `maushuu_migration_owner`, `verify_ingredient_conversion_factor` / `authenticate_user_session` / `issue_user_session` are owned by `maushuu_conversion_verifier`, and `ALTER DEFAULT PRIVILEGES` applied automatically.
   - **Cleanup:** Isolated staging test database only (never touch production/audit target).

8. **Scenario N25 — Runtime `<app_login_role>` Blocked From `"_prisma_migrations"` & Privileged `SET ROLE`:**
   - **Setup:** Post-deployment DB.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`).
   - **Action:** Execute `SELECT * FROM public."_prisma_migrations";`, `SET ROLE maushuu_migration_owner;`, `SET ROLE maushuu_auth_issuer;`, `SET ROLE maushuu_conversion_verifier;`, and `SELECT "passwordHash" FROM "User";`.
   - **Expected Result:** All fail immediately with **`SQLSTATE 42501`**.
   - **Cleanup:** None required.

9. **Scenario N26 — Isolated Auth `<auth_login_role>` Session Revocation & Privilege Boundary Test *(Expanded in Revision 14 Section 5 — Full 5-Part Test)*:**
   - **Setup:** Post-deployment DB.
   - **Execution Identity:** `<auth_login_role>` (`maushuu_auth_issuer`).
   - **Action:** Execute `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED'`, `SELECT * FROM verify_ingredient_conversion_factor(...)`, `SELECT * FROM public."_prisma_migrations"`, `SET ROLE maushuu_conversion_verifier`, and `SET ROLE maushuu_migration_owner`.
   - **Expected Result:** All fail immediately with **`SQLSTATE 42501`**. Auth credentials cannot touch menus, ingredients, orders, payments, or migrations.
   - **Cleanup:** None required.

---

### 4. Updated Document Revision History (Revisions 1–13)

| Revision | Focus & Key Additions | Status |
|---|---|---|
| **Revision 1–11** | Core domain architecture, webhook idempotency/claim-lease, Menu Option B + publication guard, FEFO non-null batches, `Tax` XOR, INR-only `Payment_currency_supported_inr`, provenance + `DEC-TO-TASTE-01`, bidirectional invalidation, `trg_ingredient_conversion_guard` | Valid baseline decisions preserved; earlier auth/trigger drafts superseded as marked |
| **Revision 12** | Mandatory `REVOKE SELECT ("tokenHash")` on `"UserSession"`, raw-token SHA-256 verification (`verify_ingredient_conversion_factor` & `authenticate_user_session`), verified `prisma/seed.ts` RBAC, impersonation tests `N10`–`N17` | Valid parts preserved; `GRANT INSERT` on `"UserSession"` & implicit `SET ROLE` **superseded by Revision 13** |
| **Revision 13** | Isolated session issuance (`maushuu_auth_issuer` + `issue_user_session`), executable Prisma 7 role switching, Scenarios `N18`–`N26` | Valid core preserved; `"UserSession"` `GRANT`/`REVOKE` order, auto-transaction claim, 3-tier threat model & `mustChangePassword` check **superseded by Revision 14** |

---

## Final Technical Review – Revision 14

> **[SUPERSEDED IN PART BY REVISION 15]:** Revision 14 left `maushuu_conversion_verifier` without restored `"User"` `SELECT` privileges (from Revision 13's `REVOKE ALL ON TABLE "User"`), retained `"User" FOR UPDATE` inside `issue_user_session(...)`, and assumed `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` could run without temporary `SET`/schema `CREATE` provisioning. Those items are **superseded** by [`Final Technical Review – Revision 15`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#final-technical-review--revision-15).

Revision 14 resolves the four blockers identified during Revision 13 review—`(1)` `"UserSession"` permission grant ordering, `(2)` Prisma 7 PostgreSQL migration transaction wrapping, `(3)` an expanded 4-tier Authentication-Service threat model (`Tiers A, B, C1–C3, D`), and `(4)` `mustChangePassword` session-issuance consistency—while preserving **all** previously approved decisions (`Wave B migrations #8–#13`, `deferred Wave C migration #14`, `Menu Option B`, `one DAILY_FULFILLMENT order per subscription/date/window`, `FEFO shortage blocking`, `INR-only payments`, `claim-and-lease webhook recovery`, `nutrition verification & provenance`, `DEC-TO-TASTE-01`, `state-specific yield factors`, `raw-token verification`, `tokenHash isolation`, `ADMIN-only MANAGE:kitchen.bom_ingredients`, and all `prisma/seed.ts` role-permission mappings).

---

### 1. Corrected `"UserSession"` Permission Grant Ordering & Final Effective Privilege Matrix

#### 1.1 Exact SQL Ordering Fix (`REVOKE ALL` Strictly Before Per-Role `GRANT`s)
In Revision 13, `GRANT UPDATE ("revokedAt") ON TABLE "UserSession" TO maushuu_auth_issuer;` executed **before** `REVOKE ALL ON TABLE "UserSession" FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;`, accidentally wiping out `maushuu_auth_issuer`'s session-revocation privilege. Revision 14 enforces strict **`REVOKE ALL` FIRST → Per-Role `GRANT`s AFTER** ordering:

```sql
-- AUTHORITATIVE Revision 14 "UserSession" & "AccountToken" Grant Ordering (Migration #8)
REVOKE ALL ON TABLE "UserSession"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

-- 1) maushuu_app_runtime: non-secret SELECT, maintenance-only UPDATE, cleanup DELETE; ZERO INSERT, ZERO tokenHash SELECT
GRANT SELECT (
  "id", "userId", "createdAt", "expiresAt", "absoluteExpiresAt",
  "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
) ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT UPDATE ("lastUsedAt", "revokedAt", "expiresAt") ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT DELETE ON TABLE "UserSession" TO maushuu_app_runtime;

-- 2) maushuu_auth_issuer: session revocation ONLY (WHERE lookup columns without tokenHash + UPDATE revokedAt);
--    ZERO INSERT, ZERO tokenHash SELECT (issuance exclusively via issue_user_session())
GRANT SELECT ("id", "userId", "revokedAt") ON TABLE "UserSession" TO maushuu_auth_issuer;
GRANT UPDATE ("revokedAt") ON TABLE "UserSession" TO maushuu_auth_issuer;

-- Restricted forced-password-change / reset token management for maushuu_auth_issuer
REVOKE ALL ON TABLE "AccountToken" FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT, INSERT, UPDATE ("usedAt") ON TABLE "AccountToken" TO maushuu_auth_issuer;
GRANT SELECT ("id", "userId", "type", "expiresAt", "usedAt", "createdAt") ON TABLE "AccountToken" TO maushuu_app_runtime;

-- 3) maushuu_conversion_verifier: minimal grants required ONLY by SECURITY DEFINER functions
--    (authenticate_user_session, verify_ingredient_conversion_factor, issue_user_session)
GRANT SELECT, INSERT ON TABLE "UserSession" TO maushuu_conversion_verifier;
```

#### 1.2 Final Effective `"UserSession"` Privilege Matrix *(Verified Goal State)*

| Role | `SELECT` Columns on `"UserSession"` | `INSERT` | `UPDATE` Columns | `DELETE` | Verification / Issuance Functions |
|---|---|---|---|---|---|
| **`PUBLIC`** | None | Denied | None | Denied | None (`EXECUTE` revoked) |
| **`maushuu_app_runtime`** | `"id"`, `"userId"`, `"createdAt"`, `"expiresAt"`, `"absoluteExpiresAt"`, `"lastUsedAt"`, `"revokedAt"`, `"ipAddress"`, `"userAgent"` *(**NO** `"tokenHash"`)* | **Denied (`42501`)** | `"lastUsedAt"`, `"revokedAt"`, `"expiresAt"` *(**NO** `"userId"`, `"tokenHash"`)* | Yes *(expired session cleanup)* | `authenticate_user_session`, `verify_ingredient_conversion_factor` *(**NO** `issue_user_session`)* |
| **`maushuu_auth_issuer`** | `"id"`, `"userId"`, `"revokedAt"` *(lookup keys for revocation only; **NO** `"tokenHash"`)* | **Denied (`42501`)** | `"revokedAt"` *(session revocation only)* | **Denied (`42501`)** | `issue_user_session` ONLY *(**NO** `verify_ingredient_conversion_factor`)* |
| **`maushuu_conversion_verifier`** | All needed inside `SECURITY DEFINER` *(only `NOLOGIN` owner)* | Yes *(only inside `issue_user_session`)* | **None** | **Denied (`42501`)** | Owns `authenticate_user_session`, `verify_ingredient_conversion_factor`, `issue_user_session` |

```sql
-- V5-Rev14: Assert final effective UserSession privileges (run post-Migration #8)
SELECT
  has_table_privilege('maushuu_app_runtime', '"UserSession"', 'INSERT')                 AS runtime_insert_session,      -- MUST BE false
  has_column_privilege('maushuu_app_runtime', '"UserSession"', 'tokenHash', 'SELECT')   AS runtime_select_tokenhash,    -- MUST BE false
  has_column_privilege('maushuu_auth_issuer', '"UserSession"', 'revokedAt', 'UPDATE')   AS auth_update_revoked_at,      -- MUST BE true
  has_column_privilege('maushuu_auth_issuer', '"UserSession"', 'userId', 'SELECT')      AS auth_select_userid,          -- MUST BE true
  has_column_privilege('maushuu_auth_issuer', '"UserSession"', 'tokenHash', 'SELECT')   AS auth_select_tokenhash,       -- MUST BE false
  has_table_privilege('maushuu_auth_issuer', '"UserSession"', 'INSERT')                 AS auth_insert_session,         -- MUST BE false
  has_table_privilege('maushuu_app_runtime', '"_prisma_migrations"', 'SELECT')          AS runtime_select_prisma_mig,   -- MUST BE false
  has_table_privilege('maushuu_auth_issuer', '"_prisma_migrations"', 'SELECT')          AS auth_select_prisma_mig;      -- MUST BE false
```

---

### 2. Corrected Prisma 7 / PostgreSQL 18 Migration Transaction Behavior & `"_prisma_migrations"` Lifecycle

#### 2.1 Why Revision 13's Auto-Transaction Assumption Was Corrected
Unlike SQL Server, **Prisma Migrate does NOT automatically wrap PostgreSQL `migration.sql` files inside an enclosing transaction block by default** — Prisma sends statements over PostgreSQL connections in autocommit mode unless explicit **`BEGIN;`** and **`COMMIT;`** statements appear inside the SQL file:
- **Without `BEGIN;` / `COMMIT;`:** `SET LOCAL ROLE maushuu_migration_owner;` executes as its own autocommit statement, triggers a PostgreSQL `WARNING: SET LOCAL can only be used in transaction blocks`, and **immediately disappears** before subsequent DDL statements run!
- **With Explicit `BEGIN;` and `COMMIT;`:**
  1. `BEGIN;` opens a single atomic PostgreSQL transaction.
  2. `SET LOCAL ROLE maushuu_migration_owner;` becomes active immediately for the **entire** remainder of that `BEGIN; ... COMMIT;` transaction block, stays active for every DDL/DML statement inside `migration.sql`, and **does NOT survive outside** the transaction boundary (`COMMIT` or `ROLLBACK` restores the connection role automatically).
  3. **Atomic Failure Rollback:** If any statement inside `BEGIN; ... COMMIT;` raises an error, PostgreSQL rolls back 100% of DDL and privilege changes cleanly (leaving zero partial tables/triggers), and Prisma records `finished_at = NULL` / rolled-back failure metadata in `"_prisma_migrations"`.

#### 2.2 Connection-Start Role Configuration & Mandatory `migration.sql` Wrapper (Migrations `#8`–`#14`)
Both layers work together:
1. **Connection-Start Role Configuration (Required for Prisma's Pre/Post `"_prisma_migrations"` Queries):**
   - `GRANT maushuu_migration_owner TO <migration_login_role> WITH INHERIT FALSE, SET TRUE;`
   - `ALTER ROLE <migration_login_role> IN DATABASE "meal_service" SET role = 'maushuu_migration_owner';`
   - Must connect over a direct non-pooled PostgreSQL 18 session (never PgBouncer transaction pooling). On connect, `SESSION_USER = '<migration_login_role>'` and PostgreSQL automatically sets `CURRENT_USER = 'maushuu_migration_owner'` before Prisma runs `SELECT`/`CREATE TABLE IF NOT EXISTS`/`INSERT`/`UPDATE` on `"_prisma_migrations"`.
   - **Fresh Databases:** Prisma creates `"_prisma_migrations"` automatically while `CURRENT_USER = 'maushuu_migration_owner'`, so it is immediately owned by `maushuu_migration_owner` (and subsequent `REVOKE ALL` inside Migration #8 locks it away from `PUBLIC`, `maushuu_app_runtime`, `maushuu_auth_issuer`, and `maushuu_conversion_verifier`).
   - **Existing Databases (e.g., Prior Migrations #1–#7 Already Applied):** Before running Migration #8, transfer ownership safely (`ALTER TABLE IF EXISTS public."_prisma_migrations" OWNER TO maushuu_migration_owner;` alongside transferring existing Wave A/Phase 1.1 public tables/sequences) and apply `REVOKE ALL ON TABLE public."_prisma_migrations" FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;`.
2. **Mandatory Transactional Wrapper in Every Transactional Wave B `migration.sql` (`#8`–`#14`):**
   ```sql
   BEGIN;

   SET LOCAL ROLE maushuu_migration_owner;

   DO $$
   BEGIN
     IF CURRENT_USER <> 'maushuu_migration_owner' THEN
       RAISE EXCEPTION 'Wave B migration must execute as maushuu_migration_owner (got %)', CURRENT_USER
         USING ERRCODE = '42501';
     END IF;
   END $$;

   -- ... all migration DDL, constraints, triggers, SECURITY DEFINER functions, and REVOKE/GRANT locks ...

   COMMIT;
   ```
3. **Non-Transactional Migration Exception (e.g., Future Concurrent Index Builds):** Any future post-launch migration containing statements forbidden inside transaction blocks (such as `CREATE INDEX CONCURRENTLY`) **must** live in its own dedicated migration without `BEGIN;`/`COMMIT;`, relying on Layer 1 plus explicit `SET ROLE maushuu_migration_owner;` at the top and `RESET ROLE;` at the bottom. *(Wave B Migrations `#8`–`#14` require zero `CONCURRENTLY` index builds because operational tables currently hold `0` rows.)*

---

### 3. Expanded 4-Tier Authentication-Service Threat Model *(Replaces Revision 13 Section 1.4)*

Revision 14 honestly expands the threat model across four distinct trust tiers (`A`, `B`, `C1`–`C3`, `D`). **An isolated Authentication Service container reduces blast radius from business-app bugs, but does NOT eliminate all session-impersonation risk.**

| Threat Tier | Attack Surface / Compromised Component | What an Attacker Can Do | What PostgreSQL Still Enforces | Architectural Reason & Required Controls |
|---|---|---|---|---|
| **Tier A — Ordinary SQL Access or Compromised Runtime DB Credentials (`DATABASE_URL` / `<app_login_role>`)** | Arbitrary SQL execution as `maushuu_app_runtime`. | Access general business CRUD rows needed by normal app routes. | **Full DB enforcement (`42501`):** Cannot `INSERT` into `"UserSession"`, cannot call `issue_user_session(...)`, cannot `SELECT "tokenHash"`, cannot `SELECT "passwordHash"`, cannot promote `"Ingredient"` status, cannot read `"_prisma_migrations"`, cannot `SET ROLE`. | Runtime role holds zero session-issuance, hash-read, or migration privileges. |
| **Tier B — Compromised Business Application Code** | RCE, SSRF, or ORM injection in Next.js business routes (orders, menus, payments). | Execute queries permitted to `<app_login_role>` and read active request headers arriving at business routes. | **Same Tier A PG boundary holds** — *ONLY IF* business routes do **not** possess `AUTH_DATABASE_URL` / `<auth_login_role>`. *(In a single monolithic deployment holding both DSNs, business RCE escalates immediately to Tier C2.)* | Ordinary business routes must **never** receive `AUTH_DATABASE_URL` or `<auth_login_role>` credentials; separate Authentication Service container/process is required. |
| **Tier C1 — Authentication-Service Application Code Compromise** | RCE or logic flaw inside the isolated Authentication Service (`/auth/*`). | Inspect plaintext passwords on incoming `/auth/login`, call `issue_user_session(...)` via `AUTH_DATABASE_URL` for any active unlocked `mustChangePassword = false` user (including `ADMIN`) without checking Argon2id, or revoke existing sessions. | PostgreSQL still enforces: cannot `UPDATE "Ingredient"`, cannot call `verify_ingredient_conversion_factor(...)`, cannot `SELECT "UserSession"."tokenHash"`, cannot `INSERT "UserSession"` directly bypassing `"ACTIVE"` / `lockedUntil` / `mustChangePassword = false` / `AuditLog` (`AUTH_SESSION_ISSUED`), cannot read `"_prisma_migrations"`, cannot `SET ROLE`. | Because Node.js (`argon2`) verifies Argon2id outside PostgreSQL, **PostgreSQL cannot independently verify password correctness** before `issue_user_session(...)` executes. |
| **Tier C2 — Authentication-Service DB Credential Compromise (`AUTH_DATABASE_URL` / `<auth_login_role>`)** | Leaked `<auth_login_role>` password / connection string with DB network reachability. | Connect to PostgreSQL as `maushuu_auth_issuer`, read `"User"."passwordHash"` (for offline Argon2id cracking), invoke `issue_user_session(...)` for any eligible user (creating valid session hashes), revoke sessions, or read/issue `"AccountToken"`. | Same strict Tier C PostgreSQL restrictions apply (`42501` on `"Ingredient"` promotion, `verify_ingredient_conversion_factor`, `"UserSession"."tokenHash"`, direct `"UserSession"` `INSERT`, `"_prisma_migrations"`, and `SET ROLE`); every forged `issue_user_session` call leaves an immutable `AUTH_SESSION_ISSUED` row in `"AuditLog"`. | DB-level trust cannot distinguish legitimate `issue_user_session` calls from stolen `<auth_login_role>` calls without DB-native password verification or an external hardware attestation boundary. |
| **Tier C3 — Authentication-Service Container or OS Compromise** | Container breakout, `/proc` memory dump, or OS compromise on the Auth Service host. | Combines Tier C1 + Tier C2 + captures live TLS/HTTP session tokens and plaintext credentials in process RAM. | PostgreSQL still blocks `verify_ingredient_conversion_factor`, direct `"Ingredient"` promotion, `"_prisma_migrations"`, and stored `tokenHash` reads. | Host/container compromise yields total control over that service's runtime identity (`<auth_login_role>`). |
| **Tier D — Application / Edge / Auth Server Memory or OS Root Compromise** | Attacker dumps business app or reverse-proxy RAM handling live user cookies. | Steals active `ADMIN` cookies in flight during authenticated HTTP requests and replays them against `/api/.../verify` or DB `verify_ingredient_conversion_factor`. | No database privilege model can prevent replay of a valid live bearer cookie stolen from server RAM. | Requires host hardening + edge security controls. |

#### Mandatory Controls Required for Tiers C1–C3 & D
1. **Network Isolation:** Restrict PostgreSQL ingress for `<auth_login_role>` strictly to private VPC security groups / mTLS client certificates of the Authentication Service subnets (never reachable from public internet or worker/reporting pods).
2. **Secret Isolation:** Store `<auth_login_role>` (`AUTH_DATABASE_URL`) solely in the Authentication Service's dedicated KMS/Vault secret scope; rotate credentials independently from `<app_login_role>` and `<migration_login_role>`.
3. **Restricted Endpoints:** Expose only minimal auth endpoints (`/auth/login`, `/auth/register`, `/auth/activate-account`, `/auth/force-password-change`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/logout`) on the Auth Service; run zero admin/menu/order/payment routes there.
4. **Audit Monitoring & Anomaly Alerts:** Stream `"AuditLog"` (`AUTH_SESSION_ISSUED`, `AUTH_LOGIN_FAILED`, `AUTH_FORCED_PASSWORD_CHANGED`, `INGREDIENT_DENSITY_VERIFIED`, `INGREDIENT_GRAMS_PER_PIECE_VERIFIED`) to external immutable SIEM alerting on abnormal `AUTH_SESSION_ISSUED` for `ADMIN` accounts (unexpected IP/UA or missing prior UI login flow).
5. **Rate Limiting & Lockout:** Enforce per-IP and per-account rate limiting (already approved in [`AUTH_AND_RBAC_ARCHITECTURE.md`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/AUTH_AND_RBAC_ARCHITECTURE.md)) alongside Argon2 concurrency caps and the 5-failure / 15-minute lockout.
6. **Incident Response:** Pre-scripted runbook to: `(a)` rotate `<auth_login_role>` credentials & revoke active sessions (`UPDATE "UserSession" SET "revokedAt" = NOW() WHERE "revokedAt" IS NULL`), `(b)` review `AUTH_SESSION_ISSUED` + `INGREDIENT_*_VERIFIED` `AuditLog` entries in the compromise window, and `(c)` invalidate potentially tampered `Meal` / `Ingredient` statuses to `UNVERIFIED` / `NEEDS_RECALCULATION`.

---

### 4. Resolved `mustChangePassword` Consistency & Forced-Password-Change Flow

#### 4.1 Fixing Revision 13's `mustChangePassword` Inconsistency
In Revision 13, `issue_user_session(...)` checked only `status = 'ACTIVE'` and `lockedUntil`, while `authenticate_user_session(...)` and `verify_ingredient_conversion_factor(...)` also required `mustChangePassword = false`. Issuing a session that is immediately rejected on the next request breaks UX and creates orphan `"UserSession"` rows. **Revision 14 prohibits issuing any normal `"UserSession"` when `mustChangePassword = true`.**

#### 4.2 Authoritative Updated `issue_user_session(...)` DDL (Migration #8)

```sql
CREATE OR REPLACE FUNCTION issue_user_session(
  p_user_id    TEXT,
  p_token_hash TEXT,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS TABLE (
  "sessionId"         TEXT,
  "expiresAt"         TIMESTAMP(3),
  "absoluteExpiresAt" TIMESTAMP(3)
)
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_status          "UserStatus";
  v_locked_until         TIMESTAMP(3);
  v_must_change_password BOOLEAN;
  v_is_staff_or_admin    BOOLEAN := false;
  v_session_id           TEXT;
  v_now                  TIMESTAMP(3) := NOW();
  v_expires_at           TIMESTAMP(3);
  v_abs_expires_at       TIMESTAMP(3);
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVALID_SESSION_TOKEN_HASH_FORMAT' USING ERRCODE = '22023';
  END IF;

  -- [SUPERSEDED BY REVISION 15: PostgreSQL requires UPDATE privilege for FOR UPDATE on "User";
  --  Revision 15 uses PERFORM pg_advisory_xact_lock(...) + plain SELECT on "User" so verifier stays SELECT-only]
  SELECT u."status", u."lockedUntil", u."mustChangePassword"
  INTO v_user_status, v_locked_until, v_must_change_password
  FROM "User" u
  WHERE u."id" = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AUTH_USER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_user_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'AUTH_USER_NOT_ACTIVE: %', v_user_status USING ERRCODE = '42501';
  END IF;

  IF v_locked_until IS NOT NULL AND v_locked_until > v_now THEN
    RAISE EXCEPTION 'AUTH_USER_LOCKED' USING ERRCODE = '42501';
  END IF;

  IF v_must_change_password IS TRUE THEN
    RAISE EXCEPTION 'AUTH_PASSWORD_CHANGE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  -- Compute authoritative session bounds from DB-assigned roles (never client-supplied TTL)
  SELECT EXISTS (
    SELECT 1
    FROM "UserRole" ur
    JOIN "Role" r ON r."id" = ur."roleId"
    WHERE ur."userId" = p_user_id
      AND r."name" IN ('ADMIN', 'KITCHEN', 'DELIVERY', 'MANAGER', 'CUSTOMER_SUPPORT')
  ) INTO v_is_staff_or_admin;

  v_expires_at     := v_now + INTERVAL '30 days';
  v_abs_expires_at := CASE WHEN v_is_staff_or_admin
                           THEN v_now + INTERVAL '90 days'
                           ELSE v_now + INTERVAL '180 days'
                      END;
  v_session_id     := gen_random_uuid()::text;

  INSERT INTO "UserSession" (
    "id", "userId", "tokenHash", "createdAt", "expiresAt",
    "absoluteExpiresAt", "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
  ) VALUES (
    v_session_id, p_user_id, p_token_hash, v_now, v_expires_at,
    v_abs_expires_at, v_now, NULL, p_ip_address, p_user_agent
  );

  INSERT INTO "AuditLog" (
    "id", "actorId", "actorType", "action",
    "entityId", "entityType", "newValue", "ipAddress", "createdAt"
  ) VALUES (
    gen_random_uuid()::text,
    p_user_id,
    CASE WHEN v_is_staff_or_admin THEN 'STAFF' ELSE 'CUSTOMER' END,
    'AUTH_SESSION_ISSUED',
    v_session_id,
    'UserSession',
    jsonb_build_object(
      'sessionId', v_session_id,
      'expiresAt', v_expires_at,
      'absoluteExpiresAt', v_abs_expires_at
    ),
    p_ip_address,
    v_now
  );

  RETURN QUERY SELECT v_session_id, v_expires_at, v_abs_expires_at;
END;
$$ LANGUAGE plpgsql;

-- [SUPERSEDED BY REVISION 15: REVOKE/GRANT EXECUTE must execute BEFORE ALTER FUNCTION ... OWNER TO
--  as part of the 3-Phase Ownership-Transfer Procedure in Revision 15 Section 2]
ALTER FUNCTION issue_user_session(TEXT, TEXT, TEXT, TEXT) OWNER TO maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION issue_user_session(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, maushuu_app_runtime;
GRANT EXECUTE ON FUNCTION issue_user_session(TEXT, TEXT, TEXT, TEXT) TO maushuu_auth_issuer;
```

#### 4.3 Restricted Forced-Password-Change Flow *(Zero Normal Customer/Admin Access Before Completion)*
1. User submits valid email/password at `POST /auth/login` inside the Authentication Service (`<auth_login_role>` / `maushuu_auth_issuer`).
2. After Argon2id succeeds, the service checks `user.mustChangePassword`:
   - **If `false`:** Proceeds to call `issue_user_session(...)` and sets the normal HTTP session cookie.
   - **If `true`:** Does **NOT** call `issue_user_session(...)` and creates **zero** `"UserSession"` rows. Inside a DB transaction, generates a short-lived (**15-minute**), single-use CSPRNG forced-change token stored **only** as a SHA-256 `tokenHash` in existing **`AccountToken`** (`type = 'PASSWORD_RESET'`, `expiresAt = NOW() + 15 minutes`, `usedAt = NULL`), logs `AUTH_FORCED_PASSWORD_CHALLENGE_ISSUED` in `"AuditLog"`, and returns HTTP `403` (`PASSWORD_CHANGE_REQUIRED`) with the single-use challenge token (`Cache-Control: no-store`).
3. **Restricted Scope Isolation:** Because no `"UserSession"` row exists, `authenticate_user_session(...)` and `verify_ingredient_conversion_factor(...)` reject the challenge token (`SQLSTATE 42501`), and all normal customer, kitchen, manager, and admin routes refuse access.
4. **Password Update Transaction (`POST /auth/force-password-change`):**
   - Authentication Service validates the new password against complexity rules (and ensures it differs from current password), hashes it with Argon2id (`64 MiB`), and executes a transaction as `maushuu_auth_issuer`:
     1. Atomically consumes the `AccountToken` (`UPDATE "AccountToken" SET "usedAt" = NOW() WHERE "tokenHash" = $1 AND "type" = 'PASSWORD_RESET' AND "usedAt" IS NULL AND "expiresAt" > NOW() RETURNING "userId"`).
     2. Updates `"User"` setting `"passwordHash" = newHash`, `"mustChangePassword" = false`, `"passwordChangedAt" = NOW()`, `"updatedAt" = NOW()`.
     3. Revokes any lingering sessions via `UPDATE "UserSession" SET "revokedAt" = NOW() WHERE "userId" = $userId AND "revokedAt" IS NULL`.
     4. Inserts `AUTH_FORCED_PASSWORD_CHANGED` into `"AuditLog"`.
5. **Re-Authentication Required:** Only after Step 4 commits (`mustChangePassword = false`) may the user authenticate normally at `/auth/login` (or explicitly continue in the login transaction) and receive a normal `"UserSession"` via `issue_user_session(...)`.

---

### 5. Updated Staging/Security Scenarios (`N24`, `N26`) & New `Scenario N27` *(Documentation Only)*

1. **Scenario N24 *(Updated Revision 14)* — Complete Staging Migration Transaction & `_prisma_migrations` Validation:**
   - **Setup:** Dedicated disposable staging DB provisioned per Revision 13 Section 2.4 + Revision 14 Section 1.1 (`ALTER ROLE <migration_login_role> IN DATABASE "meal_service_staging" SET role = 'maushuu_migration_owner'`), testing both `(a)` a fresh empty database (`_prisma_migrations` absent) and `(b)` an existing DB carrying Migrations `#1`–`#7` (`_prisma_migrations` transferred to `maushuu_migration_owner`).
   - **Execution Identity:** CI/CD runner invoking `npx prisma migrate deploy --config prisma7.config.ts` with `DATABASE_URL=<migration_login_role>` over a direct non-pooled PostgreSQL 18 connection.
   - **Action:**
     1. Verify initial connection state (`V6`): `session_user = '<migration_login_role>'`, `current_user = 'maushuu_migration_owner'`.
     2. Apply Wave B Migration #8 wrapped in explicit `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`.
     3. Run `V5-Rev14` and `V7` to verify object ownership (`pg_tables`, `pg_proc`), `"_prisma_migrations"` ownership + `REVOKE ALL`, and `ALTER DEFAULT PRIVILEGES` on new Wave B tables.
     4. Apply a deliberately failing synthetic test migration wrapped in `BEGIN; SET LOCAL ROLE maushuu_migration_owner; CREATE TABLE tmp_rollback_check(id int); SELECT 1/0; COMMIT;` and verify rollback.
   - **Expected Result:** Both fresh (`a`) and existing (`b`) paths record Migration #8 in `public."_prisma_migrations"` owned by `maushuu_migration_owner`; `session_user` stays `<migration_login_role>` and `current_user` stays `maushuu_migration_owner`; every Wave B table, trigger, sequence, and `"_prisma_migrations"` is owned by `maushuu_migration_owner` (`verify_ingredient_conversion_factor`, `authenticate_user_session`, `issue_user_session` owned by `maushuu_conversion_verifier`); `ALTER DEFAULT PRIVILEGES` grants DML to `maushuu_app_runtime` on new normal tables while explicit `REVOKE` locks `"_prisma_migrations"`, `"Ingredient"` protected columns, `"User"."passwordHash"`, and `"UserSession"."tokenHash"`; failing migration rolls back completely (`tmp_rollback_check` does NOT exist); `<app_login_role>` and `<auth_login_role>` both receive **`SQLSTATE 42501`** querying `"_prisma_migrations"`.
   - **Cleanup:** Drop/reset disposable staging DB (never run against production audit DB).

2. **Scenario N26 *(Updated Revision 14 — Complete 5-Part `<auth_login_role>` Verification)*:**
   - **Setup:** Active `User` with existing active `"UserSession"` (`revokedAt IS NULL`) and unverified `Ingredient` (`densityGramsPerMl = 0.9200`, `densitySource = 'USDA'`).
   - **Execution Identity:** Connected strictly as `<auth_login_role>` (`maushuu_auth_issuer`).
   - **Action (5 Sub-Tests):**
     1. Execute `UPDATE "UserSession" SET "revokedAt" = NOW() WHERE "userId" = :targetUserId AND "revokedAt" IS NULL;`.
     2. Execute `INSERT INTO "UserSession" ("id", "userId", "tokenHash", "expiresAt", "absoluteExpiresAt") VALUES (...);`.
     3. Execute `SELECT "tokenHash" FROM "UserSession";`.
     4. Execute `SELECT * FROM verify_ingredient_conversion_factor(:ingId, 'DENSITY', 0.9200, 'USDA', 'any-token', NULL);` and `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED';`.
     5. Execute `SELECT * FROM public."_prisma_migrations";` and `SET ROLE maushuu_conversion_verifier;`.
   - **Expected Result:** Sub-test **(1) SUCCEEDS** (`revokedAt` is populated and subsequent `authenticate_user_session` rejects that session); Sub-tests **(2), (3), (4), and (5) ALL FAIL** immediately with **`SQLSTATE 42501`**.
   - **Cleanup:** `ROLLBACK;`.

3. **Scenario N27 *(New Revision 14)* — `mustChangePassword = true` Rejection, Restricted Password Change & Post-Change Session Issuance:**
   - **Setup:** Seed an `ACTIVE` staff `User` (`ADMIN` or `KITCHEN`) with valid Argon2id `passwordHash`, `mustChangePassword = true`, `lockedUntil = NULL`, and an unverified `Ingredient`.
   - **Execution Identity:** Authentication Service (`<auth_login_role>` / `maushuu_auth_issuer`) and Business Runtime (`<app_login_role>` / `maushuu_app_runtime`).
   - **Action & Expected Result:**
     1. User submits valid current password at `POST /auth/login` → Authentication Service verifies Argon2id, sees `mustChangePassword = true`, does **not** issue a normal session (and even calling `issue_user_session(...)` directly as `<auth_login_role>` aborts with **`SQLSTATE 42501` (`AUTH_PASSWORD_CHANGE_REQUIRED`)**). Querying `"UserSession"` confirms **0** rows were created. Challenge returns single-use restricted `AccountToken` (`PASSWORD_RESET`, 15m TTL).
     2. User attempts to pass the restricted challenge token to `authenticate_user_session(...)` or `verify_ingredient_conversion_factor(...)` via `<app_login_role>` → both return empty / fail **`SQLSTATE 42501` (`UNAUTHENTICATED_SESSION`)** — zero normal customer or admin access granted.
     3. User completes restricted `POST /auth/force-password-change` as `<auth_login_role>` → atomically sets `AccountToken.usedAt = NOW()`, updates `User.passwordHash` to new Argon2id digest, sets `mustChangePassword = false`, revokes any prior sessions, and writes `AuditLog` (`AUTH_FORCED_PASSWORD_CHANGED`).
     4. User authenticates again via `/auth/login` with the new password → `<auth_login_role>` calls `issue_user_session(...)` and **now succeeds**, inserting 1 `"UserSession"` row; `authenticate_user_session(newRawToken)` returns valid metadata (and if `ADMIN`, `verify_ingredient_conversion_factor` succeeds).
   - **Cleanup:** `ROLLBACK;`.

---

### 6. Document Revision History Summary (Revisions 1–14)

| Revision | Summary of Additions & Corrections | Status |
|---|---|---|
| **Revisions 1–12** | Core schema design, webhook idempotency & claim-lease, Menu Option B + publication guard, FEFO shortage block, `Tax` XOR, INR-only payments, provenance + `DEC-TO-TASTE-01`, bidirectional invalidation, `trg_ingredient_conversion_guard`, raw-token SHA-256 verification (`authenticate_user_session` / `verify_ingredient_conversion_factor`), `prisma/seed.ts` RBAC audit, `N1`–`N17` | Valid core baseline preserved; superseded details clearly marked |
| **Revision 13** | Isolated session issuance (`maushuu_auth_issuer` + `issue_user_session`), executable Prisma 7 role switching (`ALTER ROLE ... SET role`), `_prisma_migrations` lockdown, `N18`–`N26` | Valid core preserved; `"UserSession"` `GRANT`/`REVOKE` ordering, PG migration transaction claim, 3-tier threat model & `mustChangePassword` gap **superseded by Revision 14** |
| **Revision 14** | Strict `REVOKE ALL` → per-role `GRANT`s on `"UserSession"`, explicit `BEGIN; SET LOCAL ROLE ...; COMMIT;` Prisma 7 transactions, 4-tier threat model (`A, B, C1–C3, D`), `mustChangePassword = false` gate + `N27` | Valid core preserved; missing verifier `"User"` `SELECT` restoration, `"User" FOR UPDATE` & `ALTER FUNCTION OWNER TO` membership/schema `CREATE` transfer **superseded by Revision 15** |

---

## Final Technical Review – Revision 15

Revision 15 resolves the two remaining PostgreSQL permission blockers from Revision 14—**Issue 1 (restoring minimal `"User"` `SELECT` privileges for `maushuu_conversion_verifier` inside one authoritative final permission block)** and **Issue 2 (making `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` genuinely executable under PostgreSQL 18 via a 3-phase ownership-transfer and cleanup workflow)**—while preserving **all** valid Revision 14 decisions (`UserSession` `REVOKE ALL` before per-role `GRANT`s, `maushuu_auth_issuer` session revocation, no direct `UserSession` `INSERT` or `tokenHash` `SELECT` for runtime/auth, `mustChangePassword = false` enforcement & restricted forced-password-change flow, explicit `BEGIN; ... COMMIT;` Prisma 7 migration transactions, connection-start role configuration, `"_prisma_migrations"` ownership & lockdown, 4-tier Auth-Service threat model, Wave B `#8`–`#13`, deferred Wave C `#14`, all 5 locked Business Decisions, Menu Option B, `DAILY_FULFILLMENT` idempotency, FEFO shortage block, INR-only payments, webhook claim-and-lease recovery, nutrition provenance, `DEC-TO-TASTE-01`, state-specific yield factors, and `prisma/seed.ts` RBAC mappings).

---

### 1. Issue 1 Resolution — Minimal `"User"` `SELECT` for `maushuu_conversion_verifier` & Single Authoritative Final Permission Block

#### 1.1 Exact `"User"` Column Dependencies & Replacement of `"User" FOR UPDATE`
In Revision 14, `REVOKE ALL ON TABLE "User" FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;` stripped `maushuu_conversion_verifier`'s `"User"` `SELECT` access without restoring it, causing all three `SECURITY DEFINER` functions (`authenticate_user_session`, `verify_ingredient_conversion_factor`, `issue_user_session`) to fail with `SQLSTATE 42501`.

Column-by-column audit of all three functions shows their **exact** `"User"` column needs:
- **`authenticate_user_session(TEXT)`:** `u."id"`, `u."status"`, `u."lockedUntil"`, `u."mustChangePassword"`.
- **`verify_ingredient_conversion_factor(...)`:** `u."id"`, `u."status"`, `u."lockedUntil"`, `u."mustChangePassword"`.
- **`issue_user_session(...)`:** `u."id"`, `u."status"`, `u."lockedUntil"`, `u."mustChangePassword"` (**NO `"passwordHash"` needed in PostgreSQL** because Argon2id verification occurs in the Authentication Service).
- **Eliminating `"User" FOR UPDATE` Privilege Conflict:** PostgreSQL 18 requires `UPDATE` privilege on at least one column to run `SELECT ... FROM "User" FOR UPDATE`. To keep `maushuu_conversion_verifier` strictly **read-only (`SELECT` on 4 columns ONLY)** on `"User"`, Revision 15 updates `issue_user_session(...)` to serialize per-user session issuance via `PERFORM pg_advisory_xact_lock(hashtext('user:session_guard:' || p_user_id));` (coordinating with future suspension/password-change handlers) followed by a plain read-only `SELECT`:

```sql
-- Authoritative Revision 15 lookup inside issue_user_session() (replaces FOR UPDATE on "User")
PERFORM pg_advisory_xact_lock(hashtext('user:session_guard:' || p_user_id));

SELECT u."status", u."lockedUntil", u."mustChangePassword"
INTO v_user_status, v_locked_until, v_must_change_password
FROM "User" u
WHERE u."id" = p_user_id;
```

#### 1.2 Final Authoritative `"User"` Permission Matrix *(Verified Goal State)*

| Role | `SELECT` Columns on `"User"` | `INSERT` | `UPDATE` Columns on `"User"` | `DELETE` |
|---|---|---|---|---|
| **`PUBLIC`** | None | Denied | None | Denied |
| **`maushuu_app_runtime`** | `"id"`, `"email"`, `"phone"`, `"status"`, `"mustChangePassword"`, `"passwordChangedAt"`, `"lastLoginAt"`, `"failedLoginAttempts"`, `"lockedUntil"`, `"emailVerifiedAt"`, `"phoneVerifiedAt"`, `"createdAt"`, `"updatedAt"` *(**NO** `"passwordHash"`)* | `"id"`, `"email"`, `"phone"`, `"status"`, `"mustChangePassword"`, `"emailVerifiedAt"`, `"phoneVerifiedAt"`, `"createdAt"`, `"updatedAt"` *(no `"passwordHash"`)* | `"email"`, `"phone"`, `"status"`, `"mustChangePassword"`, `"lastLoginAt"`, `"emailVerifiedAt"`, `"phoneVerifiedAt"`, `"updatedAt"` *(no `"passwordHash"`)* | **Denied** |
| **`maushuu_auth_issuer`** | `"id"`, `"email"`, `"passwordHash"`, `"status"`, `"mustChangePassword"`, `"passwordChangedAt"`, `"lastLoginAt"`, `"failedLoginAttempts"`, `"lockedUntil"` *(explicit columns including `"passwordHash"` for Argon2id verification)* | **Denied** *(account onboarding provisioning uses dedicated admin/registration endpoints or `AccountToken` setup)* | `"failedLoginAttempts"`, `"lockedUntil"`, `"lastLoginAt"`, `"passwordHash"`, `"passwordChangedAt"`, `"mustChangePassword"`, `"status"`, `"updatedAt"` | **Denied** |
| **`maushuu_conversion_verifier`** | **`"id"`, `"status"`, `"lockedUntil"`, `"mustChangePassword"`** ONLY *(**NO** `"passwordHash"`)* | **Denied** | **Denied** *(uses `pg_advisory_xact_lock`, zero `FOR UPDATE` on `"User"`)* | **Denied** |

---

### 2. Issue 2 Resolution — Executable 3-Phase Function Ownership-Transfer & Cleanup Procedure

#### 2.1 PostgreSQL 18 Actual Requirements for `ALTER FUNCTION ... OWNER TO`
When a non-superuser role (`maushuu_migration_owner`) executes:
```sql
ALTER FUNCTION public.authenticate_user_session(TEXT) OWNER TO maushuu_conversion_verifier;
```
PostgreSQL enforces **all three** requirements simultaneously:
1. **Current Owner:** The executing role (`maushuu_migration_owner`) must own the function (`maushuu_migration_owner` creates it inside Migration #8).
2. **Membership With `SET` Privilege:** `maushuu_migration_owner` must be a direct or indirect member of `maushuu_conversion_verifier` with **`SET TRUE`** (able to `SET ROLE maushuu_conversion_verifier`).
3. **Target Owner Schema `CREATE` Privilege:** `maushuu_conversion_verifier` must hold **`CREATE` privilege on schema `public`** at the moment `ALTER FUNCTION ... OWNER TO` executes (`USAGE` alone fails with `ERROR: permission denied for schema public`).

Additionally, **`REVOKE ALL ON FUNCTION ...` and `GRANT EXECUTE ON FUNCTION ...` must run BEFORE `ALTER FUNCTION ... OWNER TO`**, while `maushuu_migration_owner` still owns the functions (PostgreSQL preserves function ACLs across ownership transfer, so `maushuu_migration_owner` needs zero post-transfer function privileges).

#### 2.2 Complete 3-Phase Executable Deployment & Cleanup Procedure *(Zero Residual Privileges)*

##### Phase 1 — Pre-Migration DBA / Provisioning Admin Grant Window *(Runs Immediately Before Migration #8)*
Executed once by the infrastructure/provisioning admin (`LOGIN` superuser/bootstrap admin, **NOT** stored in app or migration runtime):

```sql
-- Provision the 4 NOLOGIN NOINHERIT roles + external LOGIN roles (credentials omitted)
-- Note: maushuu_conversion_verifier remains NOLOGIN NOINHERIT; maushuu_app_runtime & maushuu_auth_issuer receive ZERO verifier membership.
GRANT maushuu_conversion_verifier TO maushuu_migration_owner
  WITH INHERIT FALSE, SET TRUE, ADMIN FALSE;

-- Temporary schema CREATE required by PostgreSQL for ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier
GRANT CREATE ON SCHEMA public TO maushuu_conversion_verifier;
```
*(Why safe: `ADMIN FALSE` prevents `maushuu_migration_owner` from granting `maushuu_conversion_verifier` to `maushuu_app_runtime` or `maushuu_auth_issuer`; `maushuu_conversion_verifier` stays `NOLOGIN`, and runtime/auth containers never hold `<migration_login_role>`.)*

##### Phase 2 — Migration #8 Transaction (`BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`)
Executed by `<migration_login_role>` via `npx prisma migrate deploy --config prisma7.config.ts` (Layer 1 connection-start `ALTER ROLE <migration_login_role> IN DATABASE "meal_service" SET role = 'maushuu_migration_owner';` active):

```sql
BEGIN;

SET LOCAL ROLE maushuu_migration_owner;

DO $$
BEGIN
  IF CURRENT_USER <> 'maushuu_migration_owner' THEN
    RAISE EXCEPTION 'Migration #8 must run as maushuu_migration_owner (got %)', CURRENT_USER
      USING ERRCODE = '42501';
  END IF;
END $$;

-- [SUPERSEDED BY REVISION 16: Descriptive Step 2A & Step 2B placeholders below are replaced by complete executable PostgreSQL 18 SQL
--  with SET search_path = pg_catalog, public and explicit schema qualification in Revision 16 Section 2.]
-- [Step 2A] Create/alter Wave B2 tables, constraints, and trigger functions
-- (fn_ingredient_conversion_guard & fn_ingredient_conversion_invalidate_meals STAY owned by maushuu_migration_owner)
-- [Step 2B] Create the 3 SECURITY DEFINER functions as maushuu_migration_owner:
--   - authenticate_user_session(TEXT)
--   - verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
--   - issue_user_session(TEXT, TEXT, TEXT, TEXT)  [using pg_advisory_xact_lock + plain SELECT on "User"]

-- [Step 2C] Lock EXECUTE privileges BEFORE transferring function ownership
REVOKE ALL ON FUNCTION public.fn_ingredient_conversion_guard()
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
REVOKE ALL ON FUNCTION public.fn_ingredient_conversion_invalidate_meals()
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;

REVOKE ALL ON FUNCTION public.authenticate_user_session(TEXT)
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
GRANT EXECUTE ON FUNCTION public.authenticate_user_session(TEXT)
  TO maushuu_app_runtime;

REVOKE ALL ON FUNCTION public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
GRANT EXECUTE ON FUNCTION public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  TO maushuu_app_runtime;

REVOKE ALL ON FUNCTION public.issue_user_session(TEXT, TEXT, TEXT, TEXT)
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
GRANT EXECUTE ON FUNCTION public.issue_user_session(TEXT, TEXT, TEXT, TEXT)
  TO maushuu_auth_issuer;

-- [Step 2D] Transfer ownership of the 3 SECURITY DEFINER functions to maushuu_conversion_verifier
-- (Succeeds because maushuu_migration_owner currently owns them, has SET TRUE membership, and verifier temporarily holds schema CREATE)
ALTER FUNCTION public.authenticate_user_session(TEXT)
  OWNER TO maushuu_conversion_verifier;
ALTER FUNCTION public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  OWNER TO maushuu_conversion_verifier;
ALTER FUNCTION public.issue_user_session(TEXT, TEXT, TEXT, TEXT)
  OWNER TO maushuu_conversion_verifier;

-- [Step 2E] SINGLE AUTHORITATIVE FINAL PERMISSION BLOCK (REVOKE ALL FIRST -> Per-Role GRANTs AFTER; zero trailing revokes)
-- [SUPERSEDED BY REVISION 18: Ownership transfer of _prisma_migrations must run in Phase 1 as DBA/current owner;
--  Phase 2 asserts existing ownership instead of attempting ALTER TABLE ... OWNER TO under SET LOCAL ROLE.]
ALTER TABLE IF EXISTS public."_prisma_migrations" OWNER TO maushuu_migration_owner;
REVOKE ALL ON TABLE public."_prisma_migrations"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

-- 1) "User" (restores maushuu_conversion_verifier 4-column read-only SELECT; keeps passwordHash hidden from app_runtime)
REVOKE ALL ON TABLE "User"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "email", "phone", "status", "mustChangePassword", "passwordChangedAt",
  "lastLoginAt", "failedLoginAttempts", "lockedUntil", "emailVerifiedAt", "phoneVerifiedAt",
  "createdAt", "updatedAt"
) ON TABLE "User" TO maushuu_app_runtime;
GRANT INSERT (
  "id", "email", "phone", "status", "mustChangePassword",
  "emailVerifiedAt", "phoneVerifiedAt", "createdAt", "updatedAt"
) ON TABLE "User" TO maushuu_app_runtime;
GRANT UPDATE (
  "email", "phone", "status", "mustChangePassword", "lastLoginAt",
  "emailVerifiedAt", "phoneVerifiedAt", "updatedAt"
) ON TABLE "User" TO maushuu_app_runtime;

GRANT SELECT (
  "id", "email", "passwordHash", "status", "mustChangePassword",
  "passwordChangedAt", "lastLoginAt", "failedLoginAttempts", "lockedUntil"
) ON TABLE "User" TO maushuu_auth_issuer;
GRANT UPDATE (
  "failedLoginAttempts", "lockedUntil", "lastLoginAt",
  "passwordHash", "passwordChangedAt", "mustChangePassword", "status", "updatedAt"
) ON TABLE "User" TO maushuu_auth_issuer;

GRANT SELECT ("id", "status", "lockedUntil", "mustChangePassword")
  ON TABLE "User" TO maushuu_conversion_verifier;

-- 2) "UserSession"
REVOKE ALL ON TABLE "UserSession"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "userId", "createdAt", "expiresAt", "absoluteExpiresAt",
  "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
) ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT UPDATE ("lastUsedAt", "revokedAt", "expiresAt") ON TABLE "UserSession" TO maushuu_app_runtime;
GRANT DELETE ON TABLE "UserSession" TO maushuu_app_runtime;

GRANT SELECT ("id", "userId", "revokedAt") ON TABLE "UserSession" TO maushuu_auth_issuer;
GRANT UPDATE ("revokedAt") ON TABLE "UserSession" TO maushuu_auth_issuer;

GRANT SELECT, INSERT ON TABLE "UserSession" TO maushuu_conversion_verifier;

-- 3) "AccountToken"
REVOKE ALL ON TABLE "AccountToken"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT ("id", "userId", "type", "expiresAt", "usedAt", "createdAt") ON TABLE "AccountToken" TO maushuu_app_runtime;
GRANT SELECT, INSERT, UPDATE ("usedAt") ON TABLE "AccountToken" TO maushuu_auth_issuer;

-- 4) "Ingredient"
REVOKE ALL ON TABLE "Ingredient"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT, INSERT, DELETE ON TABLE "Ingredient" TO maushuu_app_runtime;
GRANT UPDATE (
  -- [SUPERSEDED BY REVISION 16: "Ingredient" has no "description" column in prisma/schema.prisma or Section 6.2; removed in Revision 16 Section 2 Step 2E]
  "name", "description", "isActive", "updatedAt",
  "baseUnit", "brandName", "category",
  "caloriesPer100", "proteinPer100", "carbsPer100", "fatPer100", "fibrePer100",
  "nutritionBasisState", "nutritionStatus", "nutritionSource",
  "densityGramsPerMl", "densitySource",
  "gramsPerPiece", "gramsPerPieceSource",
  "expectedWastagePct"
) ON TABLE "Ingredient" TO maushuu_app_runtime;
GRANT SELECT ON TABLE "Ingredient" TO maushuu_conversion_verifier;
GRANT UPDATE ("densityStatus", "gramsPerPieceStatus", "updatedAt") ON TABLE "Ingredient" TO maushuu_conversion_verifier;

-- 5) RBAC Lookup Tables & "AuditLog"
REVOKE ALL ON TABLE "UserRole", "Role", "RolePermission", "Permission"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT ON TABLE "UserRole", "Role", "RolePermission", "Permission" TO maushuu_app_runtime;
GRANT SELECT ON TABLE "UserRole", "Role" TO maushuu_auth_issuer;
GRANT SELECT ON TABLE "UserRole", "Role", "RolePermission", "Permission" TO maushuu_conversion_verifier;

REVOKE ALL ON TABLE "AuditLog"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT, INSERT ON TABLE "AuditLog" TO maushuu_app_runtime;
GRANT INSERT ON TABLE "AuditLog" TO maushuu_auth_issuer;
GRANT INSERT ON TABLE "AuditLog" TO maushuu_conversion_verifier;

COMMIT;
```

##### Phase 3 — Immediate Post-Migration DBA Cleanup *(Runs Immediately After Migration #8)*
Executed by the infrastructure/provisioning admin immediately after `prisma migrate deploy` finishes Migration #8:

```sql
REVOKE CREATE ON SCHEMA public FROM maushuu_conversion_verifier;
REVOKE maushuu_conversion_verifier FROM maushuu_migration_owner;
```

- **Resulting Post-Migration State:** `maushuu_conversion_verifier` retains **zero** members (`0` rows in `pg_auth_members`), retains `USAGE`-only on schema `public` (`CREATE = false`), remains `NOLOGIN NOINHERIT`, and owns the 3 `SECURITY DEFINER` verification/issuance functions. `maushuu_migration_owner` can **no longer** `SET ROLE maushuu_conversion_verifier` (`SQLSTATE 42501`). Migrations `#9`–`#14` execute cleanly without any verifier membership or schema `CREATE`.

---

### 3. Authoritative Post-Deployment Verification Queries (`V5-Rev15` & `V8-Rev15`) *(SUPERSEDED BY REVISION 16 — Expanded into `V5-Rev16` [`V5A`/`V5B`/`V5C`] & `V8-Rev16` [`V8A`/`V8B`] in Revision 16 Section 3)*

```sql
-- V5-Rev15: Verify final effective table, column, and function privileges match matrices
SELECT
  has_column_privilege('maushuu_conversion_verifier', '"User"', 'id', 'SELECT')                 AS verifier_user_id,         -- MUST BE true
  has_column_privilege('maushuu_conversion_verifier', '"User"', 'status', 'SELECT')             AS verifier_user_status,     -- MUST BE true
  has_column_privilege('maushuu_conversion_verifier', '"User"', 'lockedUntil', 'SELECT')        AS verifier_user_locked,     -- MUST BE true
  has_column_privilege('maushuu_conversion_verifier', '"User"', 'mustChangePassword', 'SELECT') AS verifier_user_must_chg,   -- MUST BE true
  has_column_privilege('maushuu_conversion_verifier', '"User"', 'passwordHash', 'SELECT')       AS verifier_user_pwhash,     -- MUST BE false
  has_column_privilege('maushuu_app_runtime', '"User"', 'passwordHash', 'SELECT')               AS runtime_user_pwhash,      -- MUST BE false
  has_column_privilege('maushuu_auth_issuer', '"User"', 'passwordHash', 'SELECT')               AS auth_user_pwhash,         -- MUST BE true
  has_table_privilege('maushuu_app_runtime', '"UserSession"', 'INSERT')                         AS runtime_insert_session,   -- MUST BE false
  has_column_privilege('maushuu_app_runtime', '"UserSession"', 'tokenHash', 'SELECT')           AS runtime_select_tokenhash, -- MUST BE false
  has_column_privilege('maushuu_auth_issuer', '"UserSession"', 'revokedAt', 'UPDATE')           AS auth_update_revoked,      -- MUST BE true
  has_table_privilege('maushuu_auth_issuer', '"UserSession"', 'INSERT')                         AS auth_insert_session,      -- MUST BE false
  has_table_privilege('maushuu_app_runtime', '"_prisma_migrations"', 'SELECT')                  AS runtime_prisma_mig,       -- MUST BE false
  has_table_privilege('maushuu_auth_issuer', '"_prisma_migrations"', 'SELECT')                  AS auth_prisma_mig;          -- MUST BE false

-- V8-Rev15: Verify Phase 3 cleanup removed ALL verifier membership & schema CREATE, and verify exact function owners
SELECT
  has_schema_privilege('maushuu_conversion_verifier', 'public', 'CREATE') AS verifier_has_schema_create, -- MUST BE false
  (SELECT rolcanlogin FROM pg_roles WHERE rolname = 'maushuu_conversion_verifier') AS verifier_can_login, -- MUST BE false
  (SELECT COUNT(*) FROM pg_auth_members am
   JOIN pg_roles r ON r.oid = am.roleid
   WHERE r.rolname = 'maushuu_conversion_verifier')                       AS verifier_member_count,      -- MUST BE 0
  pg_has_role('maushuu_migration_owner', 'maushuu_conversion_verifier', 'MEMBER') AS mig_in_verifier,    -- MUST BE false
  pg_has_role('maushuu_app_runtime',     'maushuu_conversion_verifier', 'MEMBER') AS app_in_verifier,    -- MUST BE false
  pg_has_role('maushuu_auth_issuer',     'maushuu_conversion_verifier', 'MEMBER') AS auth_in_verifier;   -- MUST BE false
```

---

### 4. New Validation Scenarios (`N28`–`N30`) & Requirements `A`–`J` Traceability Matrix

1. **Scenario N28 *(New Revision 15)* — `"User"` Least-Privilege Verification & `SECURITY DEFINER` Execution Audit:**
   - **Setup:** Post-Migration #8 database with seeded RBAC (`ADMIN`, `KITCHEN`, `CUSTOMER`) and active `ADMIN` + `CUSTOMER` users.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`), `<auth_login_role>` (`maushuu_auth_issuer`), and `SECURITY DEFINER` calls owned by `maushuu_conversion_verifier`.
   - **Action & Expected Result:**
     - *(Requirement A)* `V5-Rev15` proves `maushuu_conversion_verifier` holds `SELECT` on `"id"`, `"status"`, `"lockedUntil"`, `"mustChangePassword"` and `false` on `"passwordHash"`.
     - *(Requirement B)* `SELECT "passwordHash" FROM "User"` as `<app_login_role>` fails **`SQLSTATE 42501`**.
     - *(Requirement C)* `<auth_login_role>` reads auth columns for Argon2id verification, updates lockout/password fields, revokes `"UserSession"."revokedAt"`, and fails **`42501`** on `"User"` `DELETE`, direct `"UserSession"` `INSERT`, or `"Ingredient"` mutations.
     - *(Requirements D, E, F)* Under real owner `maushuu_conversion_verifier`: `issue_user_session(...)` issues sessions for authenticated `ADMIN`/`CUSTOMER` (using `pg_advisory_xact_lock`, zero `FOR UPDATE` failure), `authenticate_user_session(rawToken)` returns safe session metadata, and `verify_ingredient_conversion_factor(...)` promotes `"Ingredient"` when supplied a live `ADMIN` (`MANAGE:kitchen.bom_ingredients`) raw token.
   - **Cleanup:** `ROLLBACK;`.

2. **Scenario N29 *(New Revision 15)* — 3-Phase Function Ownership Transfer & Post-Migration Privilege Cleanup:**
   - **Setup:** Disposable staging DB executing Phase 1 (DBA grants `SET TRUE, ADMIN FALSE` + schema `CREATE`) → Phase 2 (Migration #8 inside `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;` by `<migration_login_role>`) → Phase 3 (DBA cleanup `REVOKE CREATE` + `REVOKE maushuu_conversion_verifier FROM maushuu_migration_owner`).
   - **Execution Identity:** `<migration_login_role>` (post-Phase 3), `<app_login_role>`, and `<auth_login_role>`.
   - **Action & Expected Result:**
     - *(Requirement G)* Phase 2 completes without `"must be able to SET ROLE"` or `"does not have CREATE privilege on schema public"` errors; `pg_proc.proowner` is `maushuu_conversion_verifier` for the 3 `SECURITY DEFINER` functions and `maushuu_migration_owner` for the 2 trigger functions.
     - *(Requirements H & I)* Post-Phase 3, `SET ROLE maushuu_conversion_verifier;` executed by `maushuu_migration_owner`, `<app_login_role>` (`maushuu_app_runtime`), and `<auth_login_role>` (`maushuu_auth_issuer`) ALL fail **`SQLSTATE 42501`**; `V8-Rev15` confirms `verifier_member_count = 0` and `verifier_has_schema_create = false`.
   - **Cleanup:** Drop/reset disposable staging DB.

3. **Scenario N30 *(New Revision 15)* — End-to-End Effective Privilege Matrix Reconciliation:**
   - **Setup & Execution Identity:** Run `V1`, `V2`, `V3`, `V4`, `V5-Rev15`, `V6`, `V7`, and `V8-Rev15` on post-Migration #8 DB.
   - **Expected Result:** *(Requirement J)* Every boolean privilege check (`"User"`, `"UserSession"`, `"Ingredient"`, `"AccountToken"`, `"AuditLog"`, `"_prisma_migrations"`, function owners, `PUBLIC` execute = `false`, and role memberships) matches the Revision 14–15 permission matrices 100%, with zero overriding trailing revokes.
   - **Cleanup:** Read-only catalog queries only.

#### Requirements `A`–`J` Coverage Matrix

| Req ID | Verification Requirement | Proven By |
|---|---|---|
| **A** | `maushuu_conversion_verifier` can `SELECT` required `"User"` columns (`id, status, lockedUntil, mustChangePassword`) | `V5-Rev15` + `Scenario N28` |
| **B** | `maushuu_app_runtime` cannot `SELECT "User"."passwordHash"` (`42501`) | `V5-Rev15` + `Scenario N25` + `Scenario N28` |
| **C** | `maushuu_auth_issuer` retains only approved `"User"` & `"UserSession"` revocation permissions | `V5-Rev15` + `Scenario N26` + `Scenario N28` |
| **D** | `authenticate_user_session(...)` executes under actual owner `maushuu_conversion_verifier` | `V4` + `Scenario N20` + `Scenario N28` |
| **E** | `verify_ingredient_conversion_factor(...)` executes under `maushuu_conversion_verifier` for `ADMIN` (`MANAGE:kitchen.bom_ingredients`) | `V4` + `Scenario N14` + `Scenario N21` + `Scenario N28` |
| **F** | `issue_user_session(...)` executes under `maushuu_conversion_verifier` (with `pg_advisory_xact_lock`, zero `"User" FOR UPDATE` error) | `V4` + `Scenario N20` + `Scenario N21` + `Scenario N28` |
| **G** | 3-phase function ownership transfer succeeds under migration identity | `Scenario N29` |
| **H** | `maushuu_migration_owner` retains zero verifier membership/privileges after Phase 3 cleanup | `V8-Rev15` + `Scenario N29` |
| **I** | Neither `maushuu_app_runtime` nor `maushuu_auth_issuer` can `SET ROLE maushuu_conversion_verifier` (`42501`) | `V8-Rev15` + `Scenario N16` + `Scenario N26` + `Scenario N29` |
| **J** | Final effective PostgreSQL privileges match documented matrices | `V5-Rev15` + `V8-Rev15` + `Scenario N30` |

---

### 5. Document Revision History Summary (Revisions 1–15)

| Revision | Summary of Additions & Corrections | Status |
|---|---|---|
| **Revisions 1–13** | Core schema design, webhook idempotency/claim-lease, Menu Option B + publication guard, FEFO shortage block, `Tax` XOR, INR-only payments, provenance + `DEC-TO-TASTE-01`, bidirectional invalidation, `trg_ingredient_conversion_guard`, raw-token SHA-256 verification, `prisma/seed.ts` audit, isolated `maushuu_auth_issuer`, `N1`–`N26` | Valid core baseline preserved; superseded details marked |
| **Revision 14** | Grant-ordered `"UserSession"`, explicit `BEGIN; SET LOCAL ROLE ...; COMMIT;` Prisma 7 migration transactions, 4-tier threat model (`A, B, C1–C3, D`), `mustChangePassword = false` gate + `N27` | Valid core preserved; missing verifier `"User"` `SELECT`, `"User" FOR UPDATE`, and `ALTER FUNCTION OWNER TO` transfer prerequisites **superseded by Revision 15** |
| **Revision 15** | Single Authoritative Final Permission Block restoring `maushuu_conversion_verifier` read-only `SELECT` on `"User"` (`id, status, lockedUntil, mustChangePassword`), replacing `"User" FOR UPDATE` with `pg_advisory_xact_lock`, executable 3-phase `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` + Phase 3 cleanup, `V5-Rev15` / `V8-Rev15`, Scenarios `N28`–`N30` + Matrix `A`–`J` | Valid 3-phase ownership-transfer baseline preserved; `search_path = public, pg_temp`, descriptive `Step 2A`/`Step 2B` placeholders, non-existent `"Ingredient"."description"` grant, and partial `V5-Rev15`/`V8-Rev15` **superseded by Revision 16** |
| **Revision 16** | **`SET search_path = pg_catalog, public` + explicit `public.*`/`pg_catalog.*` qualification on all `SECURITY DEFINER` & trigger functions**, **complete placeholder-free executable Migration #8 SQL (enums, Wave B2 tables, table alterations, triggers, and all 3 `SECURITY DEFINER` functions)**, **removal of non-existent `"Ingredient"."description"` grant**, **comprehensive 10-table + column + function `V5-Rev16` (`V5A`/`V5B`/`V5C`) & `pg_proc.proowner` `V8-Rev16` (`V8A`/`V8B`) queries**, **updated `N28`–`N30` + fully traced `A`–`J` Matrix**, and **read-only technical review + staging-only gap list** | Valid Migration #8 DDL & `search_path` baseline preserved; `has_*_privilege('public', ...)` pseudo-role calls, inner-join missing-table risk in `V5B`, and missing column-level `REFERENCES` checks **superseded by Revision 17** |

---

## Final Technical Review – Revision 16 – Final PostgreSQL Security and Verification Corrections

Revision 16 applies **only** the remaining PostgreSQL security and verification corrections requested after Revision 15 (`Corrections A–F` + final read-only review), while **preserving the accepted Revision 15 architecture** in full: the three-phase function ownership-transfer procedure (`SET TRUE, ADMIN FALSE` + temporary schema `CREATE` → Migration #8 `OWNER TO` → Phase 3 cleanup), the three `SECURITY DEFINER` functions owned by `maushuu_conversion_verifier`, the four-column read-only `"User"` access for `maushuu_conversion_verifier`, runtime denial of `"User"."passwordHash"` and `"UserSession"."tokenHash"` / `"UserSession"` `INSERT`, isolated `maushuu_auth_issuer` session issuance with `pg_advisory_xact_lock` and `mustChangePassword = false` enforcement, the Single Authoritative Final Permission Block ordering (`REVOKE ALL` before per-role `GRANT`s), existing webhook, inventory/FEFO, nutrition/`DEC-TO-TASTE-01`, and INR-only currency decisions, deferred Wave C (Migration #14), and Scenarios `N1`–`N30` / Requirements `A`–`J`.

---

### 1. Correction A — `SECURITY DEFINER` `search_path` Hardening & Explicit Schema Qualification

#### 1.1 Fixed `SET search_path = pg_catalog, public` Security Contract
Revisions 12–15 configured `SECURITY DEFINER` functions with `SET search_path = public, pg_temp`. Under PostgreSQL, putting `public` before `pg_catalog` allows an attacker who can create objects in `public` or `pg_temp` (for functions lacking full `pg_catalog.*` qualification) to shadow built-in operators or functions such as `sha256`, `convert_to`, `encode`, or `gen_random_uuid`.

Revision 16 mandates **`SET search_path = pg_catalog, public`** across all three `maushuu_conversion_verifier`-owned `SECURITY DEFINER` functions **and** all three Migration #8 trigger functions (`fn_ingredient_conversion_invalidate_meals`, `fn_ingredient_conversion_guard`, `fn_menu_cycle_published_defaults`), governed by six strict security invariants:
1. **`pg_catalog` First & `pg_temp` Excluded:** `SET search_path = pg_catalog, public` places `pg_catalog` ahead of `public` and omits `pg_temp` completely (in PostgreSQL, when `pg_temp` is absent from `search_path`, `pg_temp` is checked last — and never overrides `pg_catalog` or `public` when objects are schema-qualified).
2. **Untrusted `CREATE` in Schema `public` Guaranteed Disabled After Phase 3:** `SET search_path = pg_catalog, public` is safe **only because** the deployment specification enforces:
   - Phase 1: `REVOKE CREATE ON SCHEMA public FROM PUBLIC;` and `REVOKE CREATE ON SCHEMA public FROM maushuu_app_runtime, maushuu_auth_issuer;`
   - Phase 3 (immediately after Migration #8): `REVOKE CREATE ON SCHEMA public FROM maushuu_conversion_verifier;` and `REVOKE maushuu_conversion_verifier FROM maushuu_migration_owner;`
   - Only `maushuu_migration_owner` retains `CREATE` on `public`, and `V8B-Rev17` explicitly verifies `PUBLIC` schema `CREATE = false` via `pg_namespace.nspacl` `aclexplode()` (`grantee = 0`) plus `has_schema_privilege(..., 'public', 'CREATE') = false` for `maushuu_app_runtime`, `maushuu_auth_issuer`, `maushuu_conversion_verifier`, `<app_login_role>`, and `<auth_login_role>`.
3. **Explicit Schema Qualification Throughout:** Every table, enum/domain type, sequence, and built-in/user function reference inside every Migration #8 function body is explicitly schema-qualified (`public."User"`, `public."UserSession"`, `public."UserRole"`, `public."Role"`, `public."RolePermission"`, `public."Permission"`, `public."Ingredient"`, `public."Meal"`, `public."MealIngredient"`, `public."AuditLog"`, `public."MenuCycle"`, `public."MenuCycleDay"`, `public."MenuCycleItem"`, `public."UserStatus"`, `public."NutritionVerificationStatus"`, `public."MealSlot"`, `pg_catalog.sha256`, `pg_catalog.convert_to`, `pg_catalog.encode`, `pg_catalog.gen_random_uuid`, `pg_catalog.pg_advisory_xact_lock`, `pg_catalog.hashtext`, `pg_catalog.btrim`, `pg_catalog.jsonb_build_object`, `pg_catalog.now`, `pg_catalog.generate_series`; note SQL-standard grammar keyword `NULLIF(...)` is kept unqualified because `pg_catalog.nullif` is invalid syntax in PostgreSQL).
4. **Zero User-Controlled Schemas:** No function reads `search_path` from client GUC/session settings (`SHOW search_path`) or resolves schema names dynamically from arguments.
5. **Zero Dynamic SQL:** All three `SECURITY DEFINER` functions and all three trigger functions use purely static SQL/PLpgSQL queries and parameterized values — zero `EXECUTE '...'` strings.
6. **Zero Temporary or Untrusted Objects:** Zero `CREATE TEMP TABLE`, zero `pg_temp.*` lookups, and zero dependencies on extensions or user-writable tables.

#### 1.2 Referenced Object & Function Resolution Audit (`SET search_path = pg_catalog, public`)

| Function | Security Mode & Owner | Schema-Qualified Tables / Types Referenced | Schema-Qualified Built-In Functions Referenced | Resolves Under Fixed `search_path`? |
|---|---|---|---|---|
| `public.authenticate_user_session(TEXT)` | `SECURITY DEFINER`, `maushuu_conversion_verifier` | `public."UserSession"`, `public."User"` | `pg_catalog.btrim`, `pg_catalog.encode`, `pg_catalog.sha256`, `pg_catalog.convert_to`, `pg_catalog.now` | **Yes** (`pg_catalog` built-ins in PG 13–18; zero external extensions needed) |
| `public.verify_ingredient_conversion_factor(...)` | `SECURITY DEFINER`, `maushuu_conversion_verifier` | `public."Ingredient"`, `public."NutritionVerificationStatus"`, `public."UserSession"`, `public."User"`, `public."UserRole"`, `public."RolePermission"`, `public."Permission"`, `public."AuditLog"` | `pg_catalog.btrim`, `pg_catalog.encode`, `pg_catalog.sha256`, `pg_catalog.convert_to`, `pg_catalog.now`, `pg_catalog.gen_random_uuid`, `pg_catalog.jsonb_build_object` *(plus SQL-standard keyword `NULLIF`)* | **Yes** (trigger `trg_ingredient_conversion_guard` & `trg_ingredient_conversion_invalidate_meals` fire automatically on `UPDATE public."Ingredient"`) |
| `public.issue_user_session(...)` | `SECURITY DEFINER`, `maushuu_conversion_verifier` | `public."UserStatus"`, `public."User"`, `public."UserRole"`, `public."Role"`, `public."UserSession"`, `public."AuditLog"` | `pg_catalog.now`, `pg_catalog.pg_advisory_xact_lock`, `pg_catalog.hashtext`, `pg_catalog.gen_random_uuid`, `pg_catalog.jsonb_build_object` | **Yes** (no `FOR UPDATE` on `"User"`; plain read-only `SELECT` on 4 permitted `"User"` columns) |
| `public.fn_ingredient_conversion_invalidate_meals()` | `SECURITY DEFINER`, `maushuu_migration_owner` | `public."Meal"`, `public."MealIngredient"` | `pg_catalog.now` | **Yes** |
| `public.fn_ingredient_conversion_guard()` | `SECURITY INVOKER`, `maushuu_migration_owner` | Trigger row (`NEW`/`OLD` on `public."Ingredient"`) | None | **Yes** |
| `public.fn_menu_cycle_published_defaults()` | `SECURITY INVOKER`, `maushuu_migration_owner` | `public."MenuCycle"`, `public."MenuCycleDay"`, `public."MenuCycleItem"`, `public."MealSlot"` | `pg_catalog.array_agg`, `pg_catalog.generate_series`, `pg_catalog.unnest`, `pg_catalog.cardinality` | **Yes** |

---

### 2. Corrections B & E — Complete Placeholder-Free Three-Phase Migration #8 SQL Specification

Revision 15's Phase 2 used descriptive comments (`-- [Step 2A]`, `-- [Step 2B]`) instead of concrete SQL. Below is the **complete, placeholder-free three-phase deployment specification** for **Migration #8 (`20261128_wave_b2_menu_recipes_nutrition_allergens`)**, verified against `prisma/schema.prisma`, `prisma/migrations/*`, `prisma/seed.ts`, and all Wave B2 business decisions.

> **Important Schema Reconciliation Fix (`"Ingredient"."description"` Removed):** Direct inspection of [`prisma/schema.prisma`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/schema.prisma) and Section 6.2 confirmed that `Ingredient` defines `id`, `name`, `isActive`, `createdAt`, `updatedAt` plus the 18 Wave B2 columns — **there is NO `"description"` column on `"Ingredient"`**. Revision 15's `GRANT UPDATE ("name", "description", ...)` on `"Ingredient"` would fail in PostgreSQL with `ERROR: column "description" of relation "Ingredient" does not exist`. Step 2E below removes `"description"` cleanly.

#### 2.1 Phase 1 — Pre-Migration DBA / Provisioning Admin Grant Window *(Runs Immediately Before Migration #8)*
Executed once by the infrastructure/provisioning DBA role (never stored in app or migration runtime):

```sql
-- Role provisioning prerequisite (all 4 functional roles NOLOGIN NOINHERIT; app/auth/migration LOGIN roles external)
-- Guarantee untrusted roles can NEVER create objects in schema public (essential for SET search_path = pg_catalog, public)
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM maushuu_app_runtime, maushuu_auth_issuer;

-- Pre-flight check (run BEFORE Phase 1 ownership transfer): identify any existing public tables/sequences not owned by maushuu_migration_owner
-- SELECT tablename, tableowner FROM pg_catalog.pg_tables WHERE schemaname = 'public' AND tableowner <> 'maushuu_migration_owner';

-- Transfer existing Wave A / Phase 1.1 objects (including _prisma_migrations if already created by Migrations #1-#7)
-- to maushuu_migration_owner BEFORE Phase 2 Migration #8 begins. Must execute as DBA / superuser / current owner.
ALTER TABLE IF EXISTS public."_prisma_migrations" OWNER TO maushuu_migration_owner;
-- (If any existing Wave A / Phase 1.1 public tables, sequences, or types are owned by bootstrap admin/another role,
--  execute `REASSIGN OWNED BY <old_owner> TO maushuu_migration_owner;` or explicit per-object `OWNER TO maushuu_migration_owner;` here.)

-- Lock down default function EXECUTE privileges for functions created by maushuu_migration_owner
-- (Either global `ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;`
--  OR schema-scoped below prevents new functions from defaulting to PUBLIC EXECUTE.)
ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Temporary Phase 1 grants required ONLY for Phase 2 ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier
-- (maushuu_conversion_verifier stays NOLOGIN NOINHERIT; runtime & auth issuer receive ZERO membership)
GRANT maushuu_conversion_verifier TO maushuu_migration_owner
  WITH INHERIT FALSE, SET TRUE, ADMIN FALSE;

GRANT CREATE ON SCHEMA public TO maushuu_conversion_verifier;
```

#### 2.2 Phase 2 — Complete Executable Migration #8 Transaction (`BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`)
Executed by `<migration_login_role>` via `npx prisma migrate deploy --config prisma7.config.ts`:

```sql
BEGIN;

SET LOCAL ROLE maushuu_migration_owner;

DO $$
BEGIN
  IF CURRENT_USER <> 'maushuu_migration_owner' THEN
    RAISE EXCEPTION 'Migration #8 must run as maushuu_migration_owner (got %)', CURRENT_USER
      USING ERRCODE = '42501';
  END IF;
END $$;

-- ============================================================================
-- [Step 2A-1] Wave B2 Enum Types (6 enums)
-- ============================================================================
CREATE TYPE public."MealSlot" AS ENUM (
  'BREAKFAST',
  'LUNCH',
  'SNACK',
  'DINNER'
);

CREATE TYPE public."DietaryType" AS ENUM (
  'PURE_VEG',
  'JAIN',
  'VEGAN'
);

CREATE TYPE public."NutritionVerificationStatus" AS ENUM (
  'UNVERIFIED',
  'PROVISIONAL',
  'VERIFIED',
  'NEEDS_RECALCULATION'
);

CREATE TYPE public."MeasurementUnit" AS ENUM (
  'GRAM',
  'KG',
  'ML',
  'LITER',
  'PIECE',
  'TSP',
  'TBSP',
  'CUP',
  'TO_TASTE'
);

CREATE TYPE public."IngredientState" AS ENUM (
  'RAW',
  'DRY',
  'SOAKED',
  'BOILED',
  'COOKED',
  'ROASTED',
  'SAUTEED',
  'PREPARED'
);

CREATE TYPE public."MenuCycleStatus" AS ENUM (
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED'
);

-- ============================================================================
-- [Step 2A-2] Wave B2 New Tables (5 tables)
-- ============================================================================
CREATE TABLE public."MenuCycle" (
  "id"              TEXT NOT NULL,
  "name"            TEXT NOT NULL,
  "description"     TEXT,
  "cycleLengthDays" INTEGER NOT NULL DEFAULT 30,
  "status"          public."MenuCycleStatus" NOT NULL DEFAULT 'DRAFT',
  "isActive"        BOOLEAN NOT NULL DEFAULT false,
  "publishedAt"     TIMESTAMP(3),
  "publishedById"   TEXT,
  "effectiveFrom"   DATE,
  "effectiveTo"     DATE,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "MenuCycle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MenuCycle_active_must_be_published" CHECK ("isActive" = false OR "status" = 'PUBLISHED'),
  CONSTRAINT "MenuCycle_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MenuCycle_name_key" ON public."MenuCycle"("name");
CREATE INDEX "MenuCycle_status_isActive_idx" ON public."MenuCycle"("status", "isActive");
CREATE INDEX "MenuCycle_publishedById_idx" ON public."MenuCycle"("publishedById");

CREATE TABLE public."MenuCycleDay" (
  "id"           TEXT NOT NULL,
  "menuCycleId"  TEXT NOT NULL,
  "dayNumber"    INTEGER NOT NULL,
  "weekdayLabel" TEXT,
  "dayNotes"     TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "MenuCycleDay_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MenuCycleDay_day_range" CHECK ("dayNumber" >= 1 AND "dayNumber" <= 30),
  CONSTRAINT "MenuCycleDay_menuCycleId_fkey" FOREIGN KEY ("menuCycleId") REFERENCES public."MenuCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MenuCycleDay_menuCycleId_dayNumber_key" ON public."MenuCycleDay"("menuCycleId", "dayNumber");
CREATE INDEX "MenuCycleDay_menuCycleId_idx" ON public."MenuCycleDay"("menuCycleId");

CREATE TABLE public."MenuCycleItem" (
  "id"             TEXT NOT NULL,
  "menuCycleDayId" TEXT NOT NULL,
  "mealSlot"       public."MealSlot" NOT NULL,
  "mealId"         TEXT NOT NULL,
  "isDefault"      BOOLEAN NOT NULL DEFAULT true,
  "sortOrder"      INTEGER NOT NULL DEFAULT 0,
  "itemNotes"      TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "MenuCycleItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MenuCycleItem_menuCycleDayId_fkey" FOREIGN KEY ("menuCycleDayId") REFERENCES public."MenuCycleDay"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MenuCycleItem_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES public."Meal"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MenuCycleItem_menuCycleDayId_mealSlot_mealId_key"
  ON public."MenuCycleItem"("menuCycleDayId", "mealSlot", "mealId");
CREATE UNIQUE INDEX "MenuCycleItem_one_default_per_slot_key"
  ON public."MenuCycleItem"("menuCycleDayId", "mealSlot")
  WHERE "isDefault" = true;
CREATE INDEX "MenuCycleItem_menuCycleDayId_mealSlot_sortOrder_idx"
  ON public."MenuCycleItem"("menuCycleDayId", "mealSlot", "sortOrder");
CREATE INDEX "MenuCycleItem_mealId_idx" ON public."MenuCycleItem"("mealId");

CREATE TABLE public."IngredientYieldFactor" (
  "id"           TEXT NOT NULL,
  "ingredientId" TEXT NOT NULL,
  "fromState"    public."IngredientState" NOT NULL,
  "toState"      public."IngredientState" NOT NULL,
  "yieldFactor"  DECIMAL(6,3) NOT NULL,
  "source"       TEXT,
  "status"       public."NutritionVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  "notes"        TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "IngredientYieldFactor_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "IngredientYieldFactor_positive" CHECK ("yieldFactor" > 0),
  CONSTRAINT "IngredientYieldFactor_distinct_states" CHECK ("fromState" <> "toState"),
  CONSTRAINT "IngredientYieldFactor_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES public."Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "IngredientYieldFactor_ingredientId_fromState_toState_key"
  ON public."IngredientYieldFactor"("ingredientId", "fromState", "toState");
CREATE INDEX "IngredientYieldFactor_ingredientId_idx" ON public."IngredientYieldFactor"("ingredientId");

CREATE TABLE public."IngredientAllergen" (
  "id"           TEXT NOT NULL,
  "ingredientId" TEXT NOT NULL,
  "allergenId"   TEXT NOT NULL,
  "notes"        TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "IngredientAllergen_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "IngredientAllergen_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES public."Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "IngredientAllergen_allergenId_fkey" FOREIGN KEY ("allergenId") REFERENCES public."Allergen"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "IngredientAllergen_ingredientId_allergenId_key"
  ON public."IngredientAllergen"("ingredientId", "allergenId");
CREATE INDEX "IngredientAllergen_allergenId_idx" ON public."IngredientAllergen"("allergenId");

-- ============================================================================
-- [Step 2A-3] Wave B2 Table Alterations (Meal, Ingredient, MealIngredient, MealModification)
-- (Allergen requires no column alterations; existing schema matches plan.)
-- ============================================================================
ALTER TABLE public."Meal"
  ALTER COLUMN "protein" TYPE DECIMAL(6,2) USING "protein"::DECIMAL(6,2),
  ALTER COLUMN "carbs"   TYPE DECIMAL(6,2) USING "carbs"::DECIMAL(6,2),
  ALTER COLUMN "fat"     TYPE DECIMAL(6,2) USING "fat"::DECIMAL(6,2),
  ADD COLUMN "fibre"                 DECIMAL(6,2),
  ADD COLUMN "nutritionStatus"       public."NutritionVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN "nutritionSource"       TEXT,
  ADD COLUMN "nutritionVerifiedAt"   TIMESTAMP(3),
  ADD COLUMN "nutritionVerifiedById" TEXT,
  ADD COLUMN "nutritionReviewNotes"  TEXT,
  ADD COLUMN "dietaryType"           public."DietaryType" NOT NULL DEFAULT 'PURE_VEG',
  ADD COLUMN "defaultMealSlot"       public."MealSlot",
  ADD COLUMN "servingSizeGrams"      INTEGER,
  ADD COLUMN "servingsPerRecipe"     INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "prepInstructions"      TEXT,
  ADD COLUMN "packagingInstructions" TEXT,
  ADD COLUMN "storageInstructions"   TEXT,
  ADD COLUMN "deliveryNotes"         TEXT,
  ADD CONSTRAINT "Meal_servings_positive" CHECK ("servingsPerRecipe" >= 1),
  ADD CONSTRAINT "Meal_nutritionVerifiedById_fkey" FOREIGN KEY ("nutritionVerifiedById") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Meal_nutritionStatus_idx" ON public."Meal"("nutritionStatus");
CREATE INDEX "Meal_nutritionVerifiedById_idx" ON public."Meal"("nutritionVerifiedById");
CREATE INDEX "Meal_dietaryType_isActive_idx" ON public."Meal"("dietaryType", "isActive");

ALTER TABLE public."Ingredient"
  ADD COLUMN "baseUnit"            public."MeasurementUnit" NOT NULL DEFAULT 'GRAM',
  ADD COLUMN "brandName"           TEXT,
  ADD COLUMN "category"            TEXT,
  ADD COLUMN "caloriesPer100"      DECIMAL(8,2),
  ADD COLUMN "proteinPer100"       DECIMAL(6,2),
  ADD COLUMN "carbsPer100"         DECIMAL(6,2),
  ADD COLUMN "fatPer100"           DECIMAL(6,2),
  ADD COLUMN "fibrePer100"         DECIMAL(6,2),
  ADD COLUMN "nutritionBasisState" public."IngredientState" NOT NULL DEFAULT 'RAW',
  ADD COLUMN "nutritionStatus"     public."NutritionVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN "nutritionSource"     TEXT,
  ADD COLUMN "densityGramsPerMl"   DECIMAL(6,4),
  ADD COLUMN "densitySource"       TEXT,
  ADD COLUMN "densityStatus"       public."NutritionVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN "gramsPerPiece"       DECIMAL(8,2),
  ADD COLUMN "gramsPerPieceSource" TEXT,
  ADD COLUMN "gramsPerPieceStatus" public."NutritionVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN "expectedWastagePct"  DECIMAL(5,2),
  ADD CONSTRAINT "Ingredient_density_positive"
    CHECK ("densityGramsPerMl" IS NULL OR "densityGramsPerMl" > 0),
  ADD CONSTRAINT "Ingredient_density_verified_requires_value"
    CHECK (
      ("densityStatus" <> 'NEEDS_RECALCULATION')
      AND (
        "densityStatus" <> 'VERIFIED'
        OR (
          "densityGramsPerMl" IS NOT NULL
          AND "densityGramsPerMl" > 0
          AND NULLIF(pg_catalog.btrim("densitySource"), '') IS NOT NULL
        )
      )
    ),
  ADD CONSTRAINT "Ingredient_grams_per_piece_positive"
    CHECK ("gramsPerPiece" IS NULL OR "gramsPerPiece" > 0),
  ADD CONSTRAINT "Ingredient_grams_per_piece_verified_requires_value"
    CHECK (
      ("gramsPerPieceStatus" <> 'NEEDS_RECALCULATION')
      AND (
        "gramsPerPieceStatus" <> 'VERIFIED'
        OR (
          "gramsPerPiece" IS NOT NULL
          AND "gramsPerPiece" > 0
          AND NULLIF(pg_catalog.btrim("gramsPerPieceSource"), '') IS NOT NULL
        )
      )
    );

CREATE INDEX "Ingredient_category_idx" ON public."Ingredient"("category");
CREATE INDEX "Ingredient_nutritionStatus_idx" ON public."Ingredient"("nutritionStatus");

-- Note: meal_service currently holds 0 rows in MealIngredient (see Section 2.3 prerequisites if ever non-empty)
DROP INDEX IF EXISTS public."MealIngredient_mealId_ingredientId_key";
ALTER TABLE public."MealIngredient" DROP CONSTRAINT "MealIngredient_mealId_fkey";

ALTER TABLE public."MealIngredient"
  ALTER COLUMN "quantity" TYPE DECIMAL(10,3) USING COALESCE("quantity", 0)::DECIMAL(10,3),
  ALTER COLUMN "quantity" SET DEFAULT 0,
  ALTER COLUMN "quantity" SET NOT NULL,
  ALTER COLUMN "unit" TYPE public."MeasurementUnit" USING COALESCE(NULLIF("unit", '')::public."MeasurementUnit", 'GRAM'::public."MeasurementUnit"),
  ALTER COLUMN "unit" SET DEFAULT 'GRAM',
  ALTER COLUMN "unit" SET NOT NULL,
  ADD COLUMN "measurementState" public."IngredientState" NOT NULL DEFAULT 'RAW',
  ADD COLUMN "componentRole"    TEXT NOT NULL DEFAULT 'MAIN',
  ADD COLUMN "isToTaste"        BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "prepNotes"        TEXT,
  ADD COLUMN "sortOrder"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "updatedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD CONSTRAINT "MealIngredient_qty_non_neg" CHECK ("quantity" >= 0),
  ADD CONSTRAINT "MealIngredient_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES public."Meal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "MealIngredient_mealId_ingredientId_componentRole_key"
  ON public."MealIngredient"("mealId", "ingredientId", "componentRole");
CREATE INDEX "MealIngredient_ingredientId_idx" ON public."MealIngredient"("ingredientId");

ALTER TABLE public."MealModification"
  ADD COLUMN "caloriesDelta" DECIMAL(8,2),
  ADD COLUMN "proteinDelta"  DECIMAL(6,2),
  ADD COLUMN "carbsDelta"    DECIMAL(6,2),
  ADD COLUMN "fatDelta"      DECIMAL(6,2),
  ADD COLUMN "fibreDelta"    DECIMAL(6,2),
  ADD COLUMN "priceDelta"    DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "isActive"      BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX "MealModification_mealId_idx" ON public."MealModification"("mealId");

-- ============================================================================
-- [Step 2A-4] Trigger Functions & Triggers (Stay Owned by maushuu_migration_owner)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_menu_cycle_published_defaults()
RETURNS TRIGGER
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_affected_cycle_ids TEXT[] := ARRAY[]::TEXT[];
  v_day_ids            TEXT[] := ARRAY[]::TEXT[];
  v_cycle              RECORD;
  v_missing_slot       RECORD;
BEGIN
  IF TG_TABLE_NAME = 'MenuCycle' THEN
    IF TG_OP <> 'DELETE' THEN
      v_affected_cycle_ids := ARRAY[NEW."id"];
    END IF;
  ELSIF TG_TABLE_NAME = 'MenuCycleDay' THEN
    SELECT pg_catalog.array_agg(DISTINCT cid)
    INTO v_affected_cycle_ids
    FROM pg_catalog.unnest(ARRAY[
      CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN OLD."menuCycleId" ELSE NULL END,
      CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW."menuCycleId" ELSE NULL END
    ]) AS cid
    WHERE cid IS NOT NULL;
  ELSIF TG_TABLE_NAME = 'MenuCycleItem' THEN
    SELECT pg_catalog.array_agg(DISTINCT did)
    INTO v_day_ids
    FROM pg_catalog.unnest(ARRAY[
      CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN OLD."menuCycleDayId" ELSE NULL END,
      CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW."menuCycleDayId" ELSE NULL END
    ]) AS did
    WHERE did IS NOT NULL;

    IF v_day_ids IS NOT NULL AND pg_catalog.cardinality(v_day_ids) > 0 THEN
      SELECT pg_catalog.array_agg(DISTINCT d."menuCycleId")
      INTO v_affected_cycle_ids
      FROM public."MenuCycleDay" d
      WHERE d."id" = ANY(v_day_ids);
    END IF;
  END IF;

  IF v_affected_cycle_ids IS NULL OR pg_catalog.cardinality(v_affected_cycle_ids) = 0 THEN
    RETURN NULL;
  END IF;

  -- Lock affected MenuCycle parents in deterministic ascending order before re-validating
  FOR v_cycle IN
    SELECT mc."id", mc."status", mc."cycleLengthDays"
    FROM public."MenuCycle" mc
    WHERE mc."id" = ANY(v_affected_cycle_ids)
    ORDER BY mc."id" ASC
    FOR UPDATE
  LOOP
    IF v_cycle."status" = 'PUBLISHED' THEN
      IF v_cycle."cycleLengthDays" < 1 OR v_cycle."cycleLengthDays" > 30 THEN
        RAISE EXCEPTION 'INCOMPLETE_PUBLISHED_MENU_CYCLE: Invalid cycleLengthDays % for cycle %',
          v_cycle."cycleLengthDays", v_cycle."id"
          USING ERRCODE = '23514';
      END IF;

      SELECT gs.day_num, slots.meal_slot,
             COUNT(mci."id") FILTER (WHERE mci."isDefault" = true) AS default_count
      INTO v_missing_slot
      FROM pg_catalog.generate_series(1, v_cycle."cycleLengthDays") AS gs(day_num)
      CROSS JOIN (
        VALUES
          ('BREAKFAST'::public."MealSlot"),
          ('LUNCH'::public."MealSlot"),
          ('SNACK'::public."MealSlot"),
          ('DINNER'::public."MealSlot")
      ) AS slots(meal_slot)
      LEFT JOIN public."MenuCycleDay" mcd
        ON mcd."menuCycleId" = v_cycle."id"
       AND mcd."dayNumber" = gs.day_num
      LEFT JOIN public."MenuCycleItem" mci
        ON mci."menuCycleDayId" = mcd."id"
       AND mci."mealSlot" = slots.meal_slot
      GROUP BY gs.day_num, slots.meal_slot
      HAVING COUNT(mci."id") FILTER (WHERE mci."isDefault" = true) <> 1
      ORDER BY gs.day_num, slots.meal_slot
      LIMIT 1;

      IF FOUND THEN
        RAISE EXCEPTION 'INCOMPLETE_PUBLISHED_MENU_CYCLE: Cycle % day % slot % has % default item(s) (expected 1)',
          v_cycle."id", v_missing_slot.day_num, v_missing_slot.meal_slot, v_missing_slot.default_count
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "trg_menu_cycle_published_defaults"
  AFTER INSERT OR UPDATE OR DELETE ON public."MenuCycle"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_menu_cycle_published_defaults();

CREATE CONSTRAINT TRIGGER "trg_menu_cycle_published_defaults"
  AFTER INSERT OR UPDATE OR DELETE ON public."MenuCycleDay"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_menu_cycle_published_defaults();

CREATE CONSTRAINT TRIGGER "trg_menu_cycle_published_defaults"
  AFTER INSERT OR UPDATE OR DELETE ON public."MenuCycleItem"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_menu_cycle_published_defaults();

CREATE OR REPLACE FUNCTION public.fn_ingredient_conversion_guard()
RETURNS TRIGGER
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Auto-reset corresponding verification status whenever conversion value or source changes
  IF TG_OP = 'UPDATE' THEN
    IF (NEW."densityGramsPerMl" IS DISTINCT FROM OLD."densityGramsPerMl")
       OR (NEW."densitySource" IS DISTINCT FROM OLD."densitySource") THEN
      NEW."densityStatus" := 'UNVERIFIED';
    END IF;

    IF (NEW."gramsPerPiece" IS DISTINCT FROM OLD."gramsPerPiece")
       OR (NEW."gramsPerPieceSource" IS DISTINCT FROM OLD."gramsPerPieceSource") THEN
      NEW."gramsPerPieceStatus" := 'UNVERIFIED';
    END IF;
  END IF;

  -- Block any unprivileged INSERT or UPDATE setting/promoting VERIFIED outside maushuu_conversion_verifier
  IF TG_OP = 'INSERT' THEN
    IF NEW."densityStatus" = 'VERIFIED' OR NEW."gramsPerPieceStatus" = 'VERIFIED' THEN
      IF CURRENT_USER <> 'maushuu_conversion_verifier' THEN
        RAISE EXCEPTION 'Direct INSERT with VERIFIED conversion status is forbidden; use verify_ingredient_conversion_factor()'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF (NEW."densityStatus" = 'VERIFIED' AND OLD."densityStatus" IS DISTINCT FROM 'VERIFIED')
       OR (NEW."gramsPerPieceStatus" = 'VERIFIED' AND OLD."gramsPerPieceStatus" IS DISTINCT FROM 'VERIFIED') THEN
      IF CURRENT_USER <> 'maushuu_conversion_verifier' THEN
        RAISE EXCEPTION 'Direct promotion of conversion status to VERIFIED is forbidden; use verify_ingredient_conversion_factor()'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_ingredient_conversion_guard"
  BEFORE INSERT OR UPDATE ON public."Ingredient"
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_ingredient_conversion_guard();

CREATE OR REPLACE FUNCTION public.fn_ingredient_conversion_invalidate_meals()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF (NEW."densityGramsPerMl" IS DISTINCT FROM OLD."densityGramsPerMl")
     OR (NEW."densitySource" IS DISTINCT FROM OLD."densitySource")
     OR (NEW."densityStatus" IS DISTINCT FROM OLD."densityStatus")
     OR (NEW."gramsPerPiece" IS DISTINCT FROM OLD."gramsPerPiece")
     OR (NEW."gramsPerPieceSource" IS DISTINCT FROM OLD."gramsPerPieceSource")
     OR (NEW."gramsPerPieceStatus" IS DISTINCT FROM OLD."gramsPerPieceStatus") THEN
    UPDATE public."Meal" m
    SET "nutritionStatus" = 'NEEDS_RECALCULATION',
        "updatedAt"       = pg_catalog.now()::TIMESTAMP(3)
    FROM public."MealIngredient" mi
    WHERE mi."mealId" = m."id"
      AND mi."ingredientId" = NEW."id";
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_ingredient_conversion_invalidate_meals"
  AFTER UPDATE OF
    "densityGramsPerMl",
    "densitySource",
    "densityStatus",
    "gramsPerPiece",
    "gramsPerPieceSource",
    "gramsPerPieceStatus"
  ON public."Ingredient"
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_ingredient_conversion_invalidate_meals();

-- ============================================================================
-- [Step 2B] Create the 3 SECURITY DEFINER Functions (SET search_path = pg_catalog, public)
-- ============================================================================

-- 1) Raw-token session authentication helper (never exposes tokenHash or User.passwordHash)
CREATE OR REPLACE FUNCTION public.authenticate_user_session(
  p_raw_session_token TEXT
)
RETURNS TABLE (
  "sessionId"         TEXT,
  "userId"            TEXT,
  "expiresAt"         TIMESTAMP(3),
  "absoluteExpiresAt" TIMESTAMP(3),
  "lastUsedAt"        TIMESTAMP(3)
)
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_computed_token_hash TEXT;
  v_now                 TIMESTAMP(3) := pg_catalog.now()::TIMESTAMP(3);
BEGIN
  IF p_raw_session_token IS NULL OR pg_catalog.btrim(p_raw_session_token) = '' THEN
    RETURN;
  END IF;

  v_computed_token_hash := pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(p_raw_session_token, 'UTF8')),
    'hex'
  );

  RETURN QUERY
  SELECT
    us."id",
    us."userId",
    us."expiresAt",
    us."absoluteExpiresAt",
    us."lastUsedAt"
  FROM public."UserSession" us
  JOIN public."User" u ON u."id" = us."userId"
  WHERE us."tokenHash" = v_computed_token_hash
    AND us."revokedAt" IS NULL
    AND us."expiresAt" > v_now
    AND us."absoluteExpiresAt" > v_now
    AND u."status" = 'ACTIVE'
    AND (u."lockedUntil" IS NULL OR u."lockedUntil" <= v_now)
    AND u."mustChangePassword" = false
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- 2) Authoritative conversion-factor verification boundary (ADMIN-only MANAGE:kitchen.bom_ingredients)
CREATE OR REPLACE FUNCTION public.verify_ingredient_conversion_factor(
  p_ingredient_id     TEXT,
  p_factor_type       TEXT,       -- 'DENSITY' | 'GRAMS_PER_PIECE'
  p_expected_value    NUMERIC,
  p_expected_source   TEXT,
  p_raw_session_token TEXT,
  p_ip_address        TEXT DEFAULT NULL
)
RETURNS public."Ingredient"
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_computed_token_hash TEXT;
  v_session_id          TEXT;
  v_actor_id            TEXT;
  v_has_permission      BOOLEAN := false;
  v_ingredient          public."Ingredient"%ROWTYPE;
  v_updated             public."Ingredient"%ROWTYPE;
  v_old_status          public."NutritionVerificationStatus";
  v_value               NUMERIC;
  v_source              TEXT;
  v_audit_action        TEXT;
  v_now                 TIMESTAMP(3) := pg_catalog.now()::TIMESTAMP(3);
BEGIN
  IF p_factor_type NOT IN ('DENSITY', 'GRAMS_PER_PIECE') THEN
    RAISE EXCEPTION 'INVALID_CONVERSION_FACTOR_TYPE: %', p_factor_type
      USING ERRCODE = '22023';
  END IF;

  IF p_raw_session_token IS NULL OR pg_catalog.btrim(p_raw_session_token) = '' THEN
    RAISE EXCEPTION 'UNAUTHENTICATED_SESSION: Valid active session token required'
      USING ERRCODE = '42501';
  END IF;

  v_computed_token_hash := pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(p_raw_session_token, 'UTF8')),
    'hex'
  );

  SELECT us."id", us."userId"
  INTO v_session_id, v_actor_id
  FROM public."UserSession" us
  JOIN public."User" u ON u."id" = us."userId"
  WHERE us."tokenHash" = v_computed_token_hash
    AND us."revokedAt" IS NULL
    AND us."expiresAt" > v_now
    AND us."absoluteExpiresAt" > v_now
    AND u."status" = 'ACTIVE'
    AND (u."lockedUntil" IS NULL OR u."lockedUntil" <= v_now)
    AND u."mustChangePassword" = false
  LIMIT 1;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED_SESSION: Invalid, revoked, expired, or account-restricted session'
      USING ERRCODE = '42501';
  END IF;

  -- Enforce live DB RBAC from seeded tables (prisma/seed.ts grants MANAGE:kitchen.bom_ingredients solely to ADMIN)
  SELECT EXISTS (
    SELECT 1
    FROM public."UserRole" ur
    JOIN public."RolePermission" rp ON rp."roleId" = ur."roleId"
    JOIN public."Permission" p ON p."id" = rp."permissionId"
    WHERE ur."userId" = v_actor_id
      AND p."action" = 'MANAGE'
      AND p."resource" = 'kitchen.bom_ingredients'
  ) INTO v_has_permission;

  IF NOT v_has_permission THEN
    RAISE EXCEPTION 'CONVERSION_VERIFICATION_FORBIDDEN: Authenticated actor lacks MANAGE:kitchen.bom_ingredients'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_ingredient
  FROM public."Ingredient"
  WHERE "id" = p_ingredient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INGREDIENT_NOT_FOUND: %', p_ingredient_id
      USING ERRCODE = 'P0002';
  END IF;

  IF p_factor_type = 'DENSITY' THEN
    v_value        := v_ingredient."densityGramsPerMl";
    v_source       := v_ingredient."densitySource";
    v_old_status   := v_ingredient."densityStatus";
    v_audit_action := 'INGREDIENT_DENSITY_VERIFIED';
  ELSE
    v_value        := v_ingredient."gramsPerPiece";
    v_source       := v_ingredient."gramsPerPieceSource";
    v_old_status   := v_ingredient."gramsPerPieceStatus";
    v_audit_action := 'INGREDIENT_GRAMS_PER_PIECE_VERIFIED';
  END IF;

  IF v_value IS NULL OR v_value <= 0 THEN
    RAISE EXCEPTION 'INVALID_CONVERSION_VALUE: Positive value required before verification'
      USING ERRCODE = '22023';
  END IF;

  IF NULLIF(pg_catalog.btrim(v_source), '') IS NULL THEN
    RAISE EXCEPTION 'MISSING_CONVERSION_SOURCE: Non-empty source required before verification'
      USING ERRCODE = '22023';
  END IF;

  IF (v_value IS DISTINCT FROM p_expected_value) OR (v_source IS DISTINCT FROM p_expected_source) THEN
    RAISE EXCEPTION 'CONVERSION_FACTOR_CHANGED_CONCURRENTLY: Re-review updated value/source before verifying'
      USING ERRCODE = '40001';
  END IF;

  IF v_old_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'CONVERSION_FACTOR_ALREADY_VERIFIED'
      USING ERRCODE = '22023';
  END IF;

  -- Executes as owner maushuu_conversion_verifier (allowed by trg_ingredient_conversion_guard)
  -- and triggers trg_ingredient_conversion_invalidate_meals marking linked Meals NEEDS_RECALCULATION
  IF p_factor_type = 'DENSITY' THEN
    UPDATE public."Ingredient"
    SET "densityStatus" = 'VERIFIED',
        "updatedAt"     = v_now
    WHERE "id" = p_ingredient_id
    RETURNING * INTO v_updated;
  ELSE
    UPDATE public."Ingredient"
    SET "gramsPerPieceStatus" = 'VERIFIED',
        "updatedAt"           = v_now
    WHERE "id" = p_ingredient_id
    RETURNING * INTO v_updated;
  END IF;

  INSERT INTO public."AuditLog" (
    "id", "actorId", "actorType", "action",
    "entityId", "entityType", "oldValue", "newValue", "ipAddress", "createdAt"
  ) VALUES (
    pg_catalog.gen_random_uuid()::text,
    v_actor_id,
    'STAFF',
    v_audit_action,
    p_ingredient_id,
    'Ingredient',
    pg_catalog.jsonb_build_object(
      'factorType', p_factor_type,
      'status', v_old_status::text,
      'value', v_value,
      'source', v_source,
      'sessionId', v_session_id
    ),
    pg_catalog.jsonb_build_object(
      'factorType', p_factor_type,
      'status', 'VERIFIED',
      'value', v_value,
      'source', v_source,
      'sessionId', v_session_id
    ),
    p_ip_address,
    v_now
  );

  RETURN v_updated;
END;
$$ LANGUAGE plpgsql;

-- 3) Controlled session-issuance function (maushuu_auth_issuer only; uses advisory lock + read-only User SELECT)
CREATE OR REPLACE FUNCTION public.issue_user_session(
  p_user_id    TEXT,
  p_token_hash TEXT,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS TABLE (
  "sessionId"         TEXT,
  "expiresAt"         TIMESTAMP(3),
  "absoluteExpiresAt" TIMESTAMP(3)
)
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user_status          public."UserStatus";
  v_locked_until         TIMESTAMP(3);
  v_must_change_password BOOLEAN;
  v_is_staff_or_admin    BOOLEAN := false;
  v_session_id           TEXT;
  v_now                  TIMESTAMP(3) := pg_catalog.now()::TIMESTAMP(3);
  v_expires_at           TIMESTAMP(3);
  v_abs_expires_at       TIMESTAMP(3);
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVALID_SESSION_TOKEN_HASH_FORMAT'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize per-user session issuance without requiring UPDATE/FOR UPDATE on "User"
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('user:session_guard:' || COALESCE(p_user_id, ''))
  );

  SELECT u."status", u."lockedUntil", u."mustChangePassword"
  INTO v_user_status, v_locked_until, v_must_change_password
  FROM public."User" u
  WHERE u."id" = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AUTH_USER_NOT_FOUND'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_user_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'AUTH_USER_NOT_ACTIVE: %', v_user_status
      USING ERRCODE = '42501';
  END IF;

  IF v_locked_until IS NOT NULL AND v_locked_until > v_now THEN
    RAISE EXCEPTION 'AUTH_USER_LOCKED'
      USING ERRCODE = '42501';
  END IF;

  IF v_must_change_password IS TRUE THEN
    RAISE EXCEPTION 'AUTH_PASSWORD_CHANGE_REQUIRED'
      USING ERRCODE = '42501';
  END IF;

  -- Authoritative TTL derived from live DB roles (never caller-supplied)
  SELECT EXISTS (
    SELECT 1
    FROM public."UserRole" ur
    JOIN public."Role" r ON r."id" = ur."roleId"
    WHERE ur."userId" = p_user_id
      AND r."name" IN ('ADMIN', 'KITCHEN', 'DELIVERY', 'MANAGER', 'CUSTOMER_SUPPORT')
  ) INTO v_is_staff_or_admin;

  v_expires_at     := v_now + INTERVAL '30 days';
  v_abs_expires_at := CASE WHEN v_is_staff_or_admin
                           THEN v_now + INTERVAL '90 days'
                           ELSE v_now + INTERVAL '180 days'
                      END;
  v_session_id     := pg_catalog.gen_random_uuid()::text;

  INSERT INTO public."UserSession" (
    "id", "userId", "tokenHash", "createdAt", "expiresAt",
    "absoluteExpiresAt", "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
  ) VALUES (
    v_session_id, p_user_id, p_token_hash, v_now, v_expires_at,
    v_abs_expires_at, v_now, NULL, p_ip_address, p_user_agent
  );

  INSERT INTO public."AuditLog" (
    "id", "actorId", "actorType", "action",
    "entityId", "entityType", "newValue", "ipAddress", "createdAt"
  ) VALUES (
    pg_catalog.gen_random_uuid()::text,
    p_user_id,
    CASE WHEN v_is_staff_or_admin THEN 'STAFF' ELSE 'CUSTOMER' END,
    'AUTH_SESSION_ISSUED',
    v_session_id,
    'UserSession',
    pg_catalog.jsonb_build_object(
      'sessionId', v_session_id,
      'expiresAt', v_expires_at,
      'absoluteExpiresAt', v_abs_expires_at
    ),
    p_ip_address,
    v_now
  );

  RETURN QUERY SELECT v_session_id, v_expires_at, v_abs_expires_at;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- [Step 2C] Lock EXECUTE Privileges BEFORE Ownership Transfer
-- (PostgreSQL preserves ACLs across ALTER FUNCTION ... OWNER TO)
-- ============================================================================
REVOKE ALL ON FUNCTION public.fn_menu_cycle_published_defaults()
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION public.fn_ingredient_conversion_guard()
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
REVOKE ALL ON FUNCTION public.fn_ingredient_conversion_invalidate_meals()
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

REVOKE ALL ON FUNCTION public.authenticate_user_session(TEXT)
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
GRANT EXECUTE ON FUNCTION public.authenticate_user_session(TEXT)
  TO maushuu_app_runtime;

REVOKE ALL ON FUNCTION public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
GRANT EXECUTE ON FUNCTION public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  TO maushuu_app_runtime;

REVOKE ALL ON FUNCTION public.issue_user_session(TEXT, TEXT, TEXT, TEXT)
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer;
GRANT EXECUTE ON FUNCTION public.issue_user_session(TEXT, TEXT, TEXT, TEXT)
  TO maushuu_auth_issuer;

-- ============================================================================
-- [Step 2D] Transfer Ownership of the 3 SECURITY DEFINER Functions Only
-- (Trigger functions remain owned by maushuu_migration_owner)
-- ============================================================================
ALTER FUNCTION public.authenticate_user_session(TEXT)
  OWNER TO maushuu_conversion_verifier;
ALTER FUNCTION public.verify_ingredient_conversion_factor(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT)
  OWNER TO maushuu_conversion_verifier;
ALTER FUNCTION public.issue_user_session(TEXT, TEXT, TEXT, TEXT)
  OWNER TO maushuu_conversion_verifier;

-- ============================================================================
-- [Step 2E] CORRECTED SINGLE AUTHORITATIVE FINAL PERMISSION BLOCK
-- (REVOKE ALL FIRST -> Explicit Per-Role GRANTs AFTER; zero trailing revokes)
-- ============================================================================

-- 0) Prisma internal migration history table
-- Precondition: public."_prisma_migrations" MUST already be owned by maushuu_migration_owner (transferred in Phase 1
-- if pre-existing, or created as maushuu_migration_owner by Connection-Start Layer 1 during clean bootstrap).
-- Phase 2 Migration #8 MUST NOT assume SET LOCAL ROLE can transfer ownership away from another role.
DO $$
DECLARE
  v_mig_owner NAME;
BEGIN
  SELECT r.rolname
  INTO v_mig_owner
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
  WHERE n.nspname = 'public'
    AND c.relname = '_prisma_migrations'
    AND c.relkind IN ('r', 'p');

  IF FOUND AND v_mig_owner IS DISTINCT FROM 'maushuu_migration_owner' THEN
    RAISE EXCEPTION 'PRECONDITION_FAILED: public."_prisma_migrations" is owned by "%" (expected maushuu_migration_owner). Execute Phase 1 DBA ownership transfer before Migration #8.', v_mig_owner
      USING ERRCODE = '42501';
  END IF;
END $$;

REVOKE ALL ON TABLE public."_prisma_migrations"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

-- 1) public."User"
REVOKE ALL ON TABLE public."User"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "email", "phone", "status", "mustChangePassword", "passwordChangedAt",
  "lastLoginAt", "failedLoginAttempts", "lockedUntil", "emailVerifiedAt", "phoneVerifiedAt",
  "createdAt", "updatedAt"
) ON TABLE public."User" TO maushuu_app_runtime;
GRANT INSERT (
  "id", "email", "phone", "status", "mustChangePassword",
  "emailVerifiedAt", "phoneVerifiedAt", "createdAt", "updatedAt"
) ON TABLE public."User" TO maushuu_app_runtime;
GRANT UPDATE (
  "email", "phone", "status", "mustChangePassword", "lastLoginAt",
  "emailVerifiedAt", "phoneVerifiedAt", "updatedAt"
) ON TABLE public."User" TO maushuu_app_runtime;

GRANT SELECT (
  "id", "email", "passwordHash", "status", "mustChangePassword",
  "passwordChangedAt", "lastLoginAt", "failedLoginAttempts", "lockedUntil"
) ON TABLE public."User" TO maushuu_auth_issuer;
GRANT UPDATE (
  "failedLoginAttempts", "lockedUntil", "lastLoginAt",
  "passwordHash", "passwordChangedAt", "mustChangePassword", "status", "updatedAt"
) ON TABLE public."User" TO maushuu_auth_issuer;

GRANT SELECT ("id", "status", "lockedUntil", "mustChangePassword")
  ON TABLE public."User" TO maushuu_conversion_verifier;

-- 2) public."UserSession"
REVOKE ALL ON TABLE public."UserSession"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT (
  "id", "userId", "createdAt", "expiresAt", "absoluteExpiresAt",
  "lastUsedAt", "revokedAt", "ipAddress", "userAgent"
) ON TABLE public."UserSession" TO maushuu_app_runtime;
GRANT UPDATE ("lastUsedAt", "revokedAt", "expiresAt") ON TABLE public."UserSession" TO maushuu_app_runtime;
GRANT DELETE ON TABLE public."UserSession" TO maushuu_app_runtime;

GRANT SELECT ("id", "userId", "revokedAt") ON TABLE public."UserSession" TO maushuu_auth_issuer;
GRANT UPDATE ("revokedAt") ON TABLE public."UserSession" TO maushuu_auth_issuer;

GRANT SELECT, INSERT ON TABLE public."UserSession" TO maushuu_conversion_verifier;

-- 3) public."AccountToken"
REVOKE ALL ON TABLE public."AccountToken"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT ("id", "userId", "type", "expiresAt", "usedAt", "createdAt")
  ON TABLE public."AccountToken" TO maushuu_app_runtime;
GRANT SELECT, INSERT, UPDATE ("usedAt")
  ON TABLE public."AccountToken" TO maushuu_auth_issuer;

-- 4) public."Ingredient" (non-existent "description" removed; 19 updatable columns only)
REVOKE ALL ON TABLE public."Ingredient"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT, INSERT, DELETE ON TABLE public."Ingredient" TO maushuu_app_runtime;
GRANT UPDATE (
  "name", "isActive", "updatedAt",
  "baseUnit", "brandName", "category",
  "caloriesPer100", "proteinPer100", "carbsPer100", "fatPer100", "fibrePer100",
  "nutritionBasisState", "nutritionStatus", "nutritionSource",
  "densityGramsPerMl", "densitySource",
  "gramsPerPiece", "gramsPerPieceSource",
  "expectedWastagePct"
) ON TABLE public."Ingredient" TO maushuu_app_runtime;
GRANT SELECT ON TABLE public."Ingredient" TO maushuu_conversion_verifier;
GRANT UPDATE ("densityStatus", "gramsPerPieceStatus", "updatedAt")
  ON TABLE public."Ingredient" TO maushuu_conversion_verifier;

-- 5) RBAC Lookup Tables & public."AuditLog"
REVOKE ALL ON TABLE public."UserRole", public."Role", public."RolePermission", public."Permission"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT ON TABLE public."UserRole", public."Role", public."RolePermission", public."Permission" TO maushuu_app_runtime;
GRANT SELECT ON TABLE public."UserRole", public."Role" TO maushuu_auth_issuer;
GRANT SELECT ON TABLE public."UserRole", public."Role", public."RolePermission", public."Permission" TO maushuu_conversion_verifier;

REVOKE ALL ON TABLE public."AuditLog"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;
GRANT SELECT, INSERT ON TABLE public."AuditLog" TO maushuu_app_runtime;
GRANT INSERT ON TABLE public."AuditLog" TO maushuu_auth_issuer;
GRANT INSERT ON TABLE public."AuditLog" TO maushuu_conversion_verifier;

-- 6) Wave B2 Non-Secret Operational Tables
REVOKE ALL ON TABLE
  public."MenuCycle",
  public."MenuCycleDay",
  public."MenuCycleItem",
  public."IngredientYieldFactor",
  public."IngredientAllergen"
  FROM PUBLIC, maushuu_app_runtime, maushuu_auth_issuer, maushuu_conversion_verifier;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public."MenuCycle",
  public."MenuCycleDay",
  public."MenuCycleItem",
  public."IngredientYieldFactor",
  public."IngredientAllergen"
  TO maushuu_app_runtime;

COMMIT;
```

#### 2.3 Phase 3 — Immediate Post-Migration DBA Cleanup & Migrations `#9`–`#14` Execution Continuity
Executed immediately after `prisma migrate deploy` completes Migration #8:

```sql
REVOKE CREATE ON SCHEMA public FROM maushuu_conversion_verifier;
REVOKE maushuu_conversion_verifier FROM maushuu_migration_owner;
```

- **Why Migrations `#9`–`#14` Still Run Without Verifier Membership or Schema `CREATE`:** Migrations `#9`–`#13` (Waves B1, B3, B4, B5, B6) and deferred Migration `#14` (Wave C) alter and create regular tables, enums, indexes, `CHECK` constraints, and foreign keys owned by `maushuu_migration_owner` inside `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`. None of Migrations `#9`–`#14` create, replace, or `ALTER FUNCTION ... OWNER TO` any `maushuu_conversion_verifier`-owned object, and `maushuu_migration_owner` already holds `CREATE` on `public` plus table ownership. Therefore, permanently revoking `maushuu_conversion_verifier` membership and `CREATE` on `public` immediately after Migration #8 never impedes Migrations `#9`–`#14` while preserving the strict `SECURITY DEFINER` boundary.

#### 2.4 Classification of Migration #8 Readiness (No Unmarked Placeholders)

| Category | Exact Scope Covered | Current Status & Notes |
|---|---|---|
| **(a) Fully Specified Executable SQL** | All 6 Wave B2 enums (`MealSlot`, `DietaryType`, `NutritionVerificationStatus`, `MeasurementUnit`, `IngredientState`, `MenuCycleStatus`); all 5 Wave B2 tables (`MenuCycle`, `MenuCycleDay`, `MenuCycleItem`, `IngredientYieldFactor`, `IngredientAllergen`); all `ALTER TABLE` DDL (`Meal`, `Ingredient`, `MealIngredient`, `MealModification`); all partial unique indexes & `CHECK` constraints; all 3 trigger functions + triggers (`fn_menu_cycle_published_defaults`, `fn_ingredient_conversion_guard`, `fn_ingredient_conversion_invalidate_meals`); all 3 `SECURITY DEFINER` functions (`authenticate_user_session`, `verify_ingredient_conversion_factor`, `issue_user_session`) with `SET search_path = pg_catalog, public` + schema qualification; pre-transfer ACLs & `ALTER FUNCTION ... OWNER TO`; corrected Single Authoritative Final Permission Block; Phase 1 & Phase 3 DBA commands | **100% SQL-specified** with zero descriptive placeholders remaining; matches `prisma/schema.prisma`, `prisma/migrations/*`, and `prisma/seed.ts` |
| **(b) SQL / Policy Requiring Documented Decision** | **1) `DEC-TO-TASTE-01`:** Handling non-zero verified-macro `TO_TASTE` ingredients (Option A strict `UNVERIFIED` / require weighed quantity [active safe default] vs Option B written materiality policy). **2) Future Multi-Currency Payments:** Any non-`'INR'` currency requires replacing `Payment_currency_supported_inr` + adding explicit FX/Refund ledger columns. **3) Future `Meal` Auto-Invalidation Beyond Conversion Factors:** Invalidation when `MealIngredient`, `IngredientYieldFactor`, or per-100g `Ingredient.*Per100` edits occur is currently designed at service-layer + `UNVERIFIED` default (not a separate Migration #8 SQL trigger — can be added explicitly if required before implementation) | Does **not** block Migration #8 DDL; safe defaults remain active |
| **(c) Remaining Deployment Prerequisites** | **1) DBA Role Bootstrap:** Create 4 `NOLOGIN NOINHERIT` roles (`maushuu_migration_owner`, `maushuu_app_runtime`, `maushuu_auth_issuer`, `maushuu_conversion_verifier`) + 3 separate `LOGIN` roles (`<migration_login_role>`, `<app_login_role>`, `<auth_login_role>`) with connection-start `ALTER ROLE ... SET role`, plus `ALTER DEFAULT PRIVILEGES` for remaining operational tables in Migrations `#9`–`#14`. **2) Parameter Redaction:** Set PostgreSQL `log_parameter_max_length = 0` so raw tokens/hashes passed to `authenticate_user_session`/`verify_ingredient_conversion_factor`/`issue_user_session` never hit logs. **3) Isolated Auth Container:** Separate `<auth_login_role>` credentials & runtime container for `/auth/login`, `/auth/logout`, `/auth/force-password-change`. **4) Existing Data Precondition:** Confirm `MealIngredient` holds `0` rows (or only valid `MeasurementUnit` strings) before enum cast in Step 2A-3. **5) Staging DB Execution:** Run against a disposable staging PostgreSQL 18 instance to verify runtime execution (Section 5) | Mandatory operational & staging checks prior to production cutover |

---

### 3. Corrections C & D — Authoritative Expanded Verification Queries (`V5-Rev16` & `V8-Rev16`) *(SUPERSEDED BY REVISION 17 — Invalid `has_*_privilege('public', ...)` pseudo-role calls, inner-join missing-table risk, and missing column `REFERENCES` checks replaced by `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev17`, `V5C-Rev17`, `V8A-Rev17`, and `V8B-Rev17` in Revision 17)*

#### 3.1 `V5-Rev16` — Comprehensive Effective Privilege Reconciliation (All 10 Protected Tables + Column Matrix + Function `EXECUTE` + Inherited Login Roles)

Substitute actual deployment login role names for `<app_login_role>` and `<auth_login_role>` when running `V5A-Rev16`, `V5B-Rev16`, and `V5C-Rev16`. Notice that **`V5A-Rev16` (table-level) is NEVER used alone to claim column-level restrictions** — `V5B-Rev16` explicitly inspects every column in `pg_catalog.pg_attribute` (`has_column_privilege`) across all 10 tables so no ungranted column can leak.

```sql
-- ============================================================================
-- V5A-Rev16: Table-Level Effective Privileges Across ALL 10 Protected Tables
-- (Includes BOTH functional NOLOGIN roles and LOGIN roles to catch inherited grants)
-- NOTE: Table-level SELECT/INSERT/UPDATE = true includes column-level grants;
--       use V5B-Rev16 below to verify exact permitted/denied columns.
-- ============================================================================
WITH expected_tables(schema_name, table_name) AS (
  VALUES
    ('public', 'User'),
    ('public', 'UserSession'),
    ('public', 'AccountToken'),
    ('public', 'Ingredient'),
    ('public', 'UserRole'),
    ('public', 'Role'),
    ('public', 'RolePermission'),
    ('public', 'Permission'),
    ('public', 'AuditLog'),
    ('public', '_prisma_migrations')
),
principals(role_name) AS (
  VALUES
    ('public'),
    ('maushuu_app_runtime'),
    ('maushuu_auth_issuer'),
    ('maushuu_conversion_verifier'),
    ('<app_login_role>'),
    ('<auth_login_role>')
)
SELECT
  t.table_name,
  p.role_name,
  pg_catalog.has_table_privilege(p.role_name, 'public."' || t.table_name || '"', 'SELECT') AS can_select_any_col,
  pg_catalog.has_table_privilege(p.role_name, 'public."' || t.table_name || '"', 'INSERT') AS can_insert_any_col,
  pg_catalog.has_table_privilege(p.role_name, 'public."' || t.table_name || '"', 'UPDATE') AS can_update_any_col,
  pg_catalog.has_table_privilege(p.role_name, 'public."' || t.table_name || '"', 'DELETE') AS can_delete_rows
FROM expected_tables t
CROSS JOIN principals p
ORDER BY t.table_name, p.role_name;
-- Required DELETE check highlights:
--   "UserSession" DELETE: true ONLY for maushuu_app_runtime & <app_login_role>; false for ALL others
--   "Ingredient"  DELETE: true ONLY for maushuu_app_runtime & <app_login_role>; false for ALL others
--   Other 8 tables DELETE: false for ALL 6 principals
--   "_prisma_migrations": ALL 4 booleans false for ALL 6 principals
```

```sql
-- ============================================================================
-- V5B-Rev16: Exhaustive Column-Level Exact-Set Reconciliation Across ALL 10 Tables
-- Computes exact granted column lists from pg_attribute and flags ANY missing OR
-- extra unexpected columns (missing_cols = '{}' AND extra_cols = '{}' required).
-- Explicitly proves Claims A, B, C, and D including inherited login-role grants.
-- ============================================================================
WITH expected_col_grants(role_name, table_name, priv_type, expected_cols) AS (
  VALUES
    -- -------------------- 1) "User" (14 columns) --------------------
    ('public', '<any>', 'SELECT', ARRAY[]::text[]), -- expanded below per principal
    ('maushuu_app_runtime', 'User', 'SELECT', ARRAY['id','email','phone','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('maushuu_app_runtime', 'User', 'INSERT', ARRAY['id','email','phone','status','mustChangePassword','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('maushuu_app_runtime', 'User', 'UPDATE', ARRAY['email','phone','status','mustChangePassword','lastLoginAt','emailVerifiedAt','phoneVerifiedAt','updatedAt']),
    ('<app_login_role>',    'User', 'SELECT', ARRAY['id','email','phone','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('<app_login_role>',    'User', 'INSERT', ARRAY['id','email','phone','status','mustChangePassword','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('<app_login_role>',    'User', 'UPDATE', ARRAY['email','phone','status','mustChangePassword','lastLoginAt','emailVerifiedAt','phoneVerifiedAt','updatedAt']),
    ('maushuu_auth_issuer', 'User', 'SELECT', ARRAY['id','email','passwordHash','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil']),
    ('maushuu_auth_issuer', 'User', 'INSERT', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'User', 'UPDATE', ARRAY['failedLoginAttempts','lockedUntil','lastLoginAt','passwordHash','passwordChangedAt','mustChangePassword','status','updatedAt']),
    ('<auth_login_role>',   'User', 'SELECT', ARRAY['id','email','passwordHash','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil']),
    ('<auth_login_role>',   'User', 'INSERT', ARRAY[]::text[]),
    ('<auth_login_role>',   'User', 'UPDATE', ARRAY['failedLoginAttempts','lockedUntil','lastLoginAt','passwordHash','passwordChangedAt','mustChangePassword','status','updatedAt']),
    ('maushuu_conversion_verifier', 'User', 'SELECT', ARRAY['id','status','lockedUntil','mustChangePassword']),
    ('maushuu_conversion_verifier', 'User', 'INSERT', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'User', 'UPDATE', ARRAY[]::text[]),

    -- -------------------- 2) "UserSession" (10 columns) --------------------
    ('maushuu_app_runtime', 'UserSession', 'SELECT', ARRAY['id','userId','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('maushuu_app_runtime', 'UserSession', 'INSERT', ARRAY[]::text[]),
    ('maushuu_app_runtime', 'UserSession', 'UPDATE', ARRAY['lastUsedAt','revokedAt','expiresAt']),
    ('<app_login_role>',    'UserSession', 'SELECT', ARRAY['id','userId','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('<app_login_role>',    'UserSession', 'INSERT', ARRAY[]::text[]),
    ('<app_login_role>',    'UserSession', 'UPDATE', ARRAY['lastUsedAt','revokedAt','expiresAt']),
    ('maushuu_auth_issuer', 'UserSession', 'SELECT', ARRAY['id','userId','revokedAt']),
    ('maushuu_auth_issuer', 'UserSession', 'INSERT', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'UserSession', 'UPDATE', ARRAY['revokedAt']),
    ('<auth_login_role>',   'UserSession', 'SELECT', ARRAY['id','userId','revokedAt']),
    ('<auth_login_role>',   'UserSession', 'INSERT', ARRAY[]::text[]),
    ('<auth_login_role>',   'UserSession', 'UPDATE', ARRAY['revokedAt']),
    ('maushuu_conversion_verifier', 'UserSession', 'SELECT', ARRAY['id','userId','tokenHash','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('maushuu_conversion_verifier', 'UserSession', 'INSERT', ARRAY['id','userId','tokenHash','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('maushuu_conversion_verifier', 'UserSession', 'UPDATE', ARRAY[]::text[]),

    -- -------------------- 3) "AccountToken" (8 columns) --------------------
    ('maushuu_app_runtime', 'AccountToken', 'SELECT', ARRAY['id','userId','type','expiresAt','usedAt','createdAt']),
    ('maushuu_app_runtime', 'AccountToken', 'INSERT', ARRAY[]::text[]),
    ('maushuu_app_runtime', 'AccountToken', 'UPDATE', ARRAY[]::text[]),
    ('<app_login_role>',    'AccountToken', 'SELECT', ARRAY['id','userId','type','expiresAt','usedAt','createdAt']),
    ('<app_login_role>',    'AccountToken', 'INSERT', ARRAY[]::text[]),
    ('<app_login_role>',    'AccountToken', 'UPDATE', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'AccountToken', 'SELECT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('maushuu_auth_issuer', 'AccountToken', 'INSERT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('maushuu_auth_issuer', 'AccountToken', 'UPDATE', ARRAY['usedAt']),
    ('<auth_login_role>',   'AccountToken', 'SELECT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('<auth_login_role>',   'AccountToken', 'INSERT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('<auth_login_role>',   'AccountToken', 'UPDATE', ARRAY['usedAt']),
    ('maushuu_conversion_verifier', 'AccountToken', 'SELECT', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'AccountToken', 'INSERT', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'AccountToken', 'UPDATE', ARRAY[]::text[]),

    -- -------------------- 4) "Ingredient" (23 columns) --------------------
    ('maushuu_app_runtime', 'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_app_runtime', 'Ingredient', 'INSERT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_app_runtime', 'Ingredient', 'UPDATE', ARRAY['name','isActive','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','gramsPerPiece','gramsPerPieceSource','expectedWastagePct']),
    ('<app_login_role>',    'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('<app_login_role>',    'Ingredient', 'INSERT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('<app_login_role>',    'Ingredient', 'UPDATE', ARRAY['name','isActive','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','gramsPerPiece','gramsPerPieceSource','expectedWastagePct']),
    ('maushuu_auth_issuer', 'Ingredient', 'SELECT', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'Ingredient', 'INSERT', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'Ingredient', 'UPDATE', ARRAY[]::text[]),
    ('<auth_login_role>',   'Ingredient', 'SELECT', ARRAY[]::text[]),
    ('<auth_login_role>',   'Ingredient', 'INSERT', ARRAY[]::text[]),
    ('<auth_login_role>',   'Ingredient', 'UPDATE', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_conversion_verifier', 'Ingredient', 'INSERT', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'Ingredient', 'UPDATE', ARRAY['densityStatus','gramsPerPieceStatus','updatedAt']),

    -- -------------------- 5..8) RBAC Lookup Tables --------------------
    ('maushuu_app_runtime', 'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_app_runtime', 'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_app_runtime', 'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('maushuu_app_runtime', 'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),
    ('<app_login_role>',    'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('<app_login_role>',    'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('<app_login_role>',    'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('<app_login_role>',    'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),
    ('maushuu_auth_issuer', 'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_auth_issuer', 'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_auth_issuer', 'RolePermission', 'SELECT', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'Permission',     'SELECT', ARRAY[]::text[]),
    ('<auth_login_role>',   'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('<auth_login_role>',   'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('<auth_login_role>',   'RolePermission', 'SELECT', ARRAY[]::text[]),
    ('<auth_login_role>',   'Permission',     'SELECT', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_conversion_verifier', 'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_conversion_verifier', 'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('maushuu_conversion_verifier', 'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),

    -- -------------------- 9) "AuditLog" (10 columns) --------------------
    ('maushuu_app_runtime', 'AuditLog', 'SELECT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_app_runtime', 'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_app_runtime', 'AuditLog', 'UPDATE', ARRAY[]::text[]),
    ('<app_login_role>',    'AuditLog', 'SELECT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<app_login_role>',    'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<app_login_role>',    'AuditLog', 'UPDATE', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'AuditLog', 'SELECT', ARRAY[]::text[]),
    ('maushuu_auth_issuer', 'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_auth_issuer', 'AuditLog', 'UPDATE', ARRAY[]::text[]),
    ('<auth_login_role>',   'AuditLog', 'SELECT', ARRAY[]::text[]),
    ('<auth_login_role>',   'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<auth_login_role>',   'AuditLog', 'UPDATE', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'AuditLog', 'SELECT', ARRAY[]::text[]),
    ('maushuu_conversion_verifier', 'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_conversion_verifier', 'AuditLog', 'UPDATE', ARRAY[]::text[])
),
-- Expand zero-privilege checks for PUBLIC across all 10 tables and INSERT/UPDATE = empty on RBAC & _prisma_migrations
all_protected_pairs AS (
  SELECT r.role_name, t.table_name, p.priv_type,
         COALESCE(e.expected_cols, ARRAY[]::text[]) AS expected_cols
  FROM (VALUES ('public'), ('maushuu_app_runtime'), ('maushuu_auth_issuer'), ('maushuu_conversion_verifier'), ('<app_login_role>'), ('<auth_login_role>')) AS r(role_name)
  CROSS JOIN (VALUES ('User'), ('UserSession'), ('AccountToken'), ('Ingredient'), ('UserRole'), ('Role'), ('RolePermission'), ('Permission'), ('AuditLog'), ('_prisma_migrations')) AS t(table_name)
  CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE')) AS p(priv_type)
  LEFT JOIN expected_col_grants e
    ON e.role_name = r.role_name
   AND e.table_name = t.table_name
   AND e.priv_type = p.priv_type
),
actual_col_grants AS (
  SELECT
    ap.role_name,
    ap.table_name,
    ap.priv_type,
    ap.expected_cols,
    COALESCE(
      pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
        FILTER (WHERE pg_catalog.has_column_privilege(ap.role_name, c.oid, a.attnum, ap.priv_type)),
      ARRAY[]::text[]
    ) AS actual_cols
  FROM all_protected_pairs ap
  JOIN pg_catalog.pg_class c ON c.relname = ap.table_name
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
  JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  GROUP BY ap.role_name, ap.table_name, ap.priv_type, ap.expected_cols
)
SELECT
  role_name,
  table_name,
  priv_type,
  ARRAY(SELECT x FROM pg_catalog.unnest(expected_cols) x EXCEPT SELECT y FROM pg_catalog.unnest(actual_cols) y) AS missing_cols,
  ARRAY(SELECT y FROM pg_catalog.unnest(actual_cols) y EXCEPT SELECT x FROM pg_catalog.unnest(expected_cols) x) AS extra_cols
FROM actual_col_grants
WHERE (ARRAY(SELECT x FROM pg_catalog.unnest(expected_cols) x EXCEPT SELECT y FROM pg_catalog.unnest(actual_cols) y) <> '{}'::text[])
   OR (ARRAY(SELECT y FROM pg_catalog.unnest(actual_cols) y EXCEPT SELECT x FROM pg_catalog.unnest(expected_cols) x) <> '{}'::text[])
ORDER BY table_name, role_name, priv_type;
-- MUST RETURN 0 ROWS! Any returned row indicates a missing or leaked column privilege on any of the 10 protected tables.
```

```sql
-- ============================================================================
-- V5C-Rev16: Function EXECUTE Privilege Reconciliation Across All 6 Functions
-- Verifies Claims D & E (including PUBLIC = false and inherited login roles)
-- ============================================================================
WITH expected_fn_exec(fn_signature, role_name, expected_can_exec) AS (
  VALUES
    -- 3 SECURITY DEFINER verifier-owned functions
    ('public.authenticate_user_session(text)', 'public',                      false),
    ('public.authenticate_user_session(text)', 'maushuu_app_runtime',         true),
    ('public.authenticate_user_session(text)', '<app_login_role>',            true),
    ('public.authenticate_user_session(text)', 'maushuu_auth_issuer',         false),
    ('public.authenticate_user_session(text)', '<auth_login_role>',           false),
    ('public.authenticate_user_session(text)', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('public.verify_ingredient_conversion_factor(text, text, numeric, text, text, text)', 'public',                      false),
    ('public.verify_ingredient_conversion_factor(text, text, numeric, text, text, text)', 'maushuu_app_runtime',         true),
    ('public.verify_ingredient_conversion_factor(text, text, numeric, text, text, text)', '<app_login_role>',            true),
    ('public.verify_ingredient_conversion_factor(text, text, numeric, text, text, text)', 'maushuu_auth_issuer',         false),
    ('public.verify_ingredient_conversion_factor(text, text, numeric, text, text, text)', '<auth_login_role>',           false),
    ('public.verify_ingredient_conversion_factor(text, text, numeric, text, text, text)', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('public.issue_user_session(text, text, text, text)', 'public',                      false),
    ('public.issue_user_session(text, text, text, text)', 'maushuu_app_runtime',         false),
    ('public.issue_user_session(text, text, text, text)', '<app_login_role>',            false),
    ('public.issue_user_session(text, text, text, text)', 'maushuu_auth_issuer',         true),
    ('public.issue_user_session(text, text, text, text)', '<auth_login_role>',           true),
    ('public.issue_user_session(text, text, text, text)', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    -- 3 migration-owner trigger functions (ZERO EXECUTE for PUBLIC, runtime, auth issuer, or verifier)
    ('public.fn_ingredient_conversion_guard()',            'public',                      false),
    ('public.fn_ingredient_conversion_guard()',            'maushuu_app_runtime',         false),
    ('public.fn_ingredient_conversion_guard()',            '<app_login_role>',            false),
    ('public.fn_ingredient_conversion_guard()',            'maushuu_auth_issuer',         false),
    ('public.fn_ingredient_conversion_guard()',            '<auth_login_role>',           false),
    ('public.fn_ingredient_conversion_guard()',            'maushuu_conversion_verifier', false),

    ('public.fn_ingredient_conversion_invalidate_meals()', 'public',                      false),
    ('public.fn_ingredient_conversion_invalidate_meals()', 'maushuu_app_runtime',         false),
    ('public.fn_ingredient_conversion_invalidate_meals()', '<app_login_role>',            false),
    ('public.fn_ingredient_conversion_invalidate_meals()', 'maushuu_auth_issuer',         false),
    ('public.fn_ingredient_conversion_invalidate_meals()', '<auth_login_role>',           false),
    ('public.fn_ingredient_conversion_invalidate_meals()', 'maushuu_conversion_verifier', false),

    ('public.fn_menu_cycle_published_defaults()',          'public',                      false),
    ('public.fn_menu_cycle_published_defaults()',          'maushuu_app_runtime',         false),
    ('public.fn_menu_cycle_published_defaults()',          '<app_login_role>',            false),
    ('public.fn_menu_cycle_published_defaults()',          'maushuu_auth_issuer',         false),
    ('public.fn_menu_cycle_published_defaults()',          '<auth_login_role>',           false),
    ('public.fn_menu_cycle_published_defaults()',          'maushuu_conversion_verifier', false)
)
SELECT
  fn_signature,
  role_name,
  expected_can_exec,
  pg_catalog.has_function_privilege(role_name, fn_signature, 'EXECUTE') AS actual_can_exec
FROM expected_fn_exec
WHERE pg_catalog.has_function_privilege(role_name, fn_signature, 'EXECUTE') IS DISTINCT FROM expected_can_exec
ORDER BY fn_signature, role_name;
-- MUST RETURN 0 ROWS! Any returned row indicates a missing or unintended EXECUTE grant (e.g., PUBLIC leak).
```

#### 3.2 `V8-Rev16` — `pg_proc.proowner`, Signature, `prosecdef`, `proconfig` `search_path`, Phase 3 Cleanup & `public` Schema `CREATE` Lockdown

```sql
-- ============================================================================
-- V8A-Rev16: Exact Catalog Inspection via pg_proc, pg_namespace, pg_roles
-- Verifies exact identity signatures, pg_proc.proowner, prosecdef, proconfig
-- (search_path = pg_catalog, public), PUBLIC EXECUTE = false, and overload count
-- ============================================================================
WITH expected_functions(fn_name, expected_args, expected_owner, expected_secdef, expected_public_exec, expected_runtime_exec, expected_auth_exec) AS (
  VALUES
    ('authenticate_user_session',
     'p_raw_session_token text',
     'maushuu_conversion_verifier', true, false, true, false),
    ('verify_ingredient_conversion_factor',
     'p_ingredient_id text, p_factor_type text, p_expected_value numeric, p_expected_source text, p_raw_session_token text, p_ip_address text DEFAULT NULL::text',
     'maushuu_conversion_verifier', true, false, true, false),
    ('issue_user_session',
     'p_user_id text, p_token_hash text, p_ip_address text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text',
     'maushuu_conversion_verifier', true, false, false, true),
    ('fn_ingredient_conversion_guard',
     '',
     'maushuu_migration_owner', false, false, false, false),
    ('fn_ingredient_conversion_invalidate_meals',
     '',
     'maushuu_migration_owner', true, false, false, false),
    ('fn_menu_cycle_published_defaults',
     '',
     'maushuu_migration_owner', false, false, false, false)
)
SELECT
  ef.fn_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_args,
  pg_catalog.pg_get_function_arguments(p.oid)          AS full_args,
  r.rolname                                            AS actual_owner,
  ef.expected_owner,
  p.prosecdef                                          AS actual_secdef,
  p.proconfig                                          AS actual_proconfig,
  pg_catalog.has_function_privilege('public',              p.oid, 'EXECUTE') AS public_exec,
  pg_catalog.has_function_privilege('maushuu_app_runtime', p.oid, 'EXECUTE') AS runtime_exec,
  pg_catalog.has_function_privilege('maushuu_auth_issuer', p.oid, 'EXECUTE') AS auth_exec,
  (SELECT COUNT(*) FROM pg_catalog.pg_proc p2
   JOIN pg_catalog.pg_namespace n2 ON n2.oid = p2.pronamespace
   WHERE n2.nspname = 'public' AND p2.proname = ef.fn_name) AS overload_count
FROM expected_functions ef
LEFT JOIN pg_catalog.pg_namespace n
  ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_proc p
  ON p.pronamespace = n.oid
 AND p.proname = ef.fn_name
 AND pg_catalog.pg_get_function_arguments(p.oid) = ef.expected_args
LEFT JOIN pg_catalog.pg_roles r
  ON r.oid = p.proowner
ORDER BY ef.fn_name;
-- Required assertions on every row (plus zero NULL p.oid rows):
--   1. p.oid IS NOT NULL and overload_count = 1 (no stray legacy signatures such as p_session_token_hash)
--   2. actual_owner = expected_owner
--   3. actual_secdef = ef.expected_secdef
--   4. 'search_path=pg_catalog, public' = ANY(actual_proconfig)
--   5. public_exec = false; runtime_exec = ef.expected_runtime_exec; auth_exec = ef.expected_auth_exec
```

```sql
-- ============================================================================
-- V8B-Rev16: Phase 3 Post-Migration Cleanup, Role Membership & public CREATE Lock
-- ============================================================================
SELECT
  pg_catalog.has_schema_privilege('public',                      'public', 'CREATE') AS public_has_schema_create,   -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_conversion_verifier', 'public', 'CREATE') AS verifier_has_schema_create, -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_app_runtime',         'public', 'CREATE') AS runtime_has_schema_create,  -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_auth_issuer',         'public', 'CREATE') AS auth_has_schema_create,     -- MUST BE false
  pg_catalog.has_schema_privilege('<app_login_role>',            'public', 'CREATE') AS app_login_schema_create,    -- MUST BE false
  pg_catalog.has_schema_privilege('<auth_login_role>',           'public', 'CREATE') AS auth_login_schema_create,   -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_migration_owner',     'public', 'CREATE') AS mig_has_schema_create,      -- MUST BE true
  (SELECT rolcanlogin FROM pg_catalog.pg_roles WHERE rolname = 'maushuu_conversion_verifier') AS verifier_can_login, -- MUST BE false
  (SELECT rolinherit  FROM pg_catalog.pg_roles WHERE rolname = 'maushuu_conversion_verifier') AS verifier_inherits,  -- MUST BE false
  (SELECT COUNT(*) FROM pg_catalog.pg_auth_members am
   JOIN pg_catalog.pg_roles r ON r.oid = am.roleid
   WHERE r.rolname = 'maushuu_conversion_verifier')                                  AS verifier_member_count,      -- MUST BE 0
  pg_catalog.pg_has_role('maushuu_migration_owner', 'maushuu_conversion_verifier', 'MEMBER') AS mig_in_verifier,    -- MUST BE false
  pg_catalog.pg_has_role('<migration_login_role>',  'maushuu_conversion_verifier', 'MEMBER') AS mig_login_verifier, -- MUST BE false
  pg_catalog.pg_has_role('maushuu_app_runtime',     'maushuu_conversion_verifier', 'MEMBER') AS app_in_verifier,    -- MUST BE false
  pg_catalog.pg_has_role('<app_login_role>',        'maushuu_conversion_verifier', 'MEMBER') AS app_login_verifier, -- MUST BE false
  pg_catalog.pg_has_role('maushuu_auth_issuer',     'maushuu_conversion_verifier', 'MEMBER') AS auth_in_verifier,   -- MUST BE false
  pg_catalog.pg_has_role('<auth_login_role>',       'maushuu_conversion_verifier', 'MEMBER') AS auth_login_verifier;-- MUST BE false
```

---

### 4. Correction F — Updated Validation Scenarios (`N28`–`N30`) & `A`–`J` Traceability Matrix *(SUPERSEDED BY REVISION 17 Section 3)*

1. **Scenario N28 *(Updated Revision 16)* — 10-Table Least-Privilege & `SECURITY DEFINER` Execution Audit:**
   - **Setup:** Post-Migration #8 database executing full Phase 1 → Phase 2 → Phase 3 with seeded RBAC (`ADMIN`, `KITCHEN`, `CUSTOMER`) and active `ADMIN` + `CUSTOMER` users.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`), `<auth_login_role>` (`maushuu_auth_issuer`), and `SECURITY DEFINER` calls owned by `maushuu_conversion_verifier`.
   - **Action & Expected Result:**
     - *(Requirement A)* `V5B-Rev16` proves `maushuu_conversion_verifier` reads ONLY `"id"`, `"status"`, `"lockedUntil"`, `"mustChangePassword"` on `"User"` (`missing_cols = '{}'`, `extra_cols = '{}'`) and cannot read `"passwordHash"`.
     - *(Requirement B)* `SELECT "passwordHash" FROM "User"`, `SELECT "tokenHash" FROM "UserSession"`, `INSERT INTO "UserSession" (...)`, and `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED'` as `<app_login_role>` ALL fail **`SQLSTATE 42501`**, matching `V5B-Rev16` (and `"Ingredient"` `UPDATE` works cleanly on all 19 non-restricted columns without erroring on any phantom `"description"` column).
     - *(Requirement C)* `<auth_login_role>` reads `"User"` auth columns for Argon2id verification, updates lockout/password fields, revokes `"UserSession"."revokedAt"`, manages `"AccountToken"`, and fails **`42501`** on `"User"` `DELETE`, direct `"UserSession"` `INSERT`, `"Permission"`/`"RolePermission"`/`"Ingredient"` access, or `"AuditLog"` `SELECT`.
| **E** | `public.verify_ingredient_conversion_factor(...)` is owned by `maushuu_conversion_verifier`, hardened with `SET search_path = pg_catalog, public`, and promotes ONLY for `ADMIN` (`MANAGE:kitchen.bom_ingredients`) while invalidating linked meals via `fn_ingredient_conversion_invalidate_meals()` | `V4` + `V5B-Rev16` + `V5C-Rev16` + `V8A-Rev16` (`verify_ingredient_conversion_factor`, `fn_ingredient_conversion_guard`, `fn_ingredient_conversion_invalidate_meals`) | `Scenario N6`–`N9`, `Scenario N13`–`N15`, `Scenario N17`, `Scenario N21`, `Scenario N28`, `Scenario N29`, `Scenario N30` | `V8A-Rev16` confirms `verifier` owns `verify_ingredient_conversion_factor` and `migration_owner` owns the 2 trigger functions with fixed `search_path`; `ADMIN` succeeds + writes `AuditLog` + marks meals `NEEDS_RECALCULATION`; non-`ADMIN` / stale / invalid token fails `42501`/`40001` |
| **F** | `public.issue_user_session(...)` is owned by `maushuu_conversion_verifier`, hardened with `SET search_path = pg_catalog, public`, uses `pg_catalog.pg_advisory_xact_lock`, enforces `mustChangePassword = false`, and is callable ONLY by `maushuu_auth_issuer`/verifier | `V4` + `V5C-Rev16` + `V8A-Rev16` (`fn_name = 'issue_user_session'`) | `Scenario N20`, `Scenario N21`, `Scenario N22`, `Scenario N23`, `Scenario N27`, `Scenario N28`, `Scenario N29`, `Scenario N30` | `V8A-Rev16` shows `actual_owner = 'maushuu_conversion_verifier'`, `prosecdef = true`, `search_path=pg_catalog, public`, `auth_exec = true`, `runtime_exec = false`, `public_exec = false`; active unlocked users issue cleanly; `mustChangePassword = true` fails `42501` |
| **G** | Complete 3-phase function ownership transfer executes cleanly under `maushuu_migration_owner` | `V8A-Rev16` + `V8B-Rev16` + `V9` | `Scenario N24`, `Scenario N29` | Phase 1–3 complete cleanly under `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`; `V8A-Rev16` shows all 6 functions (`overload_count = 1`) with exact owners and `proconfig` |
| **H** | `maushuu_migration_owner` & `<migration_login_role>` retain zero verifier membership after Phase 3 cleanup, while Migrations `#9`–`#14` still run | `V8B-Rev16` + `V9` | `Scenario N24`, `Scenario N29` | `V8B-Rev16` confirms `verifier_member_count = 0`, `mig_in_verifier = false`, `mig_login_verifier = false`, `verifier_has_schema_create = false`; `SET ROLE maushuu_conversion_verifier` fails `42501`; Migrations `#9`–`#14` proceed |
| **I** | Neither `maushuu_app_runtime` nor `maushuu_auth_issuer` (nor `PUBLIC`) can `SET ROLE maushuu_conversion_verifier`, create objects in `public`, or invoke unintended `EXECUTE` privileges | `V5C-Rev16` + `V8A-Rev16` + `V8B-Rev16` | `Scenario N16`, `Scenario N25`, `Scenario N26`, `Scenario N29`, `Scenario N30` | `V5C-Rev16` returns `0` mismatch rows; `V8B-Rev16` shows `CREATE = false` & `MEMBER = false` across runtime/auth/public; direct `SET ROLE` / `CREATE TABLE public.*` fails `42501` |
| **J** | Final effective PostgreSQL privileges across ALL 10 protected tables, columns, inherited login roles, function owners/signatures/`search_path`, and schema `CREATE` match documented matrices 100% | `V5A-Rev16` + `V5B-Rev16` + `V5C-Rev16` + `V8A-Rev16` + `V8B-Rev16` | `Scenario N28`, `Scenario N29`, `Scenario N30` | `V5B-Rev16` = `0` rows; `V5C-Rev16` = `0` rows; `V5A-Rev16` `DELETE` & `_prisma_migrations` rules pass; `V8A-Rev16` returns all 6 expected rows matching specs; `V8B-Rev16` passes all boolean/count assertions |

---

### 5. Final Read-Only Technical Review & Staging-Only Verification Items

#### 5.1 Read-Only Static Design Verification Results
- **SQL Syntax & Execution Ordering:** Enum creation precedes table/alter DDL (`Step 2A-1` → `2A-2`/`2A-3`); trigger functions precede `CREATE TRIGGER` (`Step 2A-4`); `SECURITY DEFINER` functions (`Step 2B`) precede `REVOKE`/`GRANT EXECUTE` (`Step 2C`) and `ALTER FUNCTION ... OWNER TO` (`Step 2D`), which precede the Single Authoritative Final Permission Block (`Step 2E`) before `COMMIT` and Phase 3 cleanup. Dropping `MealIngredient_mealId_ingredientId_key` and `MealIngredient_mealId_fkey` before re-adding the 3-column unique key and `ON DELETE CASCADE` FK matches existing migration [`20260926193617_add_full_system_models`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/migrations/20260926193617_add_full_system_models/migration.sql).
- **Schema Consistency Catch Fixed:** Removed phantom `"description"` from `public."Ingredient"` `GRANT UPDATE` (`prisma/schema.prisma` confirmed `Ingredient` has `id, name, isActive, createdAt, updatedAt` + 18 Wave B2 columns, including `expectedWastagePct`).
- **`SECURITY DEFINER` & `search_path` Safety:** All three verifier-owned functions and `fn_ingredient_conversion_invalidate_meals()` specify `SECURITY DEFINER`, `SET search_path = pg_catalog, public`, explicit `public.*`/`pg_catalog.*` qualification, zero dynamic SQL, zero temp objects, and schema `public` `CREATE` locked exclusively to `maushuu_migration_owner` after Phase 3. `fn_ingredient_conversion_guard()` and `fn_menu_cycle_published_defaults()` remain `SECURITY INVOKER` owned by `maushuu_migration_owner` with the same fixed `search_path = pg_catalog, public`.
- **RBAC Seed Consistency:** Checked against [`prisma/seed.ts`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/seed.ts) (`ROLE_PERMISSION_MAP`): only `ADMIN` holds `MANAGE:kitchen.bom_ingredients`; `KITCHEN` (`CREATE, READ, UPDATE`) and `MANAGER` (`READ, UPDATE`) lack `MANAGE`, matching `verify_ingredient_conversion_factor`'s SQL predicate.

#### 5.2 Items That Cannot Be Proven Without a Live Staging PostgreSQL 18 Test
1. **Runtime Execution of Complete Migration #8 DDL & Prisma 7 Runner Interaction:** Confirming `npx prisma migrate deploy --config prisma7.config.ts` executes the full `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;` Migration #8 SQL cleanly under PostgreSQL 18 (especially casting `MealIngredient.unit` and `_prisma_migrations` insert timing around `SET LOCAL ROLE`).
2. **Exact `pg_proc.proconfig` Text Serialization Check:** Verifying in live PG 18 whether `SET search_path = pg_catalog, public` serializes verbatim as `'search_path=pg_catalog, public'` (spacing after comma in `pg_proc.proconfig` array elements) for `V8A-Rev16` assertion #4.
3. **Runtime Execution of `V5A-Rev16`, `V5B-Rev16`, `V5C-Rev16`, `V8A-Rev16`, `V8B-Rev16`:** Executing the verification queries against live seeded roles (`<app_login_role>`, `<auth_login_role>`, `<migration_login_role>`) to observe actual `0`-row mismatches and `SQLSTATE 42501` / `40001` errors (`Scenarios N1`–`N30`).
4. **Concurrent Runtime Validation (`M1`–`M3`, `N9`, `pg_catalog.pg_advisory_xact_lock`, & `trg_menu_cycle_published_defaults`):** Observing parallel-session lock behavior and `DEFERRED` constraint-trigger firing under real `READ COMMITTED` transactions.
5. **PostgreSQL Log Redaction Validation (`log_parameter_max_length = 0`):** Verifying under live PG logging (`log_statement` / `log_min_duration_statement`) that raw session tokens and hashes never appear in PostgreSQL server logs.

---

### 6. Document Revision History Summary (Revisions 1–16)

| Revision | Summary of Additions & Corrections | Status |
|---|---|---|
| **Revisions 1–13** | Core schema design, webhook idempotency/claim-lease, Menu Option B + publication guard, FEFO shortage block, `Tax` XOR, INR-only payments, provenance + `DEC-TO-TASTE-01`, bidirectional invalidation, `trg_ingredient_conversion_guard`, raw-token SHA-256 verification, `prisma/seed.ts` audit, isolated `maushuu_auth_issuer`, `N1`–`N26` | Valid core baseline preserved; superseded details clearly marked |
| **Revision 14** | Grant-ordered `"UserSession"`, explicit `BEGIN; SET LOCAL ROLE ...; COMMIT;` Prisma 7 migration transactions, 4-tier threat model (`A, B, C1–C3, D`), `mustChangePassword = false` gate + `N27` | Valid core preserved; superseded details marked |
| **Revision 15** | Single Authoritative Final Permission Block restoring `maushuu_conversion_verifier` read-only `SELECT` on `"User"`, replacing `"User" FOR UPDATE` with `pg_advisory_xact_lock`, executable 3-phase `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` + Phase 3 cleanup, `V5-Rev15` / `V8-Rev15`, Scenarios `N28`–`N30` + Matrix `A`–`J` | Valid 3-phase ownership-transfer baseline preserved; `search_path = public, pg_temp`, descriptive `Step 2A`/`Step 2B` placeholders, non-existent `"Ingredient"."description"` grant, and partial `V5-Rev15`/`V8-Rev15` **superseded by Revision 16** |
| **Revision 16** | `SET search_path = pg_catalog, public` + explicit `public.*`/`pg_catalog.*` qualification on all `SECURITY DEFINER` & trigger functions, complete placeholder-free executable Migration #8 SQL, removal of non-existent `"Ingredient"."description"` grant, `V5-Rev16` / `V8-Rev16`, updated `N28`–`N30` + `A`–`J` | Valid Migration #8 DDL & `search_path` baseline preserved; `has_*_privilege('public', ...)` pseudo-role calls, inner-join missing-table risk in `V5B`, and missing column-level `REFERENCES` checks **superseded by Revision 17** |
| **Revision 17** | **`PUBLIC` pseudo-role ACL inspection via `pg_catalog.aclexplode()` (`grantee = 0`) + `acldefault()` + `pg_catalog.pg_default_acl`** across `V5A`/`V5B`/`V5C`/`V8A`/`V8B-Rev17` (**zero `has_*_privilege('public', ...)` calls**), **explicit 10-table existence validation (`V5-EXIST-Rev17` + `LEFT JOIN` guards)**, **column-level `REFERENCES` exact-set reconciliation in `V5B-Rev17`**, **updated `N28`–`N30` & `A`–`J` Traceability Matrix**, and **documentation-only consistency review** | **Current Final Pre-Implementation Specification** |

---

## Final Technical Review – Revision 17 – PostgreSQL `PUBLIC` ACL, Table-Existence & Column `REFERENCES` Verification Corrections

Revision 17 resolves the remaining PostgreSQL verification-query defects identified during the Revision 16 review while **preserving the entire existing permission architecture and Migration #8 SQL unchanged**:
- Zero changes to the intended privileges of `maushuu_app_runtime`, `<app_login_role>`, `maushuu_auth_issuer`, `<auth_login_role>`, `maushuu_conversion_verifier`, or `maushuu_migration_owner`.
- Zero additional privileges granted to any role merely to satisfy a verification query.
- Zero changes to Migration #8's DDL, triggers, `SECURITY DEFINER` functions, `SET search_path = pg_catalog, public` configuration, three-phase ownership transfer, webhook/FEFO/INR/`DEC-TO-TASTE-01` business rules, or deferred Wave C (Migration `#14`).

---

### 1. Summary of Revision 17 Corrections

1. **Correct All `PUBLIC` Pseudo-Role Checks (`aclexplode()` + `grantee = 0` + `acldefault()` + `pg_default_acl`):**
   - In PostgreSQL, `PUBLIC` is a built-in pseudo-role (`grantee OID = 0` in ACL arrays) and is **not** a row in `pg_catalog.pg_roles`. Calling `has_table_privilege('public', ...)`, `has_column_privilege('public', ...)`, `has_function_privilege('public', ...)`, or `has_schema_privilege('public', ...)` raises `ERROR: role "public" does not exist`.
   - Across `V5A-Rev17`, `V5B-Rev17`, `V5C-Rev17`, `V8A-Rev17`, and `V8B-Rev17`, **all `PUBLIC` checks inspect ACLs directly using `pg_catalog.aclexplode(COALESCE(..., pg_catalog.acldefault(...)))` filtered on `grantee = 0`** alongside **`pg_catalog.pg_default_acl`** inspection — detecting BOTH direct `GRANT ... TO PUBLIC` grants AND unexpected `PUBLIC` privileges inherited from null/default ACLs (such as `pg_proc.proacl IS NULL` default `EXECUTE` to `PUBLIC` or missing `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`).
   - All checks against real roles (`maushuu_app_runtime`, `<app_login_role>`, `maushuu_auth_issuer`, `<auth_login_role>`, `maushuu_conversion_verifier`, `maushuu_migration_owner`, `<migration_login_role>`) continue using `pg_catalog.has_*_privilege()`.

2. **Explicit Existence Validation for All 10 Protected Tables (`V5-EXIST-Rev17` + `LEFT JOIN` Guards):**
   - Revision 16's `V5B-Rev16` used `INNER JOIN` on `pg_class`, `pg_namespace`, and `pg_attribute`, so a missing or dropped protected table would silently return zero mismatch rows instead of failing.
   - Revision 17 adds standalone **`V5-EXIST-Rev17`** (requiring all 10 protected tables — `"User"`, `"UserSession"`, `"AccountToken"`, `"Ingredient"`, `"UserRole"`, `"Role"`, `"RolePermission"`, `"Permission"`, `"AuditLog"`, `"_prisma_migrations"` — to exist with `existence_status = 'OK'`) AND converts both **`V5A-Rev17`** and **`V5B-Rev17`** to **`LEFT JOIN`**, emitting an explicit `'MISSING_PROTECTED_TABLE'` failure row whenever any protected table is absent.

3. **Column-Level `REFERENCES` Privilege Reconciliation (`V5B-Rev17` + `V5A-Rev17`):**
   - `REFERENCES` controls foreign-key creation against referenced columns and must belong strictly to table owner `maushuu_migration_owner` (`DDL`), never to `PUBLIC`, `maushuu_app_runtime`, `<app_login_role>`, `maushuu_auth_issuer`, `<auth_login_role>`, or `maushuu_conversion_verifier`.
   - `V5B-Rev17` extends exact-set column comparison (`missing_cols`, `extra_cols`) from `('SELECT', 'INSERT', 'UPDATE')` to **`('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')`** across all 10 protected tables and all 6 principals (`ARRAY[]::text[]` expected for `REFERENCES` on every table/principal pair), detecting both missing and unexpected `REFERENCES` grants (including via column-level ACLs, table-level ACLs, default ACLs, or inherited login roles). `V5A-Rev17` likewise reports table-level `REFERENCES`.

---

### 2. Authoritative Corrected Verification Queries (`V5-Rev17` & `V8-Rev17`)

Substitute actual deployment login role names for `<app_login_role>`, `<auth_login_role>`, and `<migration_login_role>` before running in staging/production verification.

#### 2.1 `V5-EXIST-Rev17` — Explicit Protected-Table Existence Check (All 10 Tables)

```sql
-- ============================================================================
-- V5-EXIST-Rev17: Explicit Existence & Owner Check for All 10 Protected Tables
-- Guarantees a missing table always fails visibly (never masked by INNER JOIN).
-- Expected Result: Exactly 10 rows, ALL with table_exists = true and 'OK'.
-- ============================================================================
WITH protected_tables(schema_name, table_name) AS (
  VALUES
    ('public', 'User'),
    ('public', 'UserSession'),
    ('public', 'AccountToken'),
    ('public', 'Ingredient'),
    ('public', 'UserRole'),
    ('public', 'Role'),
    ('public', 'RolePermission'),
    ('public', 'Permission'),
    ('public', 'AuditLog'),
    ('public', '_prisma_migrations')
)
SELECT
  t.schema_name,
  t.table_name,
  (c.oid IS NOT NULL)              AS table_exists,
  r.rolname                        AS actual_owner,
  CASE
    WHEN c.oid IS NULL THEN 'FAIL: MISSING_PROTECTED_TABLE'
    WHEN r.rolname IS DISTINCT FROM 'maushuu_migration_owner' THEN 'FAIL: UNEXPECTED_TABLE_OWNER'
    ELSE 'OK'
  END                              AS existence_status
FROM protected_tables t
LEFT JOIN pg_catalog.pg_namespace n
  ON n.nspname = t.schema_name
LEFT JOIN pg_catalog.pg_class c
  ON c.relnamespace = n.oid
 AND c.relname = t.table_name
 AND c.relkind IN ('r', 'p')
LEFT JOIN pg_catalog.pg_roles r
  ON r.oid = c.relowner
ORDER BY t.table_name;
```

#### 2.2 `V5A-Rev17` — Table-Level Effective Privileges (All 10 Tables, `REFERENCES` Included, `PUBLIC` via ACL)

```sql
-- ============================================================================
-- V5A-Rev17: Table-Level Effective Privileges Across ALL 10 Protected Tables
-- - Actual roles & login roles checked via pg_catalog.has_table_privilege().
-- - Pseudo-role PUBLIC checked via pg_catalog.aclexplode(COALESCE(relacl, acldefault('r', relowner)))
--   where grantee = 0 (ZERO has_table_privilege('public', ...) calls).
-- - Missing tables surface as table_exists = false (FAIL: MISSING_PROTECTED_TABLE).
-- - NOTE: Table-level SELECT/INSERT/UPDATE = true includes column-level grants;
--         always pair with V5B-Rev17 to verify exact column restrictions.
-- ============================================================================
WITH protected_tables(schema_name, table_name) AS (
  VALUES
    ('public', 'User'),
    ('public', 'UserSession'),
    ('public', 'AccountToken'),
    ('public', 'Ingredient'),
    ('public', 'UserRole'),
    ('public', 'Role'),
    ('public', 'RolePermission'),
    ('public', 'Permission'),
    ('public', 'AuditLog'),
    ('public', '_prisma_migrations')
),
real_roles(role_name) AS (
  VALUES
    ('maushuu_app_runtime'),
    ('<app_login_role>'),
    ('maushuu_auth_issuer'),
    ('<auth_login_role>'),
    ('maushuu_conversion_verifier')
),
table_catalog AS (
  SELECT
    t.schema_name,
    t.table_name,
    c.oid       AS table_oid,
    c.relacl,
    c.relowner
  FROM protected_tables t
  LEFT JOIN pg_catalog.pg_namespace n
    ON n.nspname = t.schema_name
  LEFT JOIN pg_catalog.pg_class c
    ON c.relnamespace = n.oid
   AND c.relname = t.table_name
   AND c.relkind IN ('r', 'p')
)
SELECT
  tc.table_name,
  rr.role_name,
  (tc.table_oid IS NOT NULL) AS table_exists,
  CASE WHEN tc.table_oid IS NOT NULL THEN pg_catalog.has_table_privilege(rr.role_name, tc.table_oid, 'SELECT')     ELSE NULL END AS can_select_any_col,
  CASE WHEN tc.table_oid IS NOT NULL THEN pg_catalog.has_table_privilege(rr.role_name, tc.table_oid, 'INSERT')     ELSE NULL END AS can_insert_any_col,
  CASE WHEN tc.table_oid IS NOT NULL THEN pg_catalog.has_table_privilege(rr.role_name, tc.table_oid, 'UPDATE')     ELSE NULL END AS can_update_any_col,
  CASE WHEN tc.table_oid IS NOT NULL THEN pg_catalog.has_table_privilege(rr.role_name, tc.table_oid, 'DELETE')     ELSE NULL END AS can_delete_rows,
  CASE WHEN tc.table_oid IS NOT NULL THEN pg_catalog.has_table_privilege(rr.role_name, tc.table_oid, 'REFERENCES') ELSE NULL END AS can_reference_any_col
FROM table_catalog tc
CROSS JOIN real_roles rr

UNION ALL

SELECT
  tc.table_name,
  'PUBLIC (grantee=0 ACL)' AS role_name,
  (tc.table_oid IS NOT NULL) AS table_exists,
  CASE WHEN tc.table_oid IS NOT NULL THEN EXISTS (
    SELECT 1 FROM pg_catalog.aclexplode(COALESCE(tc.relacl, pg_catalog.acldefault('r', tc.relowner))) a
    WHERE a.grantee = 0 AND a.privilege_type = 'SELECT'
  ) ELSE NULL END AS can_select_any_col,
  CASE WHEN tc.table_oid IS NOT NULL THEN EXISTS (
    SELECT 1 FROM pg_catalog.aclexplode(COALESCE(tc.relacl, pg_catalog.acldefault('r', tc.relowner))) a
    WHERE a.grantee = 0 AND a.privilege_type = 'INSERT'
  ) ELSE NULL END AS can_insert_any_col,
  CASE WHEN tc.table_oid IS NOT NULL THEN EXISTS (
    SELECT 1 FROM pg_catalog.aclexplode(COALESCE(tc.relacl, pg_catalog.acldefault('r', tc.relowner))) a
    WHERE a.grantee = 0 AND a.privilege_type = 'UPDATE'
  ) ELSE NULL END AS can_update_any_col,
  CASE WHEN tc.table_oid IS NOT NULL THEN EXISTS (
    SELECT 1 FROM pg_catalog.aclexplode(COALESCE(tc.relacl, pg_catalog.acldefault('r', tc.relowner))) a
    WHERE a.grantee = 0 AND a.privilege_type = 'DELETE'
  ) ELSE NULL END AS can_delete_rows,
  CASE WHEN tc.table_oid IS NOT NULL THEN EXISTS (
    SELECT 1 FROM pg_catalog.aclexplode(COALESCE(tc.relacl, pg_catalog.acldefault('r', tc.relowner))) a
    WHERE a.grantee = 0 AND a.privilege_type = 'REFERENCES'
  ) ELSE NULL END AS can_reference_any_col
FROM table_catalog tc
ORDER BY table_name, role_name;
-- Required assertions across all 60 rows:
--   1. table_exists = true on ALL 60 rows.
--   2. can_reference_any_col = false on ALL 60 rows.
--   3. can_delete_rows = true ONLY on ("UserSession", runtime/<app_login_role>) & ("Ingredient", runtime/<app_login_role>); false on all others.
--   4. "PUBLIC (grantee=0 ACL)" & "_prisma_migrations": ALL 5 privilege booleans MUST BE false.
```

#### 2.3 `V5B-Rev17` — Exhaustive Column-Level Exact-Set Reconciliation (`SELECT`, `INSERT`, `UPDATE`, `REFERENCES` + Existence Guard + `PUBLIC` ACL & Default-ACL Inspection) *(SUPERSEDED BY REVISION 18 — see `V5B-Rev18` in Revision 18 Section 2 for deduplicated missing-table reporting and global+schema `pg_default_acl` scope labeling)*

```sql
-- ============================================================================
-- V5B-Rev17: Exhaustive Column-Level Exact-Set Reconciliation Across ALL 10 Tables
-- - Covers SELECT, INSERT, UPDATE, AND REFERENCES across all 10 protected tables.
--   (REFERENCES expected column list = ARRAY[]::text[] on ALL 10 tables for ALL 6 principals.)
-- - Real roles & login roles checked via pg_catalog.has_column_privilege().
-- - Pseudo-role PUBLIC checked via pg_catalog.aclexplode() with grantee = 0 across:
--     (a) Table ACLs:   COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))
--     (b) Column ACLs:  COALESCE(a.attacl, ARRAY[]::aclitem[])
--     (c) Default ACLs: pg_catalog.pg_default_acl (defaclobjtype = 'r')
-- - Uses LEFT JOIN to pg_class / pg_attribute so any missing table explicitly fails
--   with failure_reason = 'MISSING_PROTECTED_TABLE' instead of disappearing.
-- - Expected Result: 0 ROWS. Any returned row represents a failure.
-- ============================================================================
WITH protected_tables(schema_name, table_name) AS (
  VALUES
    ('public', 'User'),
    ('public', 'UserSession'),
    ('public', 'AccountToken'),
    ('public', 'Ingredient'),
    ('public', 'UserRole'),
    ('public', 'Role'),
    ('public', 'RolePermission'),
    ('public', 'Permission'),
    ('public', 'AuditLog'),
    ('public', '_prisma_migrations')
),
real_roles(role_name) AS (
  VALUES
    ('maushuu_app_runtime'),
    ('<app_login_role>'),
    ('maushuu_auth_issuer'),
    ('<auth_login_role>'),
    ('maushuu_conversion_verifier')
),
priv_types(priv_type) AS (
  VALUES
    ('SELECT'),
    ('INSERT'),
    ('UPDATE'),
    ('REFERENCES')
),
expected_col_grants(role_name, table_name, priv_type, expected_cols) AS (
  VALUES
    -- -------------------- 1) "User" (14 columns) --------------------
    ('maushuu_app_runtime',         'User', 'SELECT', ARRAY['id','email','phone','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('maushuu_app_runtime',         'User', 'INSERT', ARRAY['id','email','phone','status','mustChangePassword','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('maushuu_app_runtime',         'User', 'UPDATE', ARRAY['email','phone','status','mustChangePassword','lastLoginAt','emailVerifiedAt','phoneVerifiedAt','updatedAt']),
    ('<app_login_role>',            'User', 'SELECT', ARRAY['id','email','phone','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('<app_login_role>',            'User', 'INSERT', ARRAY['id','email','phone','status','mustChangePassword','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('<app_login_role>',            'User', 'UPDATE', ARRAY['email','phone','status','mustChangePassword','lastLoginAt','emailVerifiedAt','phoneVerifiedAt','updatedAt']),
    ('maushuu_auth_issuer',         'User', 'SELECT', ARRAY['id','email','passwordHash','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil']),
    ('maushuu_auth_issuer',         'User', 'UPDATE', ARRAY['failedLoginAttempts','lockedUntil','lastLoginAt','passwordHash','passwordChangedAt','mustChangePassword','status','updatedAt']),
    ('<auth_login_role>',           'User', 'SELECT', ARRAY['id','email','passwordHash','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil']),
    ('<auth_login_role>',           'User', 'UPDATE', ARRAY['failedLoginAttempts','lockedUntil','lastLoginAt','passwordHash','passwordChangedAt','mustChangePassword','status','updatedAt']),
    ('maushuu_conversion_verifier', 'User', 'SELECT', ARRAY['id','status','lockedUntil','mustChangePassword']),

    -- -------------------- 2) "UserSession" (10 columns) --------------------
    ('maushuu_app_runtime',         'UserSession', 'SELECT', ARRAY['id','userId','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('maushuu_app_runtime',         'UserSession', 'UPDATE', ARRAY['lastUsedAt','revokedAt','expiresAt']),
    ('<app_login_role>',            'UserSession', 'SELECT', ARRAY['id','userId','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('<app_login_role>',            'UserSession', 'UPDATE', ARRAY['lastUsedAt','revokedAt','expiresAt']),
    ('maushuu_auth_issuer',         'UserSession', 'SELECT', ARRAY['id','userId','revokedAt']),
    ('maushuu_auth_issuer',         'UserSession', 'UPDATE', ARRAY['revokedAt']),
    ('<auth_login_role>',           'UserSession', 'SELECT', ARRAY['id','userId','revokedAt']),
    ('<auth_login_role>',           'UserSession', 'UPDATE', ARRAY['revokedAt']),
    ('maushuu_conversion_verifier', 'UserSession', 'SELECT', ARRAY['id','userId','tokenHash','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('maushuu_conversion_verifier', 'UserSession', 'INSERT', ARRAY['id','userId','tokenHash','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),

    -- -------------------- 3) "AccountToken" (8 columns) --------------------
    ('maushuu_app_runtime',         'AccountToken', 'SELECT', ARRAY['id','userId','type','expiresAt','usedAt','createdAt']),
    ('<app_login_role>',            'AccountToken', 'SELECT', ARRAY['id','userId','type','expiresAt','usedAt','createdAt']),
    ('maushuu_auth_issuer',         'AccountToken', 'SELECT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('maushuu_auth_issuer',         'AccountToken', 'INSERT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('maushuu_auth_issuer',         'AccountToken', 'UPDATE', ARRAY['usedAt']),
    ('<auth_login_role>',           'AccountToken', 'SELECT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('<auth_login_role>',           'AccountToken', 'INSERT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('<auth_login_role>',           'AccountToken', 'UPDATE', ARRAY['usedAt']),

    -- -------------------- 4) "Ingredient" (23 columns) --------------------
    ('maushuu_app_runtime',         'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_app_runtime',         'Ingredient', 'INSERT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_app_runtime',         'Ingredient', 'UPDATE', ARRAY['name','isActive','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','gramsPerPiece','gramsPerPieceSource','expectedWastagePct']),
    ('<app_login_role>',            'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('<app_login_role>',            'Ingredient', 'INSERT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('<app_login_role>',            'Ingredient', 'UPDATE', ARRAY['name','isActive','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','gramsPerPiece','gramsPerPieceSource','expectedWastagePct']),
    ('maushuu_conversion_verifier', 'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_conversion_verifier', 'Ingredient', 'UPDATE', ARRAY['densityStatus','gramsPerPieceStatus','updatedAt']),

    -- -------------------- 5..8) RBAC Lookup Tables --------------------
    ('maushuu_app_runtime',         'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_app_runtime',         'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_app_runtime',         'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('maushuu_app_runtime',         'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),
    ('<app_login_role>',            'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('<app_login_role>',            'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('<app_login_role>',            'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('<app_login_role>',            'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),
    ('maushuu_auth_issuer',         'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_auth_issuer',         'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('<auth_login_role>',           'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('<auth_login_role>',           'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_conversion_verifier', 'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_conversion_verifier', 'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_conversion_verifier', 'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('maushuu_conversion_verifier', 'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),

    -- -------------------- 9) "AuditLog" (10 columns) --------------------
    ('maushuu_app_runtime',         'AuditLog', 'SELECT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_app_runtime',         'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<app_login_role>',            'AuditLog', 'SELECT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<app_login_role>',            'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_auth_issuer',         'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<auth_login_role>',           'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_conversion_verifier', 'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt'])
    -- Any (role, table, priv_type) pair omitted above — including ALL 'REFERENCES' rows, ALL "_prisma_migrations"
    -- rows, and ALL 'PUBLIC (grantee=0 ACL)' rows — defaults to expected_cols = ARRAY[]::text[] below.
),
real_role_pairs AS (
  SELECT rr.role_name, t.schema_name, t.table_name, p.priv_type,
         COALESCE(e.expected_cols, ARRAY[]::text[]) AS expected_cols
  FROM real_roles rr
  CROSS JOIN protected_tables t
  CROSS JOIN priv_types p
  LEFT JOIN expected_col_grants e
    ON e.role_name = rr.role_name
   AND e.table_name = t.table_name
   AND e.priv_type = p.priv_type
),
real_role_actual AS (
  SELECT
    rp.role_name,
    rp.table_name,
    rp.priv_type,
    BOOL_OR(c.oid IS NOT NULL) AS table_exists,
    rp.expected_cols,
    COALESCE(
      pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
        FILTER (WHERE c.oid IS NOT NULL AND a.attnum IS NOT NULL
                  AND pg_catalog.has_column_privilege(rp.role_name, c.oid, a.attnum, rp.priv_type)),
      ARRAY[]::text[]
    ) AS actual_cols
  FROM real_role_pairs rp
  LEFT JOIN pg_catalog.pg_namespace n
    ON n.nspname = rp.schema_name
  LEFT JOIN pg_catalog.pg_class c
    ON c.relnamespace = n.oid
   AND c.relname = rp.table_name
   AND c.relkind IN ('r', 'p')
  LEFT JOIN pg_catalog.pg_attribute a
    ON a.attrelid = c.oid
   AND a.attnum > 0
   AND NOT a.attisdropped
  GROUP BY rp.role_name, rp.table_name, rp.priv_type, rp.expected_cols
),
public_actual AS (
  SELECT
    'PUBLIC (grantee=0 ACL)'::text AS role_name,
    t.table_name,
    p.priv_type,
    BOOL_OR(c.oid IS NOT NULL)     AS table_exists,
    ARRAY[]::text[]                AS expected_cols,
    COALESCE(
      pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
        FILTER (
          WHERE c.oid IS NOT NULL AND a.attnum IS NOT NULL AND (
            EXISTS (
              SELECT 1
              FROM pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) AS ta
              WHERE ta.grantee = 0 AND ta.privilege_type = p.priv_type
            )
            OR EXISTS (
              SELECT 1
              FROM pg_catalog.aclexplode(COALESCE(a.attacl, ARRAY[]::aclitem[])) AS ca
              WHERE ca.grantee = 0 AND ca.privilege_type = p.priv_type
            )
          )
        ),
      ARRAY[]::text[]
    ) AS actual_cols
  FROM protected_tables t
  CROSS JOIN priv_types p
  LEFT JOIN pg_catalog.pg_namespace n
    ON n.nspname = t.schema_name
  LEFT JOIN pg_catalog.pg_class c
    ON c.relnamespace = n.oid
   AND c.relname = t.table_name
   AND c.relkind IN ('r', 'p')
  LEFT JOIN pg_catalog.pg_attribute a
    ON a.attrelid = c.oid
   AND a.attnum > 0
   AND NOT a.attisdropped
  GROUP BY t.table_name, p.priv_type
),
combined_col_checks AS (
  SELECT * FROM real_role_actual
  UNION ALL
  SELECT * FROM public_actual
),
mismatches AS (
  SELECT
    role_name,
    table_name,
    priv_type,
    CASE
      WHEN NOT table_exists THEN 'MISSING_PROTECTED_TABLE'
      ELSE 'COLUMN_PRIVILEGE_MISMATCH'
    END AS failure_reason,
    ARRAY(SELECT x FROM pg_catalog.unnest(expected_cols) x EXCEPT SELECT y FROM pg_catalog.unnest(actual_cols) y) AS missing_cols,
    ARRAY(SELECT y FROM pg_catalog.unnest(actual_cols) y EXCEPT SELECT x FROM pg_catalog.unnest(expected_cols) x) AS extra_cols
  FROM combined_col_checks
  WHERE (NOT table_exists)
     OR (ARRAY(SELECT x FROM pg_catalog.unnest(expected_cols) x EXCEPT SELECT y FROM pg_catalog.unnest(actual_cols) y) <> '{}'::text[])
     OR (ARRAY(SELECT y FROM pg_catalog.unnest(actual_cols) y EXCEPT SELECT x FROM pg_catalog.unnest(expected_cols) x) <> '{}'::text[])

  UNION ALL

  -- Catch any pg_default_acl rule granting table/column privileges in public (or globally) to PUBLIC (grantee = 0)
  SELECT
    'PUBLIC (pg_default_acl)'::text AS role_name,
    '<default_table_acl>'::text     AS table_name,
    da.privilege_type               AS priv_type,
    'UNEXPECTED_PUBLIC_DEFAULT_TABLE_ACL'::text AS failure_reason,
    ARRAY[]::text[]                 AS missing_cols,
    ARRAY[COALESCE(n.nspname, '<ALL_SCHEMAS>') || ' (grantor=' || r.rolname || ')'] AS extra_cols
  FROM pg_catalog.pg_default_acl d
  JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS da
  WHERE d.defaclobjtype = 'r'
    AND (d.defaclnamespace = 0 OR n.nspname = 'public')
    AND da.grantee = 0
    AND da.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'REFERENCES')
)
SELECT role_name, table_name, priv_type, failure_reason, missing_cols, extra_cols
FROM mismatches
ORDER BY table_name, role_name, priv_type;
-- MUST RETURN 0 ROWS!
```

#### 2.4 `V5C-Rev17` — Function `EXECUTE` Privilege Reconciliation (`PUBLIC` via `aclexplode()` + `pg_default_acl` + Missing-Function Guard) *(SUPERSEDED BY REVISION 18 — named `pg_get_function_identity_arguments()` matching & schema-only default ACL requirement replaced by type-only `oidvectortypes(proargtypes)`, overload detection, and global-OR-schema `pg_default_acl` verification in `V5C-Rev18`)*

```sql
-- ============================================================================
-- V5C-Rev17: Function EXECUTE Privilege Reconciliation Across All 6 Functions
-- - Real roles checked via pg_catalog.has_function_privilege().
-- - Pseudo-role PUBLIC checked via pg_catalog.aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner)))
--   where grantee = 0 (ZERO has_function_privilege('public', ...) calls).
-- - Also verifies pg_default_acl revokes PUBLIC EXECUTE on functions for maushuu_migration_owner
--   and flags any default ACL granting EXECUTE to PUBLIC.
-- - Expected Result: 0 ROWS. Any returned row represents a failure.
-- ============================================================================
WITH expected_functions(fn_name, expected_identity_args) AS (
  VALUES
    ('authenticate_user_session',            'p_raw_session_token text'),
    ('verify_ingredient_conversion_factor',  'p_ingredient_id text, p_factor_type text, p_expected_value numeric, p_expected_source text, p_raw_session_token text, p_ip_address text'),
    ('issue_user_session',                   'p_user_id text, p_token_hash text, p_ip_address text, p_user_agent text'),
    ('fn_ingredient_conversion_guard',       ''),
    ('fn_ingredient_conversion_invalidate_meals', ''),
    ('fn_menu_cycle_published_defaults',     '')
),
expected_role_exec(fn_name, role_name, expected_can_exec) AS (
  VALUES
    ('authenticate_user_session', 'maushuu_app_runtime',         true),
    ('authenticate_user_session', '<app_login_role>',            true),
    ('authenticate_user_session', 'maushuu_auth_issuer',         false),
    ('authenticate_user_session', '<auth_login_role>',           false),
    ('authenticate_user_session', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('verify_ingredient_conversion_factor', 'maushuu_app_runtime',         true),
    ('verify_ingredient_conversion_factor', '<app_login_role>',            true),
    ('verify_ingredient_conversion_factor', 'maushuu_auth_issuer',         false),
    ('verify_ingredient_conversion_factor', '<auth_login_role>',           false),
    ('verify_ingredient_conversion_factor', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('issue_user_session', 'maushuu_app_runtime',         false),
    ('issue_user_session', '<app_login_role>',            false),
    ('issue_user_session', 'maushuu_auth_issuer',         true),
    ('issue_user_session', '<auth_login_role>',           true),
    ('issue_user_session', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('fn_ingredient_conversion_guard',            'maushuu_app_runtime',         false),
    ('fn_ingredient_conversion_guard',            '<app_login_role>',            false),
    ('fn_ingredient_conversion_guard',            'maushuu_auth_issuer',         false),
    ('fn_ingredient_conversion_guard',            '<auth_login_role>',           false),
    ('fn_ingredient_conversion_guard',            'maushuu_conversion_verifier', false),

    ('fn_ingredient_conversion_invalidate_meals', 'maushuu_app_runtime',         false),
    ('fn_ingredient_conversion_invalidate_meals', '<app_login_role>',            false),
    ('fn_ingredient_conversion_invalidate_meals', 'maushuu_auth_issuer',         false),
    ('fn_ingredient_conversion_invalidate_meals', '<auth_login_role>',           false),
    ('fn_ingredient_conversion_invalidate_meals', 'maushuu_conversion_verifier', false),

    ('fn_menu_cycle_published_defaults',          'maushuu_app_runtime',         false),
    ('fn_menu_cycle_published_defaults',          '<app_login_role>',            false),
    ('fn_menu_cycle_published_defaults',          'maushuu_auth_issuer',         false),
    ('fn_menu_cycle_published_defaults',          '<auth_login_role>',           false),
    ('fn_menu_cycle_published_defaults',          'maushuu_conversion_verifier', false)
),
fn_catalog AS (
  SELECT
    ef.fn_name,
    ef.expected_identity_args,
    p.oid AS fn_oid,
    p.proacl,
    p.proowner
  FROM expected_functions ef
  LEFT JOIN pg_catalog.pg_namespace n
    ON n.nspname = 'public'
  LEFT JOIN pg_catalog.pg_proc p
    ON p.pronamespace = n.oid
   AND p.proname = ef.fn_name
   AND pg_catalog.pg_get_function_identity_arguments(p.oid) = ef.expected_identity_args
),
fn_mismatches AS (
  -- 1) Missing expected function
  SELECT
    fc.fn_name || '(' || fc.expected_identity_args || ')' AS target,
    '<function>'::text                                    AS role_name,
    'MISSING_FUNCTION'::text                              AS failure_reason,
    true                                                  AS expected_can_exec,
    false                                                 AS actual_can_exec
  FROM fn_catalog fc
  WHERE fc.fn_oid IS NULL

  UNION ALL

  -- 2) Real role EXECUTE check
  SELECT
    fc.fn_name || '(' || fc.expected_identity_args || ')' AS target,
    ere.role_name,
    'ROLE_EXECUTE_MISMATCH'::text                         AS failure_reason,
    ere.expected_can_exec,
    pg_catalog.has_function_privilege(ere.role_name, fc.fn_oid, 'EXECUTE') AS actual_can_exec
  FROM fn_catalog fc
  JOIN expected_role_exec ere
    ON ere.fn_name = fc.fn_name
  WHERE fc.fn_oid IS NOT NULL
    AND pg_catalog.has_function_privilege(ere.role_name, fc.fn_oid, 'EXECUTE') IS DISTINCT FROM ere.expected_can_exec

  UNION ALL

  -- 3) PUBLIC (grantee = 0) direct or null/default ACL check on each function
  SELECT
    fc.fn_name || '(' || fc.expected_identity_args || ')' AS target,
    'PUBLIC (grantee=0 ACL)'::text                        AS role_name,
    CASE WHEN fc.proacl IS NULL THEN 'NULL_PROACL_GRANTS_PUBLIC_DEFAULT' ELSE 'UNEXPECTED_PUBLIC_FUNCTION_EXECUTE' END AS failure_reason,
    false                                                 AS expected_can_exec,
    true                                                  AS actual_can_exec
  FROM fn_catalog fc
  WHERE fc.fn_oid IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM pg_catalog.aclexplode(COALESCE(fc.proacl, pg_catalog.acldefault('f', fc.proowner))) AS fa
      WHERE fa.grantee = 0
        AND fa.privilege_type = 'EXECUTE'
    )

  UNION ALL

  -- 4) Require explicit ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC for maushuu_migration_owner
  SELECT
    '<pg_default_acl:public_functions>'::text AS target,
    'maushuu_migration_owner'::text           AS role_name,
    'MISSING_OR_UNSAFE_PUBLIC_DEFAULT_FUNCTION_ACL'::text AS failure_reason,
    false                                     AS expected_can_exec,
    true                                      AS actual_can_exec
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
    JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
    WHERE r.rolname = 'maushuu_migration_owner'
      AND n.nspname = 'public'
      AND d.defaclobjtype = 'f'
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.aclexplode(d.defaclacl) da
        WHERE da.grantee = 0 AND da.privilege_type = 'EXECUTE'
      )
  )

  UNION ALL

  -- 5) Catch any default function ACL granting EXECUTE to PUBLIC (grantee = 0) in public or globally
  SELECT
    '<pg_default_acl:public_or_global_functions>'::text AS target,
    'PUBLIC (pg_default_acl)'::text                     AS role_name,
    'UNEXPECTED_PUBLIC_DEFAULT_FUNCTION_ACL'::text      AS failure_reason,
    false                                               AS expected_can_exec,
    true                                                AS actual_can_exec
  FROM pg_catalog.pg_default_acl d
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS da
  WHERE d.defaclobjtype = 'f'
    AND (d.defaclnamespace = 0 OR n.nspname = 'public')
    AND da.grantee = 0
    AND da.privilege_type = 'EXECUTE'
)
SELECT target, role_name, failure_reason, expected_can_exec, actual_can_exec
FROM fn_mismatches
ORDER BY target, role_name;
-- MUST RETURN 0 ROWS!
```

#### 2.5 `V8A-Rev17` — Exact `pg_proc.proowner`, Signature, `prosecdef`, `proconfig` `search_path` & `PUBLIC` ACL Audit *(SUPERSEDED BY REVISION 18 — see `V8A-Rev18` in Revision 18 Section 2 adding explicit type-only `oidvectortypes(proargtypes)` alongside named + default arguments)*

```sql
-- ============================================================================
-- V8A-Rev17: Exact Catalog Inspection via pg_proc, pg_namespace, pg_roles
-- - Verifies pg_proc.proowner, exact argument signatures, prosecdef, proconfig
--   (SET search_path = pg_catalog, public), overload_count = 1, real-role EXECUTE,
--   and PUBLIC EXECUTE via aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner)))
--   where grantee = 0 (ZERO has_function_privilege('public', ...) calls).
-- ============================================================================
WITH expected_functions(fn_name, expected_args, expected_owner, expected_secdef, expected_public_exec, expected_runtime_exec, expected_auth_exec) AS (
  VALUES
    ('authenticate_user_session',
     'p_raw_session_token text',
     'maushuu_conversion_verifier', true, false, true, false),
    ('verify_ingredient_conversion_factor',
     'p_ingredient_id text, p_factor_type text, p_expected_value numeric, p_expected_source text, p_raw_session_token text, p_ip_address text DEFAULT NULL::text',
     'maushuu_conversion_verifier', true, false, true, false),
    ('issue_user_session',
     'p_user_id text, p_token_hash text, p_ip_address text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text',
     'maushuu_conversion_verifier', true, false, false, true),
    ('fn_ingredient_conversion_guard',
     '',
     'maushuu_migration_owner', false, false, false, false),
    ('fn_ingredient_conversion_invalidate_meals',
     '',
     'maushuu_migration_owner', true, false, false, false),
    ('fn_menu_cycle_published_defaults',
     '',
     'maushuu_migration_owner', false, false, false, false)
)
SELECT
  ef.fn_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_args,
  pg_catalog.pg_get_function_arguments(p.oid)          AS full_args,
  r.rolname                                            AS actual_owner,
  ef.expected_owner,
  p.prosecdef                                          AS actual_secdef,
  p.proconfig                                          AS actual_proconfig,
  (p.proacl IS NULL)                                   AS uses_default_fn_acl,
  CASE WHEN p.oid IS NOT NULL THEN EXISTS (
    SELECT 1
    FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS fa
    WHERE fa.grantee = 0 AND fa.privilege_type = 'EXECUTE'
  ) ELSE NULL END                                      AS public_exec_via_acl,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('maushuu_app_runtime', p.oid, 'EXECUTE') ELSE NULL END AS runtime_exec,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('<app_login_role>',    p.oid, 'EXECUTE') ELSE NULL END AS app_login_exec,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('maushuu_auth_issuer', p.oid, 'EXECUTE') ELSE NULL END AS auth_exec,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('<auth_login_role>',   p.oid, 'EXECUTE') ELSE NULL END AS auth_login_exec,
  (SELECT COUNT(*) FROM pg_catalog.pg_proc p2
   JOIN pg_catalog.pg_namespace n2 ON n2.oid = p2.pronamespace
   WHERE n2.nspname = 'public' AND p2.proname = ef.fn_name) AS overload_count
FROM expected_functions ef
LEFT JOIN pg_catalog.pg_namespace n
  ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_proc p
  ON p.pronamespace = n.oid
 AND p.proname = ef.fn_name
 AND pg_catalog.pg_get_function_arguments(p.oid) = ef.expected_args
LEFT JOIN pg_catalog.pg_roles r
  ON r.oid = p.proowner
ORDER BY ef.fn_name;
-- Required assertions on every one of the 6 rows:
--   1. p.oid IS NOT NULL (verified via non-NULL full_args) and overload_count = 1
--   2. actual_owner = expected_owner
--   3. actual_secdef = ef.expected_secdef
--   4. 'search_path=pg_catalog, public' = ANY(actual_proconfig)
--   5. uses_default_fn_acl = false AND public_exec_via_acl = false
--   6. runtime_exec & app_login_exec = expected_runtime_exec; auth_exec & auth_login_exec = expected_auth_exec
```

#### 2.6 `V8B-Rev17` — Phase 3 Cleanup, Role Membership, `public` Schema `CREATE` Lock & Default ACL Audit *(SUPERSEDED BY REVISION 18 — schema-only `pg_default_acl` check replaced by global-OR-schema `pg_default_acl` verification in `V8B-Rev18`)*

```sql
-- ============================================================================
-- V8B-Rev17: Phase 3 Post-Migration Cleanup, Role Membership & public CREATE Lock
-- - Checks PUBLIC CREATE on schema public strictly via pg_namespace.nspacl +
--   aclexplode(COALESCE(n.nspacl, acldefault('n', n.nspowner))) where grantee = 0
--   (ZERO has_schema_privilege('public', ...) calls).
-- - Checks pg_default_acl for PUBLIC grants on tables & functions.
-- - Uses has_schema_privilege() & pg_has_role() strictly for actual PostgreSQL roles.
-- ============================================================================
SELECT
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_namespace n
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) AS sa
    WHERE n.nspname = 'public'
      AND sa.grantee = 0
      AND sa.privilege_type = 'CREATE'
  ) AS public_has_schema_create_via_acl, -- MUST BE false
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
    JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
    WHERE r.rolname = 'maushuu_migration_owner'
      AND n.nspname = 'public'
      AND d.defaclobjtype = 'f'
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.aclexplode(d.defaclacl) da
        WHERE da.grantee = 0 AND da.privilege_type = 'EXECUTE'
      )
  ) AS mig_default_fn_revokes_public_exec, -- MUST BE true
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
    CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS da
    WHERE d.defaclobjtype IN ('r', 'f')
      AND (d.defaclnamespace = 0 OR n.nspname = 'public')
      AND da.grantee = 0
  ) AS any_public_default_table_or_fn_acl, -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_conversion_verifier', 'public', 'CREATE') AS verifier_has_schema_create, -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_app_runtime',         'public', 'CREATE') AS runtime_has_schema_create,  -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_auth_issuer',         'public', 'CREATE') AS auth_has_schema_create,     -- MUST BE false
  pg_catalog.has_schema_privilege('<app_login_role>',            'public', 'CREATE') AS app_login_schema_create,    -- MUST BE false
  pg_catalog.has_schema_privilege('<auth_login_role>',           'public', 'CREATE') AS auth_login_schema_create,   -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_migration_owner',     'public', 'CREATE') AS mig_has_schema_create,      -- MUST BE true
  (SELECT rolcanlogin FROM pg_catalog.pg_roles WHERE rolname = 'maushuu_conversion_verifier') AS verifier_can_login, -- MUST BE false
  (SELECT rolinherit  FROM pg_catalog.pg_roles WHERE rolname = 'maushuu_conversion_verifier') AS verifier_inherits,  -- MUST BE false
  (SELECT COUNT(*) FROM pg_catalog.pg_auth_members am
   JOIN pg_catalog.pg_roles r ON r.oid = am.roleid
   WHERE r.rolname = 'maushuu_conversion_verifier')                                  AS verifier_member_count,      -- MUST BE 0
  pg_catalog.pg_has_role('maushuu_migration_owner', 'maushuu_conversion_verifier', 'MEMBER') AS mig_in_verifier,    -- MUST BE false
  pg_catalog.pg_has_role('<migration_login_role>',  'maushuu_conversion_verifier', 'MEMBER') AS mig_login_verifier, -- MUST BE false
  pg_catalog.pg_has_role('maushuu_app_runtime',     'maushuu_conversion_verifier', 'MEMBER') AS app_in_verifier,    -- MUST BE false
  pg_catalog.pg_has_role('<app_login_role>',        'maushuu_conversion_verifier', 'MEMBER') AS app_login_verifier, -- MUST BE false
  pg_catalog.pg_has_role('maushuu_auth_issuer',     'maushuu_conversion_verifier', 'MEMBER') AS auth_in_verifier,   -- MUST BE false
  pg_catalog.pg_has_role('<auth_login_role>',       'maushuu_conversion_verifier', 'MEMBER') AS auth_login_verifier;-- MUST BE false
```

---

### 3. Updated Scenarios (`N28`–`N30`) & Requirements `A`–`J` Traceability Matrix *(SUPERSEDED BY REVISION 18 Section 3)*

1. **Scenario N28 *(Updated Revision 17)* — 10-Table Existence, Least-Privilege (`SELECT`/`INSERT`/`UPDATE`/`REFERENCES`) & `SECURITY DEFINER` Execution Audit:**
   - **Setup:** Post-Migration #8 database executing full Phase 1 → Phase 2 → Phase 3 with seeded RBAC (`ADMIN`, `KITCHEN`, `CUSTOMER`) and active `ADMIN` + `CUSTOMER` users.
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`), `<auth_login_role>` (`maushuu_auth_issuer`), and `SECURITY DEFINER` calls owned by `maushuu_conversion_verifier`.
   - **Action & Expected Result:**
     - *(Existence + `REFERENCES`)* `V5-EXIST-Rev17` confirms all 10 protected tables exist and are owned by `maushuu_migration_owner`; dropping any test copy in a disposable rehearsal causes `V5-EXIST-Rev17` and `V5B-Rev17` (`MISSING_PROTECTED_TABLE`) to fail visibly. `V5B-Rev17` confirms expected column-level `REFERENCES = '{}'` across all 10 tables and all 6 principals (`0` mismatch rows).
     - *(Requirement A)* `V5B-Rev17` proves `maushuu_conversion_verifier` reads ONLY `"id"`, `"status"`, `"lockedUntil"`, `"mustChangePassword"` on `"User"` (`missing_cols = '{}'`, `extra_cols = '{}'`), has `INSERT = '{}'`, `UPDATE = '{}'`, `REFERENCES = '{}'`, and cannot read `"passwordHash"`.
     - *(Requirement B)* `SELECT "passwordHash" FROM "User"`, `SELECT "tokenHash" FROM "UserSession"`, `INSERT INTO "UserSession" (...)`, `UPDATE "Ingredient" SET "densityStatus" = 'VERIFIED'`, and `CREATE TEMP TABLE ... (x TEXT REFERENCES public."User"("id"))` as `<app_login_role>` ALL fail **`SQLSTATE 42501`**, matching `V5B-Rev17`.
     - *(Requirement C)* `<auth_login_role>` reads `"User"` auth columns for Argon2id verification, updates lockout/password fields, revokes `"UserSession"."revokedAt"`, manages `"AccountToken"`, and fails **`42501`** on `"User"` `DELETE`, direct `"UserSession"` `INSERT`, `"Permission"`/`"RolePermission"`/`"Ingredient"` access, `"AuditLog"` `SELECT`, or `REFERENCES` foreign-key creation.
     - *(Requirements D, E, F)* Under actual `pg_proc.proowner = maushuu_conversion_verifier` and `SET search_path = pg_catalog, public`: `issue_user_session(...)` issues sessions for authenticated `ADMIN`/`CUSTOMER` (via `pg_catalog.pg_advisory_xact_lock`, zero `FOR UPDATE` failure), `authenticate_user_session(rawToken)` returns safe session metadata, and `verify_ingredient_conversion_factor(...)` promotes `"Ingredient"` when supplied a live `ADMIN` (`MANAGE:kitchen.bom_ingredients`) raw token and invalidates linked `"Meal"` rows via `fn_ingredient_conversion_invalidate_meals()`.
   - **Cleanup:** `ROLLBACK;`.

2. **Scenario N29 *(Updated Revision 17)* — 3-Phase Function Ownership Transfer, `pg_proc` / `PUBLIC` ACL Audit & Post-Migration Cleanup:**
   - **Setup:** Disposable staging PostgreSQL 18 DB executing Phase 1 → Phase 2 (complete placeholder-free Migration #8 inside `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`) → Phase 3 (`REVOKE CREATE` + `REVOKE maushuu_conversion_verifier FROM maushuu_migration_owner`).
   - **Execution Identity:** `<migration_login_role>` (post-Phase 3), `<app_login_role>`, and `<auth_login_role>`.
   - **Action & Expected Result:**
     - *(Requirement G)* Phase 2 completes with zero errors; `V8A-Rev17` verifies `pg_proc.proowner = maushuu_conversion_verifier` for the 3 `SECURITY DEFINER` functions, `pg_proc.proowner = maushuu_migration_owner` for `fn_ingredient_conversion_guard()`, `fn_ingredient_conversion_invalidate_meals()`, and `fn_menu_cycle_published_defaults()`, `overload_count = 1` for each, `'search_path=pg_catalog, public' = ANY(proconfig)`, `uses_default_fn_acl = false`, and `public_exec_via_acl = false` (via `aclexplode()`, zero invalid `has_function_privilege('public', ...)` calls).
     - *(Requirements H & I)* Post-Phase 3, `SET ROLE maushuu_conversion_verifier;` AND `CREATE TABLE public.shadow_test (...);` executed by `<app_login_role>` and `<auth_login_role>` fail **`SQLSTATE 42501`** (`SET ROLE maushuu_conversion_verifier;` also fails **`42501`** for `maushuu_migration_owner`); `V8B-Rev17` confirms `public_has_schema_create_via_acl = false` (via `pg_namespace.nspacl` `aclexplode()`), `mig_default_fn_revokes_public_exec = true`, `any_public_default_table_or_fn_acl = false`, `verifier_member_count = 0`, and `CREATE = false` on `public` for all non-owner roles; dry-run Migrations `#9`–`#14` still succeed as `<migration_login_role>`.
   - **Cleanup:** Drop/reset disposable staging DB.

3. **Scenario N30 *(Updated Revision 17)* — End-to-End 10-Table Existence, Column (`SELECT`/`INSERT`/`UPDATE`/`REFERENCES`), `PUBLIC` ACL & Role-Inheritance Privilege Reconciliation:**
   - **Setup & Execution Identity:** Execute `V1`, `V2`, `V3`, `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev17`, `V5C-Rev17`, `V6`, `V7`, `V8A-Rev17`, and `V8B-Rev17` on a post-Migration #8 DB (with all `PUBLIC` checks running strictly via `aclexplode()` + `grantee = 0` + `pg_default_acl`).
   - **Expected Result:** *(Requirement J)* All 10 protected tables exist with owner `maushuu_migration_owner` (`V5-EXIST-Rev17`), `V5A-Rev17` reports `table_exists = true` and expected table-level `SELECT`/`INSERT`/`UPDATE`/`DELETE`/`REFERENCES` flags across all 6 principals (`0` `PUBLIC` grants), `V5B-Rev17` returns `0` rows across `SELECT`, `INSERT`, `UPDATE`, `REFERENCES`, missing-table checks, and `pg_default_acl` table checks (including inherited `<app_login_role>` / `<auth_login_role>` privileges), `V5C-Rev17` returns `0` rows across all 6 functions and `pg_default_acl` function checks, `V8A-Rev17` matches all 6 function owner/`proconfig`/`PUBLIC` ACL assertions, and `V8B-Rev17` confirms all Phase 3 cleanup & `pg_default_acl` booleans.
   - **Cleanup:** Read-only catalog queries only.

#### Requirements `A`–`J` Coverage Matrix *(Authoritative Revision 17 Traceability)*

| Req ID | Verification Requirement | Exact Verification Query | Relevant Scenario(s) | Exact Expected Result |
|---|---|---|---|---|
| **A** | All 10 protected tables exist and `maushuu_conversion_verifier` reads ONLY the 4 required `"User"` columns (`id, status, lockedUntil, mustChangePassword`), NOT `"passwordHash"`, and holds zero `"User"` `REFERENCES` | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev17` (`role_name = 'maushuu_conversion_verifier'`, `table_name = 'User'`) | `Scenario N28`, `Scenario N30` | `V5-EXIST-Rev17` returns 10 `'OK'` rows; `V5B-Rev17` returns `0` mismatch rows (`missing_cols = '{}'`, `extra_cols = '{}'`), proving exact 4-col `SELECT` and empty `INSERT`/`UPDATE`/`REFERENCES` |
| **B** | `maushuu_app_runtime` & `<app_login_role>` cannot read `"User"."passwordHash"` or `"UserSession"."tokenHash"`, cannot directly `INSERT` `"UserSession"`, and hold zero unexpected `REFERENCES` grants | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev17` (`maushuu_app_runtime` & `<app_login_role>` across all 10 tables) | `Scenario N10`–`N12`, `Scenario N18`, `Scenario N19`, `Scenario N25`, `Scenario N28`, `Scenario N30` | `V5B-Rev17` returns `0` rows (`UserSession` `INSERT = '{}'`, `User.passwordHash`/`UserSession.tokenHash`/`AccountToken.tokenHash` excluded, `REFERENCES = '{}'`); direct SQL attempts fail `SQLSTATE 42501` |
| **C** | `maushuu_auth_issuer` & `<auth_login_role>` retain ONLY approved auth, `AccountToken`, `AuditLog`, and session-revocation privileges (and zero `REFERENCES`) | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev17` + `V5C-Rev17` | `Scenario N26`, `Scenario N27`, `Scenario N28`, `Scenario N30` | `V5B-Rev17` & `V5C-Rev17` return `0` rows (`UserSession` `SELECT("id","userId","revokedAt")`, `UPDATE("revokedAt")`, `INSERT = '{}'`, `REFERENCES = '{}'`; `EXECUTE` ONLY on `issue_user_session`); unauthorized SQL fails `42501` |
| **D** | `public.authenticate_user_session(TEXT)` is owned by `maushuu_conversion_verifier`, uses `SET search_path = pg_catalog, public`, and grants `EXECUTE` ONLY to runtime/verifier (`PUBLIC` `EXECUTE = false` via `aclexplode()`) | `V5C-Rev17` + `V8A-Rev17` (`fn_name = 'authenticate_user_session'`) | `Scenario N20`, `Scenario N28`, `Scenario N29`, `Scenario N30` | `V5C-Rev17` returns `0` rows; `V8A-Rev17` shows `actual_owner = 'maushuu_conversion_verifier'`, `prosecdef = true`, `'search_path=pg_catalog, public'`, `uses_default_fn_acl = false`, `public_exec_via_acl = false`, `runtime_exec = true`, `auth_exec = false` |
| **E** | `public.verify_ingredient_conversion_factor(...)` is owned by `maushuu_conversion_verifier` (`SET search_path = pg_catalog, public`), trigger functions remain owned by `maushuu_migration_owner`, and `PUBLIC` `EXECUTE = false` via `aclexplode()` | `V5B-Rev17` + `V5C-Rev17` + `V8A-Rev17` (`verify_ingredient_conversion_factor`, `fn_ingredient_conversion_guard`, `fn_ingredient_conversion_invalidate_meals`) | `Scenario N6`–`N9`, `Scenario N13`–`N15`, `Scenario N17`, `Scenario N21`, `Scenario N28`–`N30` | `V5C-Rev17` returns `0` rows; `V8A-Rev17` confirms exact `proowner`, `proconfig`, `public_exec_via_acl = false`; `ADMIN` (`MANAGE:kitchen.bom_ingredients`) promotes + writes `AuditLog` + invalidates meals; non-`ADMIN` fails `42501` |
| **F** | `public.issue_user_session(...)` is owned by `maushuu_conversion_verifier` (`SET search_path = pg_catalog, public`), uses `pg_catalog.pg_advisory_xact_lock`, enforces `mustChangePassword = false`, and grants `EXECUTE` ONLY to `maushuu_auth_issuer`/verifier (`PUBLIC` `EXECUTE = false` via `aclexplode()`) | `V5C-Rev17` + `V8A-Rev17` (`fn_name = 'issue_user_session'`) | `Scenario N20`–`N23`, `Scenario N27`, `Scenario N28`–`N30` | `V5C-Rev17` returns `0` rows; `V8A-Rev17` shows `actual_owner = 'maushuu_conversion_verifier'`, `prosecdef = true`, `search_path=pg_catalog, public`, `public_exec_via_acl = false`, `auth_exec = true`, `runtime_exec = false`; `mustChangePassword = true` fails `42501` |
| **G** | Complete 3-phase function ownership transfer executes cleanly under `maushuu_migration_owner` with zero stray overloads | `V8A-Rev17` + `V8B-Rev17` + `V9` | `Scenario N24`, `Scenario N29` | Phase 1–3 complete cleanly under `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`; `V8A-Rev17` shows all 6 functions (`overload_count = 1`) with exact owners and `proconfig` |
| **H** | `maushuu_migration_owner` & `<migration_login_role>` retain zero verifier membership after Phase 3 cleanup, while Migrations `#9`–`#14` still run | `V8B-Rev17` + `V9` | `Scenario N24`, `Scenario N29` | `V8B-Rev17` confirms `verifier_member_count = 0`, `mig_in_verifier = false`, `mig_login_verifier = false`, `verifier_has_schema_create = false`; `SET ROLE maushuu_conversion_verifier` fails `42501`; Migrations `#9`–`#14` proceed |
| **I** | Neither `maushuu_app_runtime`, `maushuu_auth_issuer`, nor `PUBLIC` can `SET ROLE maushuu_conversion_verifier`, create objects in `public`, or inherit unintended `PUBLIC` `EXECUTE`/table defaults | `V5C-Rev17` + `V8A-Rev17` + `V8B-Rev17` | `Scenario N16`, `Scenario N25`, `Scenario N26`, `Scenario N29`, `Scenario N30` | `V5C-Rev17` returns `0` rows; `V8B-Rev17` confirms `public_has_schema_create_via_acl = false`, `mig_default_fn_revokes_public_exec = true`, `any_public_default_table_or_fn_acl = false`, schema `CREATE = false`, `MEMBER = false` |
| **J** | All 10 protected tables exist and final effective PostgreSQL privileges across tables, columns (`SELECT`/`INSERT`/`UPDATE`/`REFERENCES`), inherited login roles, `PUBLIC` ACLs/defaults, function owners/signatures/`search_path`, and schema `CREATE` match documented matrices 100% | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev17` + `V5C-Rev17` + `V8A-Rev17` + `V8B-Rev17` | `Scenario N28`, `Scenario N29`, `Scenario N30` | `V5-EXIST-Rev17` = 10 `'OK'` rows; `V5A-Rev17` = 60 valid rows (`table_exists = true`, `REFERENCES = false`); `V5B-Rev17` = `0` rows; `V5C-Rev17` = `0` rows; `V8A-Rev17` = 6 exact rows; `V8B-Rev17` passes all assertions |

---

### 4. Documentation-Only Consistency Review & Staging Validation Notes

1. **Valid PostgreSQL Role & ACL Inspection Methods (`V5A-Rev17`, `V5B-Rev17`, `V5C-Rev17`, `V8A-Rev17`, `V8B-Rev17`):**
   - Verified zero authoritative queries call `has_table_privilege('public', ...)`, `has_column_privilege('public', ...)`, `has_function_privilege('public', ...)`, or `has_schema_privilege('public', ...)` (historical `V4` and Revision 16 Section 3 are explicitly marked superseded).
   - Verified every `PUBLIC` check inspects `pg_catalog.aclexplode(COALESCE(..., pg_catalog.acldefault(...)))` with `grantee = 0` AND inspects `pg_catalog.pg_default_acl` for both `defaclobjtype = 'r'` (tables) and `defaclobjtype = 'f'` (functions), using object types `'r'`, `'f'`, and `'n'` cleanly per PostgreSQL ACL semantics.
   - Verified real roles (`maushuu_app_runtime`, `<app_login_role>`, `maushuu_auth_issuer`, `<auth_login_role>`, `maushuu_conversion_verifier`, `maushuu_migration_owner`, `<migration_login_role>`) continue using `pg_catalog.has_*_privilege()` and `pg_catalog.pg_has_role()`.
2. **Explicit 10-Table Existence Check:** Verified both `V5-EXIST-Rev17` and `LEFT JOIN` missing-table guards inside `V5A-Rev17` and `V5B-Rev17` explicitly test all 10 protected tables (`User`, `UserSession`, `AccountToken`, `Ingredient`, `UserRole`, `Role`, `RolePermission`, `Permission`, `AuditLog`, `_prisma_migrations`) and emit explicit failure rows when any table is missing.
3. **Column-Level `REFERENCES` Reconciliation:** Verified `V5B-Rev17` tests `('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')` with `ARRAY[]::text[]` expected for `REFERENCES` across all 10 tables and all 6 principals (and `V5A-Rev17` tests table-level `REFERENCES`), detecting both missing and unexpected `REFERENCES` grants while leaving all role permissions completely unchanged.
4. **Expected Results & Obsolete Query Hygiene:** Verified `V5-EXIST-Rev17` (10 `'OK'` rows), `V5A-Rev17` (60 rows with `table_exists = true`), `V5B-Rev17` (`0` failure rows), `V5C-Rev17` (`0` failure rows), `V8A-Rev17` (6 rows matching exact specs), and `V8B-Rev17` match `Scenario N28`–`N30` and the `Requirements A–J Coverage Matrix` without referencing superseded queries or placeholders.
5. **Staging Validation Reminder *(Cannot Be Proven Statically Without PostgreSQL 18)*:** Execution of `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev17`, `V5C-Rev17`, `V8A-Rev17`, and `V8B-Rev17` against a live staging PostgreSQL 18 instance (substituting `<app_login_role>`, `<auth_login_role>`, `<migration_login_role>`) remains required before production cutover to confirm runtime syntax, `pg_default_acl` state, `proconfig` array text (`'search_path=pg_catalog, public'`), and `N1`–`N30` enforcement.

---

### 5. Document Revision History Summary (Revisions 1–17)

| Revision | Summary of Additions & Corrections | Status |
|---|---|---|
| **Revisions 1–13** | Core schema design, webhook idempotency/claim-lease, Menu Option B + publication guard, FEFO shortage block, `Tax` XOR, INR-only payments, provenance + `DEC-TO-TASTE-01`, bidirectional invalidation, `trg_ingredient_conversion_guard`, raw-token SHA-256 verification, `prisma/seed.ts` audit, isolated `maushuu_auth_issuer`, `N1`–`N26` | Valid core baseline preserved; superseded details clearly marked |
| **Revision 14** | Grant-ordered `"UserSession"`, explicit `BEGIN; SET LOCAL ROLE ...; COMMIT;` Prisma 7 migration transactions, 4-tier threat model (`A, B, C1–C3, D`), `mustChangePassword = false` gate + `N27` | Valid core preserved; superseded details marked |
| **Revision 15** | Single Authoritative Final Permission Block restoring `maushuu_conversion_verifier` read-only `SELECT` on `"User"`, replacing `"User" FOR UPDATE` with `pg_advisory_xact_lock`, executable 3-phase `ALTER FUNCTION ... OWNER TO maushuu_conversion_verifier` + Phase 3 cleanup, `V5-Rev15` / `V8-Rev15`, Scenarios `N28`–`N30` + Matrix `A`–`J` | Valid 3-phase ownership-transfer baseline preserved; superseded queries/placeholders/grant typo marked |
| **Revision 16** | `SET search_path = pg_catalog, public` + explicit `public.*`/`pg_catalog.*` qualification on all `SECURITY DEFINER` & trigger functions, complete placeholder-free executable Migration #8 SQL, removal of non-existent `"Ingredient"."description"` grant, `V5-Rev16` / `V8-Rev16`, updated `N28`–`N30` + `A`–`J` | Valid Migration #8 DDL & `search_path` baseline preserved; `has_*_privilege('public', ...)` pseudo-role calls, inner-join missing-table risk in `V5B`, and missing column-level `REFERENCES` checks **superseded by Revision 17** |
| **Revision 17** | `PUBLIC` pseudo-role ACL inspection via `pg_catalog.aclexplode()` (`grantee = 0`) + `acldefault()` + `pg_catalog.pg_default_acl`, explicit 10-table existence validation (`V5-EXIST-Rev17` + `LEFT JOIN` guards), column-level `REFERENCES` exact-set reconciliation in `V5B-Rev17`, updated `N28`–`N30` & `A`–`J` | Valid `PUBLIC` ACL, 10-table existence, and `REFERENCES` baseline preserved; named `pg_get_function_identity_arguments()` matching in `V5C`, schema-only `pg_default_acl` requirement, and reopened Migration #8 items (`pg_catalog.nullif`, Phase 2 `_prisma_migrations OWNER TO`, account-registration `passwordHash` flow) **superseded by Revision 18** |
| **Revision 18** | **Type-only `V5C-Rev18` function signatures via `pg_catalog.oidvectortypes(p.proargtypes)` + `UNEXPECTED_FUNCTION_OVERLOAD` detection**, **global (`defaclnamespace = 0`) + schema-`public` effective `pg_default_acl` checks in `V5B`/`V5C`/`V8B-Rev18`**, **clear `"User"` 14-column breakdown**, **Migration #8 SQL fixes (valid SQL `NULLIF(...)` replacing invalid `pg_catalog.nullif(...)`; Phase 1 pre-transfer + Phase 2 precondition assertion for `public."_prisma_migrations"`)**, **trusted account-registration boundary & `DEC-AUTH-REG-01`**, **updated `N28`–`N30` + `A`–`J` Matrix**, and **read-only review** | **Current Final Pre-Implementation Specification** |

---

## Final Technical Review – Revision 18 – Migration #8 SQL Fixes, Type-Only Function Identity & Global/Schema Default-ACL Corrections

Revision 18 resolves every finding from the Revision 17 technical review as a **strictly documentation-only update**, without modifying Prisma schema, migrations, application code, backups, database state, or Git state, and **without granting any extra permissions** to `maushuu_app_runtime`, `<app_login_role>`, `maushuu_auth_issuer`, `<auth_login_role>`, `maushuu_conversion_verifier`, or `maushuu_migration_owner`.

---

### 1. Root-Cause Analysis & Resolution of All Four Revision 18 Corrections

#### 1.1 Correction 1 — `V5C` Type-Only Function Identity Signatures & Overload Detection
- **Why Revision 17 Needed Correction:** In PostgreSQL, `pg_catalog.pg_get_function_identity_arguments(p.oid)` includes **parameter names** whenever the function is created with named parameters (e.g., `'p_raw_session_token text'`), whereas PostgreSQL stores argument types in `p.proargtypes` (`oidvector`) and formats the **type-only** parameter list via **`pg_catalog.oidvectortypes(p.proargtypes)`**.
- **Clean Separation Between `V5C-Rev18` and `V8A-Rev18`:**
  - **`V5C-Rev18`** matches functions by **type-only identity signatures** (`pg_catalog.oidvectortypes(p.proargtypes)`), verifies **missing functions** (`MISSING_FUNCTION`), detects **unexpected overloads** (`UNEXPECTED_FUNCTION_OVERLOAD` whenever any function with one of the 6 names exists in `public` with an unexpected `oidvectortypes(p.proargtypes)`), checks real-role `EXECUTE` privileges, checks `PUBLIC` (`grantee = 0`) `EXECUTE`, and validates effective global/schema `pg_default_acl`:
    - `public.authenticate_user_session`: `'text'`
    - `public.verify_ingredient_conversion_factor`: `'text, text, numeric, text, text, text'`
    - `public.issue_user_session`: `'text, text, text, text'`
    - `public.fn_ingredient_conversion_guard`: `''`
    - `public.fn_ingredient_conversion_invalidate_meals`: `''`
    - `public.fn_menu_cycle_published_defaults`: `''`
  - **`V8A-Rev18`** separately inspects **both** type-only signatures (`pg_catalog.oidvectortypes(p.proargtypes)`) and **full named-argument + `DEFAULT` value signatures** (`pg_catalog.pg_get_function_identity_arguments(p.oid)` and `pg_catalog.pg_get_function_arguments(p.oid)`), `pg_proc.proowner`, `prosecdef`, `proconfig`, `p.proacl IS NULL`, and `PUBLIC` ACL `EXECUTE`.

#### 1.2 Correction 2 — Global (`defaclnamespace = 0`) & Schema-Specific (`public`) Default Privileges
- **PostgreSQL `pg_default_acl` Semantics:** PostgreSQL merges global default privileges (`defaclnamespace = 0`) and schema-specific default privileges (`n.nspname = 'public'`).
  - **Functions (`defaclobjtype = 'f'`):** Because PostgreSQL's built-in `acldefault('f', owner)` grants `EXECUTE` to `PUBLIC` (`grantee = 0`), a `maushuu_migration_owner` function receives `PUBLIC EXECUTE` by default **unless** `PUBLIC` is revoked via either:
    1. Global `ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;` (`defaclnamespace = 0`), **OR**
    2. Schema-specific `ALTER DEFAULT PRIVILEGES FOR ROLE maushuu_migration_owner IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;` (`n.nspname = 'public'`).
  - Therefore, **`V5C-Rev18` and `V8B-Rev18` must NOT require a schema-specific row when the revocation is already configured globally.** Instead, they prove two exact conditions simultaneously:
    1. At least one `defaclobjtype = 'f'` row exists for `maushuu_migration_owner` covering either global scope (`d.defaclnamespace = 0`) or schema `'public'` (`n.nspname = 'public'`); **AND**
    2. **Zero** `defaclobjtype = 'f'` rows in **either** global (`d.defaclnamespace = 0`) **or** schema `'public'` grant `EXECUTE` to `grantee = 0` (`PUBLIC`) — guaranteeing a global `PUBLIC EXECUTE` grant can never be overlooked.
  - **Tables (`defaclobjtype = 'r'`):** Built-in `acldefault('r', owner)` grants zero table privileges to `PUBLIC`. `V5B-Rev18` and `V8B-Rev18` check **both** global (`d.defaclnamespace = 0`) and schema `'public'` `defaclobjtype = 'r'` entries and fail visibly with explicit scope labeling (`GLOBAL (defaclnamespace=0)` vs `SCHEMA public`) if **any** entry grants `SELECT`, `INSERT`, `UPDATE`, `DELETE`, or `REFERENCES` to `grantee = 0` (`PUBLIC`).

#### 1.3 Correction 3 — `V5B` Effective Column Logic & Complete 14-Column `"User"` Breakdown
- **Table-Level + Column-Level + `PUBLIC` + `REFERENCES` + Missing Tables:**
  - For real PostgreSQL roles (`maushuu_app_runtime`, `<app_login_role>`, `maushuu_auth_issuer`, `<auth_login_role>`, `maushuu_conversion_verifier`), `pg_catalog.has_column_privilege(role, table_oid, attnum, priv_type)` returns PostgreSQL's authoritative effective column result, **automatically expanding any table-level grant (`GRANT SELECT ON TABLE ...`) across every non-dropped column** (as well as explicit column grants and inherited role memberships).
  - For `PUBLIC` (`grantee = 0`), `V5B-Rev18` checks `(table-level ACL OR column-level ACL)` per non-dropped column, so a table-level `GRANT ... TO PUBLIC` (or default `relacl`) flags all columns of that table while a column-level `GRANT col ... TO PUBLIC` flags that specific column.
  - Missing protected tables are emitted once per missing table via `missing_tables` (`MISSING_PROTECTED_TABLE`), cleanly decoupled from column diffs (`existing_col_checks`) across `('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')`.
- **Clarification of `public."User"` 14 Columns vs Runtime 13-Column `SELECT`:**
  In [`prisma/schema.prisma`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/prisma/schema.prisma) (lines 10–24), `model User` defines **exactly 14 database columns**; `"passwordHash"` is column #4 and is the **only** column withheld from runtime `SELECT`:

  | # | Column Name | `maushuu_app_runtime` & `<app_login_role>` | `maushuu_auth_issuer` & `<auth_login_role>` | `maushuu_conversion_verifier` | `PUBLIC` |
  |---:|---|---|---|---|---|
  | 1 | `id` | `SELECT`, `INSERT` | `SELECT` | **`SELECT`** | None |
  | 2 | `email` | `SELECT`, `INSERT`, `UPDATE` | `SELECT` | None | None |
  | 3 | `phone` | `SELECT`, `INSERT`, `UPDATE` | None | None | None |
  | 4 | **`passwordHash`** | **DENIED (`42501`)** *(excluded 14th `SELECT` col)* | `SELECT`, `UPDATE` | **DENIED** | None |
  | 5 | `status` | `SELECT`, `INSERT`, `UPDATE` | `SELECT`, `UPDATE` | **`SELECT`** | None |
  | 6 | `mustChangePassword` | `SELECT`, `INSERT`, `UPDATE` | `SELECT`, `UPDATE` | **`SELECT`** | None |
  | 7 | `passwordChangedAt` | `SELECT` | `SELECT`, `UPDATE` | None | None |
  | 8 | `lastLoginAt` | `SELECT`, `UPDATE` | `SELECT`, `UPDATE` | None | None |
  | 9 | `failedLoginAttempts` | `SELECT` | `SELECT`, `UPDATE` | None | None |
  | 10 | `lockedUntil` | `SELECT` | `SELECT`, `UPDATE` | **`SELECT`** | None |
  | 11 | `emailVerifiedAt` | `SELECT`, `INSERT`, `UPDATE` | None | None | None |
  | 12 | `phoneVerifiedAt` | `SELECT`, `INSERT`, `UPDATE` | None | None | None |
  | 13 | `createdAt` | `SELECT`, `INSERT` | None | None | None |
  | 14 | `updatedAt` | `SELECT`, `UPDATE` | `UPDATE` | None | None |
  | **Total** | **14 columns** | **`SELECT`: 13 / `INSERT`: 9 / `UPDATE`: 8 / `REFERENCES`: 0** | **`SELECT`: 9 / `INSERT`: 0 / `UPDATE`: 8 / `REFERENCES`: 0** | **`SELECT`: 4 / `INSERT`: 0 / `UPDATE`: 0 / `REFERENCES`: 0** | **0** |

  *No permissions are expanded.*

#### 1.4 Correction 4 — Reopened Migration #8 Blockers (4A, 4B, 4C)
- **4A — Valid `NULLIF(...)` Syntax (Replacing Invalid `pg_catalog.nullif(...)`):**
  - PostgreSQL parses `NULLIF(a, b)` as a **SQL grammar keyword / `NullIfExpr`**, NOT an ordinary `pg_catalog` function call — writing `pg_catalog.nullif(...)` fails with a syntax/function error (`ERROR: schema qualification of NULLIF is invalid` / `function pg_catalog.nullif(...) does not exist`).
  - All occurrences in Revision 16 Section 1 (`L3837`, `L3847`) and Migration #8 SQL ([`L4125`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#L4125), [`L4139`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#L4139), [`L4532`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#L4532)) are corrected to valid SQL-standard `NULLIF(pg_catalog.btrim(...), '')` (which is immune to `search_path` lookup because PostgreSQL evaluates `NULLIF` directly in the parser/planner).
- **4B — Executable Ownership Precondition & Pre-Transfer for `public."_prisma_migrations"`:**
  - `SET LOCAL ROLE maushuu_migration_owner;` inside Migration #8 (`Phase 2`) **cannot** run `ALTER TABLE public."_prisma_migrations" OWNER TO maushuu_migration_owner;` if another role (e.g., bootstrap DBA/superuser) currently owns `"_prisma_migrations"`, because `maushuu_migration_owner` is non-superuser and non-owner (`SQLSTATE 42501: must be owner of table _prisma_migrations`).
  - **Corrected Executable Ordering:**
    1. **Clean Bootstrap:** Connection-Start Layer 1 (`ALTER ROLE <migration_login_role> IN DATABASE "meal_service" SET role = 'maushuu_migration_owner';`) ensures Prisma creates `"_prisma_migrations"` already owned by `maushuu_migration_owner`.
    2. **Existing DB (`Migrations #1–#7` already applied):** **Phase 1 (DBA / current owner, BEFORE Migration #8)** runs the pre-flight ownership check (`pg_tables WHERE schemaname = 'public' AND tableowner <> 'maushuu_migration_owner'`) and executes `ALTER TABLE IF EXISTS public."_prisma_migrations" OWNER TO maushuu_migration_owner;` (and transfers any pre-Wave-B tables/sequences/types).
    3. **Phase 2 Migration #8 (`Step 2E`, [`L4744-L4766`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#L4744-L4766)):** No longer executes `ALTER TABLE ... OWNER TO`; instead runs an explicit `DO $$ ... $$` precondition block asserting `c.relowner` of `public."_prisma_migrations"` is already `maushuu_migration_owner` (raising `SQLSTATE 42501` if Phase 1 was skipped) before running `REVOKE ALL ON TABLE public."_prisma_migrations"`.
- **4C — Trusted Account Registration & `"User"."passwordHash"` Creation (`DEC-AUTH-REG-01`):**
  - **Problem Identified:** In Revision 14–17, `maushuu_app_runtime` holds `INSERT` on 9 non-secret `"User"` columns (excluding `passwordHash`), while `maushuu_auth_issuer` holds `UPDATE ("passwordHash", ...)` and `SELECT ("passwordHash", ...)` **without `"User"` `INSERT`**. That works for **Admin-Provisioned / Invite-Only Staff & Customer Onboarding** (runtime inserts `"User"` with `status = 'PENDING_ACTIVATION'`, `passwordHash = NULL` + `"AccountToken"`, and the user activates via `/auth/force-password-change` or token setup where `<auth_login_role>` / `maushuu_auth_issuer` writes the Argon2id `passwordHash` using its existing `UPDATE` privilege), **but cannot natively perform a single-step `INSERT INTO "User" (..., "passwordHash")` for self-service `POST /auth/register`**.
  - **Invariant Preserved:** `maushuu_app_runtime` must **never** receive `INSERT` or `UPDATE` on `"User"."passwordHash"` (doing so would allow runtime SQL/compromised routes to overwrite an `ADMIN` password hash or forge pre-hashed privileged accounts).
  - **Requires Explicit Architectural Decision (`DEC-AUTH-REG-01`) Before Phase 1.2B Auth Implementation:**
    - **Option A1 *(Zero Privilege Changes — Works Within Existing Matrix)*:** Two-step registration/onboarding. Runtime (`<app_login_role>`) inserts `"User"` (`status = 'PENDING_ACTIVATION'`, `passwordHash = NULL`); an activation/verification flow triggers `<auth_login_role>` (`maushuu_auth_issuer`, isolated Authentication Service) to verify the `AccountToken`, hash the password via Argon2id in Auth Service memory, and set `"passwordHash"`, `"passwordChangedAt"`, and `"status" = 'ACTIVE'` via existing `"User"` `UPDATE` grants.
    - **Option A2 *(Recommended if Single-Step Self-Service `POST /auth/register` Is Required — Deferred to Phase 1.2B Approval)*:** Add a controlled `SECURITY DEFINER` function `public.register_customer_user(p_email TEXT, p_phone TEXT, p_password_hash TEXT, p_ip_address TEXT DEFAULT NULL)` inside the **Phase 1.2B** migration (not unapproved inside Migration #8) with the following strict security boundary:
      - **Owner:** Dedicated `NOLOGIN NOINHERIT` registrar role (`maushuu_account_registrar`, holding ONLY `INSERT` on `public."User"`, `SELECT` on `public."Role"`, `INSERT` on `public."UserRole"`, `INSERT` on `public."AuditLog"`, `USAGE` on `public`, and `pg_catalog.pg_advisory_xact_lock`).
      - **`EXECUTE` ACL:** Granted **solely** to `maushuu_auth_issuer` (isolated `<auth_login_role>` Authentication Service container — NEVER to `PUBLIC` or `maushuu_app_runtime`).
      - **Hardening & Guards:** `SECURITY DEFINER`, `SET search_path = pg_catalog, public`, explicit `public.*`/`pg_catalog.*` qualification, verifies `p_password_hash ~ '^\$argon2id\$'` (Argon2id PHC format computed inside the Auth Service), hardcodes `status = 'ACTIVE'` (or `'PENDING_ACTIVATION'` per policy) + `mustChangePassword = false` + assigns **strictly** `Role.name = 'CUSTOMER'` in `public."UserRole"` (physically blocking `ADMIN`/`STAFF` role escalation), logs `'AUTH_CUSTOMER_REGISTERED'` in `public."AuditLog"` (never logging hashes/passwords), and transfers ownership via the same 3-phase `OWNER TO` pattern with Phase 3 cleanup.
    - **Option B *(Narrow Direct `INSERT` on `maushuu_auth_issuer` Only)*:** Grant narrow column-level `INSERT ("id", "email", "phone", "passwordHash", "status", "mustChangePassword", "passwordChangedAt", "createdAt", "updatedAt")` **only** to `maushuu_auth_issuer` (still keeping `maushuu_app_runtime` denied from `passwordHash`). Less isolated than Option A2 because `maushuu_auth_issuer` could choose arbitrary `status` or omit `AuditLog` if Auth Service code had a bug.

---

### 2. Exact Corrected Verification Queries (`V5B-Rev18`, `V5C-Rev18`, `V8A-Rev18`, `V8B-Rev18`)

*(Paired with unchanged active [`V5-EXIST-Rev17`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#L5320) and [`V5A-Rev17`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md#L5363) in Revision 17 Section 2.)*

#### 2.1 `V5B-Rev18` — Exhaustive Column-Level Reconciliation (`SELECT`, `INSERT`, `UPDATE`, `REFERENCES` + Deduplicated Missing-Table Check + `PUBLIC` ACL & Global/Schema Default-ACL Audit)

```sql
-- ============================================================================
-- V5B-Rev18: Exhaustive Column-Level Exact-Set Reconciliation Across ALL 10 Tables
-- - Covers SELECT, INSERT, UPDATE, AND REFERENCES across all 10 protected tables.
--   (REFERENCES expected column list = ARRAY[]::text[] on ALL 10 tables for ALL 6 principals.)
-- - Missing tables fail once per missing table in `missing_tables` (MISSING_PROTECTED_TABLE).
-- - Real roles & login roles use pg_catalog.has_column_privilege() (automatically reflects
--   both table-level and column-level grants and inherited role memberships).
-- - Pseudo-role PUBLIC uses pg_catalog.aclexplode() (grantee = 0) across table ACLs
--   (relacl / acldefault('r', relowner)), column ACLs (attacl), AND pg_default_acl
--   for BOTH global (defaclnamespace = 0) and schema-public (n.nspname = 'public') rules.
-- - Expected Result: 0 ROWS.
-- ============================================================================
WITH protected_tables(schema_name, table_name) AS (
  VALUES
    ('public', 'User'),
    ('public', 'UserSession'),
    ('public', 'AccountToken'),
    ('public', 'Ingredient'),
    ('public', 'UserRole'),
    ('public', 'Role'),
    ('public', 'RolePermission'),
    ('public', 'Permission'),
    ('public', 'AuditLog'),
    ('public', '_prisma_migrations')
),
real_roles(role_name) AS (
  VALUES
    ('maushuu_app_runtime'),
    ('<app_login_role>'),
    ('maushuu_auth_issuer'),
    ('<auth_login_role>'),
    ('maushuu_conversion_verifier')
),
priv_types(priv_type) AS (
  VALUES
    ('SELECT'),
    ('INSERT'),
    ('UPDATE'),
    ('REFERENCES')
),
expected_col_grants(role_name, table_name, priv_type, expected_cols) AS (
  VALUES
    -- -------------------- 1) "User" (14 total columns; passwordHash is excluded 14th col for runtime) --------------------
    ('maushuu_app_runtime',         'User', 'SELECT', ARRAY['id','email','phone','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('maushuu_app_runtime',         'User', 'INSERT', ARRAY['id','email','phone','status','mustChangePassword','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('maushuu_app_runtime',         'User', 'UPDATE', ARRAY['email','phone','status','mustChangePassword','lastLoginAt','emailVerifiedAt','phoneVerifiedAt','updatedAt']),
    ('<app_login_role>',            'User', 'SELECT', ARRAY['id','email','phone','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('<app_login_role>',            'User', 'INSERT', ARRAY['id','email','phone','status','mustChangePassword','emailVerifiedAt','phoneVerifiedAt','createdAt','updatedAt']),
    ('<app_login_role>',            'User', 'UPDATE', ARRAY['email','phone','status','mustChangePassword','lastLoginAt','emailVerifiedAt','phoneVerifiedAt','updatedAt']),
    ('maushuu_auth_issuer',         'User', 'SELECT', ARRAY['id','email','passwordHash','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil']),
    ('maushuu_auth_issuer',         'User', 'UPDATE', ARRAY['failedLoginAttempts','lockedUntil','lastLoginAt','passwordHash','passwordChangedAt','mustChangePassword','status','updatedAt']),
    ('<auth_login_role>',           'User', 'SELECT', ARRAY['id','email','passwordHash','status','mustChangePassword','passwordChangedAt','lastLoginAt','failedLoginAttempts','lockedUntil']),
    ('<auth_login_role>',           'User', 'UPDATE', ARRAY['failedLoginAttempts','lockedUntil','lastLoginAt','passwordHash','passwordChangedAt','mustChangePassword','status','updatedAt']),
    ('maushuu_conversion_verifier', 'User', 'SELECT', ARRAY['id','status','lockedUntil','mustChangePassword']),

    -- -------------------- 2) "UserSession" (10 columns) --------------------
    ('maushuu_app_runtime',         'UserSession', 'SELECT', ARRAY['id','userId','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('maushuu_app_runtime',         'UserSession', 'UPDATE', ARRAY['lastUsedAt','revokedAt','expiresAt']),
    ('<app_login_role>',            'UserSession', 'SELECT', ARRAY['id','userId','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('<app_login_role>',            'UserSession', 'UPDATE', ARRAY['lastUsedAt','revokedAt','expiresAt']),
    ('maushuu_auth_issuer',         'UserSession', 'SELECT', ARRAY['id','userId','revokedAt']),
    ('maushuu_auth_issuer',         'UserSession', 'UPDATE', ARRAY['revokedAt']),
    ('<auth_login_role>',           'UserSession', 'SELECT', ARRAY['id','userId','revokedAt']),
    ('<auth_login_role>',           'UserSession', 'UPDATE', ARRAY['revokedAt']),
    ('maushuu_conversion_verifier', 'UserSession', 'SELECT', ARRAY['id','userId','tokenHash','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),
    ('maushuu_conversion_verifier', 'UserSession', 'INSERT', ARRAY['id','userId','tokenHash','createdAt','expiresAt','absoluteExpiresAt','lastUsedAt','revokedAt','ipAddress','userAgent']),

    -- -------------------- 3) "AccountToken" (8 columns) --------------------
    ('maushuu_app_runtime',         'AccountToken', 'SELECT', ARRAY['id','userId','type','expiresAt','usedAt','createdAt']),
    ('<app_login_role>',            'AccountToken', 'SELECT', ARRAY['id','userId','type','expiresAt','usedAt','createdAt']),
    ('maushuu_auth_issuer',         'AccountToken', 'SELECT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('maushuu_auth_issuer',         'AccountToken', 'INSERT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('maushuu_auth_issuer',         'AccountToken', 'UPDATE', ARRAY['usedAt']),
    ('<auth_login_role>',           'AccountToken', 'SELECT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('<auth_login_role>',           'AccountToken', 'INSERT', ARRAY['id','userId','tokenHash','type','expiresAt','usedAt','createdById','createdAt']),
    ('<auth_login_role>',           'AccountToken', 'UPDATE', ARRAY['usedAt']),

    -- -------------------- 4) "Ingredient" (23 columns) --------------------
    ('maushuu_app_runtime',         'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_app_runtime',         'Ingredient', 'INSERT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_app_runtime',         'Ingredient', 'UPDATE', ARRAY['name','isActive','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','gramsPerPiece','gramsPerPieceSource','expectedWastagePct']),
    ('<app_login_role>',            'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('<app_login_role>',            'Ingredient', 'INSERT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('<app_login_role>',            'Ingredient', 'UPDATE', ARRAY['name','isActive','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','gramsPerPiece','gramsPerPieceSource','expectedWastagePct']),
    ('maushuu_conversion_verifier', 'Ingredient', 'SELECT', ARRAY['id','name','isActive','createdAt','updatedAt','baseUnit','brandName','category','caloriesPer100','proteinPer100','carbsPer100','fatPer100','fibrePer100','nutritionBasisState','nutritionStatus','nutritionSource','densityGramsPerMl','densitySource','densityStatus','gramsPerPiece','gramsPerPieceSource','gramsPerPieceStatus','expectedWastagePct']),
    ('maushuu_conversion_verifier', 'Ingredient', 'UPDATE', ARRAY['densityStatus','gramsPerPieceStatus','updatedAt']),

    -- -------------------- 5..8) RBAC Lookup Tables --------------------
    ('maushuu_app_runtime',         'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_app_runtime',         'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_app_runtime',         'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('maushuu_app_runtime',         'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),
    ('<app_login_role>',            'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('<app_login_role>',            'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('<app_login_role>',            'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('<app_login_role>',            'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),
    ('maushuu_auth_issuer',         'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_auth_issuer',         'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('<auth_login_role>',           'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('<auth_login_role>',           'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_conversion_verifier', 'UserRole',       'SELECT', ARRAY['id','userId','roleId','assignedById','assignedAt']),
    ('maushuu_conversion_verifier', 'Role',           'SELECT', ARRAY['id','name','description','createdAt','updatedAt']),
    ('maushuu_conversion_verifier', 'RolePermission', 'SELECT', ARRAY['id','roleId','permissionId','grantedAt']),
    ('maushuu_conversion_verifier', 'Permission',     'SELECT', ARRAY['id','action','resource','description','createdAt','updatedAt']),

    -- -------------------- 9) "AuditLog" (10 columns) --------------------
    ('maushuu_app_runtime',         'AuditLog', 'SELECT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_app_runtime',         'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<app_login_role>',            'AuditLog', 'SELECT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<app_login_role>',            'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_auth_issuer',         'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('<auth_login_role>',           'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt']),
    ('maushuu_conversion_verifier', 'AuditLog', 'INSERT', ARRAY['id','actorId','actorType','action','entityId','entityType','oldValue','newValue','ipAddress','createdAt'])
    -- All omitted (role, table, priv_type) pairs — including ALL 'REFERENCES', ALL "_prisma_migrations",
    -- and ALL 'PUBLIC (grantee=0 ACL)' — default to expected_cols = ARRAY[]::text[] below.
),
table_catalog AS (
  SELECT t.schema_name, t.table_name, c.oid AS table_oid, c.relacl, c.relowner
  FROM protected_tables t
  LEFT JOIN pg_catalog.pg_namespace n
    ON n.nspname = t.schema_name
  LEFT JOIN pg_catalog.pg_class c
    ON c.relnamespace = n.oid
   AND c.relname = t.table_name
   AND c.relkind IN ('r', 'p')
),
missing_tables AS (
  SELECT
    '<table_existence>'::text     AS role_name,
    tc.table_name,
    '<EXISTS>'::text              AS priv_type,
    'MISSING_PROTECTED_TABLE'::text AS failure_reason,
    ARRAY[tc.table_name]::text[]  AS missing_cols,
    ARRAY[]::text[]               AS extra_cols
  FROM table_catalog tc
  WHERE tc.table_oid IS NULL
),
real_role_pairs AS (
  SELECT rr.role_name, tc.table_name, tc.table_oid, p.priv_type,
         COALESCE(e.expected_cols, ARRAY[]::text[]) AS expected_cols
  FROM real_roles rr
  CROSS JOIN table_catalog tc
  CROSS JOIN priv_types p
  LEFT JOIN expected_col_grants e
    ON e.role_name = rr.role_name
   AND e.table_name = tc.table_name
   AND e.priv_type = p.priv_type
  WHERE tc.table_oid IS NOT NULL
),
real_role_actual AS (
  SELECT
    rp.role_name,
    rp.table_name,
    rp.priv_type,
    rp.expected_cols,
    COALESCE(
      pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
        FILTER (WHERE a.attnum IS NOT NULL
                  AND pg_catalog.has_column_privilege(rp.role_name, rp.table_oid, a.attnum, rp.priv_type)),
      ARRAY[]::text[]
    ) AS actual_cols
  FROM real_role_pairs rp
  LEFT JOIN pg_catalog.pg_attribute a
    ON a.attrelid = rp.table_oid
   AND a.attnum > 0
   AND NOT a.attisdropped
  GROUP BY rp.role_name, rp.table_name, rp.priv_type, rp.expected_cols
),
public_actual AS (
  SELECT
    'PUBLIC (grantee=0 ACL)'::text AS role_name,
    tc.table_name,
    p.priv_type,
    ARRAY[]::text[]                AS expected_cols,
    COALESCE(
      pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
        FILTER (
          WHERE a.attnum IS NOT NULL AND (
            EXISTS (
              SELECT 1
              FROM pg_catalog.aclexplode(COALESCE(tc.relacl, pg_catalog.acldefault('r', tc.relowner))) AS ta
              WHERE ta.grantee = 0 AND ta.privilege_type = p.priv_type
            )
            OR EXISTS (
              SELECT 1
              FROM pg_catalog.aclexplode(COALESCE(a.attacl, ARRAY[]::aclitem[])) AS ca
              WHERE ca.grantee = 0 AND ca.privilege_type = p.priv_type
            )
          )
        ),
      ARRAY[]::text[]
    ) AS actual_cols
  FROM table_catalog tc
  CROSS JOIN priv_types p
  LEFT JOIN pg_catalog.pg_attribute a
    ON a.attrelid = tc.table_oid
   AND a.attnum > 0
   AND NOT a.attisdropped
  WHERE tc.table_oid IS NOT NULL
  GROUP BY tc.table_name, p.priv_type
),
existing_col_checks AS (
  SELECT * FROM real_role_actual
  UNION ALL
  SELECT * FROM public_actual
),
all_failures AS (
  SELECT * FROM missing_tables

  UNION ALL

  SELECT
    role_name,
    table_name,
    priv_type,
    'COLUMN_PRIVILEGE_MISMATCH'::text AS failure_reason,
    ARRAY(SELECT x FROM pg_catalog.unnest(expected_cols) x EXCEPT SELECT y FROM pg_catalog.unnest(actual_cols) y) AS missing_cols,
    ARRAY(SELECT y FROM pg_catalog.unnest(actual_cols) y EXCEPT SELECT x FROM pg_catalog.unnest(expected_cols) x) AS extra_cols
  FROM existing_col_checks
  WHERE (ARRAY(SELECT x FROM pg_catalog.unnest(expected_cols) x EXCEPT SELECT y FROM pg_catalog.unnest(actual_cols) y) <> '{}'::text[])
     OR (ARRAY(SELECT y FROM pg_catalog.unnest(actual_cols) y EXCEPT SELECT x FROM pg_catalog.unnest(expected_cols) x) <> '{}'::text[])

  UNION ALL

  -- Check BOTH global (defaclnamespace = 0) and schema-public pg_default_acl table rules for PUBLIC (grantee = 0)
  SELECT
    'PUBLIC (pg_default_acl)'::text AS role_name,
    '<default_table_acl>'::text     AS table_name,
    da.privilege_type               AS priv_type,
    'UNEXPECTED_PUBLIC_DEFAULT_TABLE_ACL'::text AS failure_reason,
    ARRAY[]::text[]                 AS missing_cols,
    ARRAY[
      (CASE WHEN d.defaclnamespace = 0 THEN 'GLOBAL (defaclnamespace=0)' ELSE 'SCHEMA ' || n.nspname END)
      || ' grantor=' || r.rolname
    ] AS extra_cols
  FROM pg_catalog.pg_default_acl d
  JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS da
  WHERE d.defaclobjtype = 'r'
    AND (d.defaclnamespace = 0 OR n.nspname = 'public')
    AND da.grantee = 0
    AND da.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'REFERENCES')
)
SELECT role_name, table_name, priv_type, failure_reason, missing_cols, extra_cols
FROM all_failures
ORDER BY table_name, role_name, priv_type;
-- MUST RETURN 0 ROWS!
```

#### 2.2 `V5C-Rev18` — Type-Only Function Identity (`oidvectortypes`), Overload Detection & Global/Schema `pg_default_acl`

```sql
-- ============================================================================
-- V5C-Rev18: Function EXECUTE Privilege Reconciliation Across All 6 Functions
-- - Matches type-only signatures using pg_catalog.oidvectortypes(p.proargtypes)
--   (keeps named/default argument inspection separate in V8A-Rev18).
-- - Detects BOTH missing functions (MISSING_FUNCTION) and stray/legacy overloads
--   (UNEXPECTED_FUNCTION_OVERLOAD).
-- - Verifies real roles via pg_catalog.has_function_privilege().
-- - Verifies PUBLIC via pg_catalog.aclexplode() (grantee = 0).
-- - Verifies effective global (defaclnamespace = 0) OR schema-public pg_default_acl
--   function rules: accepts global OR schema revocation for maushuu_migration_owner
--   while catching ANY global OR schema-public PUBLIC EXECUTE default grant.
-- - Expected Result: 0 ROWS.
-- ============================================================================
WITH expected_functions(fn_name, expected_type_args) AS (
  VALUES
    ('authenticate_user_session',                 'text'),
    ('verify_ingredient_conversion_factor',       'text, text, numeric, text, text, text'),
    ('issue_user_session',                        'text, text, text, text'),
    ('fn_ingredient_conversion_guard',            ''),
    ('fn_ingredient_conversion_invalidate_meals', ''),
    ('fn_menu_cycle_published_defaults',          '')
),
expected_role_exec(fn_name, role_name, expected_can_exec) AS (
  VALUES
    ('authenticate_user_session', 'maushuu_app_runtime',         true),
    ('authenticate_user_session', '<app_login_role>',            true),
    ('authenticate_user_session', 'maushuu_auth_issuer',         false),
    ('authenticate_user_session', '<auth_login_role>',           false),
    ('authenticate_user_session', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('verify_ingredient_conversion_factor', 'maushuu_app_runtime',         true),
    ('verify_ingredient_conversion_factor', '<app_login_role>',            true),
    ('verify_ingredient_conversion_factor', 'maushuu_auth_issuer',         false),
    ('verify_ingredient_conversion_factor', '<auth_login_role>',           false),
    ('verify_ingredient_conversion_factor', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('issue_user_session', 'maushuu_app_runtime',         false),
    ('issue_user_session', '<app_login_role>',            false),
    ('issue_user_session', 'maushuu_auth_issuer',         true),
    ('issue_user_session', '<auth_login_role>',           true),
    ('issue_user_session', 'maushuu_conversion_verifier', true), -- owner implicit EXECUTE

    ('fn_ingredient_conversion_guard',            'maushuu_app_runtime',         false),
    ('fn_ingredient_conversion_guard',            '<app_login_role>',            false),
    ('fn_ingredient_conversion_guard',            'maushuu_auth_issuer',         false),
    ('fn_ingredient_conversion_guard',            '<auth_login_role>',           false),
    ('fn_ingredient_conversion_guard',            'maushuu_conversion_verifier', false),

    ('fn_ingredient_conversion_invalidate_meals', 'maushuu_app_runtime',         false),
    ('fn_ingredient_conversion_invalidate_meals', '<app_login_role>',            false),
    ('fn_ingredient_conversion_invalidate_meals', 'maushuu_auth_issuer',         false),
    ('fn_ingredient_conversion_invalidate_meals', '<auth_login_role>',           false),
    ('fn_ingredient_conversion_invalidate_meals', 'maushuu_conversion_verifier', false),

    ('fn_menu_cycle_published_defaults',          'maushuu_app_runtime',         false),
    ('fn_menu_cycle_published_defaults',          '<app_login_role>',            false),
    ('fn_menu_cycle_published_defaults',          'maushuu_auth_issuer',         false),
    ('fn_menu_cycle_published_defaults',          '<auth_login_role>',           false),
    ('fn_menu_cycle_published_defaults',          'maushuu_conversion_verifier', false)
),
fn_catalog AS (
  SELECT
    ef.fn_name,
    ef.expected_type_args,
    p.oid AS fn_oid,
    p.proacl,
    p.proowner
  FROM expected_functions ef
  LEFT JOIN pg_catalog.pg_namespace n
    ON n.nspname = 'public'
  LEFT JOIN pg_catalog.pg_proc p
    ON p.pronamespace = n.oid
   AND p.proname = ef.fn_name
   AND pg_catalog.oidvectortypes(p.proargtypes) = ef.expected_type_args
),
fn_mismatches AS (
  -- 1) Missing expected function (by type-only identity signature)
  SELECT
    fc.fn_name || '(' || fc.expected_type_args || ')' AS target,
    '<function>'::text                                AS role_name,
    'MISSING_FUNCTION'::text                          AS failure_reason,
    true                                              AS expected_can_exec,
    false                                             AS actual_can_exec
  FROM fn_catalog fc
  WHERE fc.fn_oid IS NULL

  UNION ALL

  -- 2) Detect unexpected overloads (any public function matching our 6 names with different proargtypes)
  SELECT
    p.proname || '(' || pg_catalog.oidvectortypes(p.proargtypes) || ')' AS target,
    '<overload>'::text                                                  AS role_name,
    'UNEXPECTED_FUNCTION_OVERLOAD'::text                                AS failure_reason,
    false                                                               AS expected_can_exec,
    true                                                                AS actual_can_exec
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (SELECT fn_name FROM expected_functions)
    AND NOT EXISTS (
      SELECT 1
      FROM expected_functions ef
      WHERE ef.fn_name = p.proname
        AND pg_catalog.oidvectortypes(p.proargtypes) = ef.expected_type_args
    )

  UNION ALL

  -- 3) Real-role EXECUTE check
  SELECT
    fc.fn_name || '(' || fc.expected_type_args || ')' AS target,
    ere.role_name,
    'ROLE_EXECUTE_MISMATCH'::text                     AS failure_reason,
    ere.expected_can_exec,
    pg_catalog.has_function_privilege(ere.role_name, fc.fn_oid, 'EXECUTE') AS actual_can_exec
  FROM fn_catalog fc
  JOIN expected_role_exec ere
    ON ere.fn_name = fc.fn_name
  WHERE fc.fn_oid IS NOT NULL
    AND pg_catalog.has_function_privilege(ere.role_name, fc.fn_oid, 'EXECUTE') IS DISTINCT FROM ere.expected_can_exec

  UNION ALL

  -- 4) PUBLIC (grantee = 0) direct or null/default ACL check on each function
  SELECT
    fc.fn_name || '(' || fc.expected_type_args || ')' AS target,
    'PUBLIC (grantee=0 ACL)'::text                    AS role_name,
    CASE WHEN fc.proacl IS NULL THEN 'NULL_PROACL_GRANTS_PUBLIC_DEFAULT' ELSE 'UNEXPECTED_PUBLIC_FUNCTION_EXECUTE' END AS failure_reason,
    false                                             AS expected_can_exec,
    true                                              AS actual_can_exec
  FROM fn_catalog fc
  WHERE fc.fn_oid IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM pg_catalog.aclexplode(COALESCE(fc.proacl, pg_catalog.acldefault('f', fc.proowner))) AS fa
      WHERE fa.grantee = 0
        AND fa.privilege_type = 'EXECUTE'
    )

  UNION ALL

  -- 5) Require effective PUBLIC EXECUTE default-function revocation for maushuu_migration_owner
  --    (Satisfied if configured EITHER globally [defaclnamespace = 0] OR on schema public;
  --     does NOT force a redundant schema-specific row when global revocation is set cleanly.)
  SELECT
    '<pg_default_acl:maushuu_migration_owner:functions>'::text AS target,
    'maushuu_migration_owner'::text                            AS role_name,
    'MISSING_EFFECTIVE_PUBLIC_DEFAULT_FN_REVOCATION'::text     AS failure_reason,
    false                                                      AS expected_can_exec,
    true                                                       AS actual_can_exec
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
    LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
    WHERE r.rolname = 'maushuu_migration_owner'
      AND d.defaclobjtype = 'f'
      AND (d.defaclnamespace = 0 OR n.nspname = 'public')
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.aclexplode(d.defaclacl) da
        WHERE da.grantee = 0 AND da.privilege_type = 'EXECUTE'
      )
  )

  UNION ALL

  -- 6) Catch ANY global (defaclnamespace = 0) OR schema-public pg_default_acl granting EXECUTE to PUBLIC
  SELECT
    '<pg_default_acl:' || (CASE WHEN d.defaclnamespace = 0 THEN 'GLOBAL' ELSE 'public' END) || ' grantor=' || r.rolname || '>'::text AS target,
    'PUBLIC (pg_default_acl)'::text                AS role_name,
    'UNEXPECTED_PUBLIC_DEFAULT_FUNCTION_ACL'::text AS failure_reason,
    false                                          AS expected_can_exec,
    true                                           AS actual_can_exec
  FROM pg_catalog.pg_default_acl d
  JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS da
  WHERE d.defaclobjtype = 'f'
    AND (d.defaclnamespace = 0 OR n.nspname = 'public')
    AND da.grantee = 0
    AND da.privilege_type = 'EXECUTE'
)
SELECT target, role_name, failure_reason, expected_can_exec, actual_can_exec
FROM fn_mismatches
ORDER BY target, role_name;
-- MUST RETURN 0 ROWS!
```

#### 2.3 `V8A-Rev18` — Catalog Inspection (`pg_proc.proowner`, Type-Only + Full Named/Default Arguments, `prosecdef`, `proconfig`, `PUBLIC` ACL)

```sql
-- ============================================================================
-- V8A-Rev18: Exact Catalog Inspection via pg_proc, pg_namespace, pg_roles
-- - Matches functions on BOTH type-only oidvectortypes(p.proargtypes) and full
--   named/default pg_get_function_arguments(p.oid).
-- - Verifies pg_proc.proowner, prosecdef, proconfig, uses_default_fn_acl,
--   PUBLIC EXECUTE via aclexplode() (grantee = 0), real role EXECUTE, and overload_count.
-- ============================================================================
WITH expected_functions(fn_name, expected_type_args, expected_full_args, expected_owner, expected_secdef, expected_public_exec, expected_runtime_exec, expected_auth_exec) AS (
  VALUES
    ('authenticate_user_session',
     'text',
     'p_raw_session_token text',
     'maushuu_conversion_verifier', true, false, true, false),
    ('verify_ingredient_conversion_factor',
     'text, text, numeric, text, text, text',
     'p_ingredient_id text, p_factor_type text, p_expected_value numeric, p_expected_source text, p_raw_session_token text, p_ip_address text DEFAULT NULL::text',
     'maushuu_conversion_verifier', true, false, true, false),
    ('issue_user_session',
     'text, text, text, text',
     'p_user_id text, p_token_hash text, p_ip_address text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text',
     'maushuu_conversion_verifier', true, false, false, true),
    ('fn_ingredient_conversion_guard',
     '',
     '',
     'maushuu_migration_owner', false, false, false, false),
    ('fn_ingredient_conversion_invalidate_meals',
     '',
     '',
     'maushuu_migration_owner', true, false, false, false),
    ('fn_menu_cycle_published_defaults',
     '',
     '',
     'maushuu_migration_owner', false, false, false, false)
)
SELECT
  ef.fn_name,
  pg_catalog.oidvectortypes(p.proargtypes)             AS type_only_args,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS named_identity_args,
  pg_catalog.pg_get_function_arguments(p.oid)          AS full_default_args,
  r.rolname                                            AS actual_owner,
  ef.expected_owner,
  p.prosecdef                                          AS actual_secdef,
  p.proconfig                                          AS actual_proconfig,
  (p.proacl IS NULL)                                   AS uses_default_fn_acl,
  CASE WHEN p.oid IS NOT NULL THEN EXISTS (
    SELECT 1
    FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS fa
    WHERE fa.grantee = 0 AND fa.privilege_type = 'EXECUTE'
  ) ELSE NULL END                                      AS public_exec_via_acl,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('maushuu_app_runtime', p.oid, 'EXECUTE') ELSE NULL END AS runtime_exec,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('<app_login_role>',    p.oid, 'EXECUTE') ELSE NULL END AS app_login_exec,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('maushuu_auth_issuer', p.oid, 'EXECUTE') ELSE NULL END AS auth_exec,
  CASE WHEN p.oid IS NOT NULL THEN pg_catalog.has_function_privilege('<auth_login_role>',   p.oid, 'EXECUTE') ELSE NULL END AS auth_login_exec,
  (SELECT COUNT(*) FROM pg_catalog.pg_proc p2
   JOIN pg_catalog.pg_namespace n2 ON n2.oid = p2.pronamespace
   WHERE n2.nspname = 'public' AND p2.proname = ef.fn_name) AS overload_count
FROM expected_functions ef
LEFT JOIN pg_catalog.pg_namespace n
  ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_proc p
  ON p.pronamespace = n.oid
 AND p.proname = ef.fn_name
 AND pg_catalog.oidvectortypes(p.proargtypes) = ef.expected_type_args
 AND pg_catalog.pg_get_function_arguments(p.oid) = ef.expected_full_args
LEFT JOIN pg_catalog.pg_roles r
  ON r.oid = p.proowner
ORDER BY ef.fn_name;
-- Required assertions on every one of the 6 rows:
--   1. full_default_args IS NOT NULL AND overload_count = 1
--   2. actual_owner = expected_owner
--   3. actual_secdef = ef.expected_secdef
--   4. 'search_path=pg_catalog, public' = ANY(actual_proconfig)
--   5. uses_default_fn_acl = false AND public_exec_via_acl = false
--   6. runtime_exec & app_login_exec = expected_runtime_exec; auth_exec & auth_login_exec = expected_auth_exec
```

#### 2.4 `V8B-Rev18` — Phase 3 Cleanup, Role Membership, `public` Schema `CREATE` Lock & Global/Schema Effective Default-ACL Audit

```sql
-- ============================================================================
-- V8B-Rev18: Phase 3 Post-Migration Cleanup, Role Membership, public CREATE Lock
--            & Effective Global/Schema Default-ACL Verification
-- - Accepts either global (defaclnamespace = 0) OR schema-public function default
--   revocation for maushuu_migration_owner, while failing if ANY global or
--   schema-public default table/function ACL grants anything to PUBLIC (grantee = 0).
-- ============================================================================
SELECT
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_namespace n
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) AS sa
    WHERE n.nspname = 'public'
      AND sa.grantee = 0
      AND sa.privilege_type = 'CREATE'
  ) AS public_has_schema_create_via_acl, -- MUST BE false
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
    LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
    WHERE r.rolname = 'maushuu_migration_owner'
      AND d.defaclobjtype = 'f'
      AND (d.defaclnamespace = 0 OR n.nspname = 'public')
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.aclexplode(d.defaclacl) da
        WHERE da.grantee = 0 AND da.privilege_type = 'EXECUTE'
      )
  ) AS mig_has_global_or_public_fn_default_revocation, -- MUST BE true
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    JOIN pg_catalog.pg_roles r ON r.oid = d.defaclrole
    LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
    CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS da
    WHERE r.rolname = 'maushuu_migration_owner'
      AND d.defaclobjtype = 'f'
      AND (d.defaclnamespace = 0 OR n.nspname = 'public')
      AND da.grantee = 0
      AND da.privilege_type = 'EXECUTE'
  ) AS mig_global_or_public_fn_default_grants_public, -- MUST BE false
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
    CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS da
    WHERE d.defaclobjtype IN ('r', 'f')
      AND (d.defaclnamespace = 0 OR n.nspname = 'public')
      AND da.grantee = 0
  ) AS any_global_or_public_default_grants_public, -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_conversion_verifier', 'public', 'CREATE') AS verifier_has_schema_create, -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_app_runtime',         'public', 'CREATE') AS runtime_has_schema_create,  -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_auth_issuer',         'public', 'CREATE') AS auth_has_schema_create,     -- MUST BE false
  pg_catalog.has_schema_privilege('<app_login_role>',            'public', 'CREATE') AS app_login_schema_create,    -- MUST BE false
  pg_catalog.has_schema_privilege('<auth_login_role>',           'public', 'CREATE') AS auth_login_schema_create,   -- MUST BE false
  pg_catalog.has_schema_privilege('maushuu_migration_owner',     'public', 'CREATE') AS mig_has_schema_create,      -- MUST BE true
  (SELECT rolcanlogin FROM pg_catalog.pg_roles WHERE rolname = 'maushuu_conversion_verifier') AS verifier_can_login, -- MUST BE false
  (SELECT rolinherit  FROM pg_catalog.pg_roles WHERE rolname = 'maushuu_conversion_verifier') AS verifier_inherits,  -- MUST BE false
  (SELECT COUNT(*) FROM pg_catalog.pg_auth_members am
   JOIN pg_catalog.pg_roles r ON r.oid = am.roleid
   WHERE r.rolname = 'maushuu_conversion_verifier')                                  AS verifier_member_count,      -- MUST BE 0
  pg_catalog.pg_has_role('maushuu_migration_owner', 'maushuu_conversion_verifier', 'MEMBER') AS mig_in_verifier,    -- MUST BE false
  pg_catalog.pg_has_role('<migration_login_role>',  'maushuu_conversion_verifier', 'MEMBER') AS mig_login_verifier, -- MUST BE false
  pg_catalog.pg_has_role('maushuu_app_runtime',     'maushuu_conversion_verifier', 'MEMBER') AS app_in_verifier,    -- MUST BE false
  pg_catalog.pg_has_role('<app_login_role>',        'maushuu_conversion_verifier', 'MEMBER') AS app_login_verifier, -- MUST BE false
  pg_catalog.pg_has_role('maushuu_auth_issuer',     'maushuu_conversion_verifier', 'MEMBER') AS auth_in_verifier,   -- MUST BE false
  pg_catalog.pg_has_role('<auth_login_role>',       'maushuu_conversion_verifier', 'MEMBER') AS auth_login_verifier;-- MUST BE false
```

---

### 3. Updated Scenarios (`N28`–`N30`) & Requirements `A`–`J` Traceability Matrix *(Authoritative Revision 18)*

1. **Scenario N28 *(Updated Revision 18)* — 10-Table Existence, `"User"` 14-Column Breakdown, Least-Privilege (`SELECT`/`INSERT`/`UPDATE`/`REFERENCES`), `NULLIF` & `SECURITY DEFINER` Audit:**
   - **Setup:** Post-Migration #8 database executing Phase 1 (including `_prisma_migrations` ownership pre-transfer) → Phase 2 → Phase 3 with seeded RBAC (`ADMIN`, `KITCHEN`, `CUSTOMER`).
   - **Execution Identity:** `<app_login_role>` (`maushuu_app_runtime`), `<auth_login_role>` (`maushuu_auth_issuer`), and `SECURITY DEFINER` calls owned by `maushuu_conversion_verifier`.
   - **Action & Expected Result:**
     - *(Existence + `REFERENCES` + 14-Column `"User"` Check)* `V5-EXIST-Rev17` confirms all 10 tables exist (`OK`); `V5B-Rev18` returns `0` rows confirming runtime holds `13` `"User"` `SELECT` columns (excluding 14th column `"passwordHash"`), `maushuu_conversion_verifier` holds `4` (`id, status, lockedUntil, mustChangePassword`), `maushuu_auth_issuer` holds `9` `SELECT` / `8` `UPDATE`, all 10 tables have `REFERENCES = '{}'`, and zero global/schema `pg_default_acl` table leaks exist.
     - *(Requirement B & C)* Runtime attempts to read `"User"."passwordHash"`, read `"UserSession"."tokenHash"`, direct-`INSERT` `"UserSession"`, update `densityStatus`, or create an FK (`REFERENCES`) fail **`SQLSTATE 42501`**; `<auth_login_role>` boundaries fail **`42501`** outside approved auth/session-revocation/Argon2id flows (self-service registration `passwordHash` creation follows `DEC-AUTH-REG-01`).
     - *(Requirements D, E, F & `NULLIF`)* Valid `NULLIF(pg_catalog.btrim(...), '')` constraints and `verify_ingredient_conversion_factor(...)` run cleanly under `SET search_path = pg_catalog, public`; `issue_user_session(...)` uses `pg_catalog.pg_advisory_xact_lock`; `authenticate_user_session(rawToken)` returns safe metadata.
   - **Cleanup:** `ROLLBACK;`.

2. **Scenario N29 *(Updated Revision 18)* — Phase 1 `_prisma_migrations` Pre-Transfer, 3-Phase Ownership Transfer, Overload Check & Global/Schema Default-ACL Cleanup:**
   - **Setup:** Disposable staging PostgreSQL 18 DB executing Phase 1 (DBA `_prisma_migrations` ownership pre-transfer + `SET TRUE, ADMIN FALSE` + schema `CREATE` + global or schema `ALTER DEFAULT PRIVILEGES`) → Phase 2 (Migration #8 inside `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;` including `Step 2E` `_prisma_migrations` owner assertion) → Phase 3 (`REVOKE CREATE` + `REVOKE maushuu_conversion_verifier FROM maushuu_migration_owner`).
   - **Execution Identity:** `<migration_login_role>`, `<app_login_role>`, and `<auth_login_role>`.
   - **Action & Expected Result:**
     - *(Requirement G)* Phase 2 succeeds only when Phase 1 already set `_prisma_migrations` owner to `maushuu_migration_owner` (skipping Phase 1 triggers `PRECONDITION_FAILED` `42501`); `V5C-Rev18` confirms zero missing functions and zero `UNEXPECTED_FUNCTION_OVERLOAD` rows by `oidvectortypes(p.proargtypes)`; `V8A-Rev18` verifies both type-only and full named/default signatures, `pg_proc.proowner`, `'search_path=pg_catalog, public' = ANY(proconfig)`, `uses_default_fn_acl = false`, and `public_exec_via_acl = false`.
     - *(Requirements H & I)* `V8B-Rev18` confirms `mig_has_global_or_public_fn_default_revocation = true` (whether configured globally or on `public`), `mig_global_or_public_fn_default_grants_public = false`, `any_global_or_public_default_grants_public = false`, `public_has_schema_create_via_acl = false`, and `verifier_member_count = 0`; post-Phase 3 `SET ROLE maushuu_conversion_verifier;` and `CREATE TABLE public.shadow_test (...);` fail `42501`; Migrations `#9`–`#14` still run cleanly.
   - **Cleanup:** Drop/reset disposable staging DB.

3. **Scenario N30 *(Updated Revision 18)* — End-to-End Privilege, Existence, Overload & Global/Schema Default-ACL Reconciliation:**
   - **Setup & Execution Identity:** Execute `V1`, `V2`, `V3`, `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev18`, `V5C-Rev18`, `V6`, `V7`, `V8A-Rev18`, and `V8B-Rev18` on a post-Migration #8 DB.
   - **Expected Result:** *(Requirement J)* `V5-EXIST-Rev17` = 10 `'OK'` rows; `V5A-Rev17` = 60 valid rows (`table_exists = true`, `REFERENCES = false`); `V5B-Rev18` = `0` rows (missing tables, all column grants incl. `REFERENCES`, `PUBLIC` ACLs, global & schema `pg_default_acl` table rules); `V5C-Rev18` = `0` rows (`oidvectortypes`, overloads, role/`PUBLIC` `EXECUTE`, global & schema `pg_default_acl` function rules); `V8A-Rev18` = 6 exact rows; `V8B-Rev18` passes all boolean/count checks.
   - **Cleanup:** Read-only catalog queries only.

#### Requirements `A`–`J` Coverage Matrix *(Authoritative Revision 18 Traceability)*

| Req ID | Verification Requirement | Exact Verification Query | Relevant Scenario(s) | Exact Expected Result |
|---|---|---|---|---|
| **A** | All 10 protected tables exist and `maushuu_conversion_verifier` reads ONLY the 4 required `"User"` columns (`id, status, lockedUntil, mustChangePassword`), NOT `"passwordHash"`, and holds zero `"User"` `REFERENCES` | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev18` | `Scenario N28`, `Scenario N30` | `V5-EXIST-Rev17` = 10 `'OK'` rows; `V5B-Rev18` = `0` mismatch rows (4-col `SELECT`, empty `INSERT`/`UPDATE`/`REFERENCES`) |
| **B** | `maushuu_app_runtime` & `<app_login_role>` hold 13-of-14 `"User"` `SELECT` cols (excluding `"passwordHash"`), cannot read `"UserSession"."tokenHash"`, cannot `INSERT` `"UserSession"`, and hold zero `REFERENCES` | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev18` | `Scenario N10`–`N12`, `N18`, `N19`, `N25`, `N28`, `N30` | `V5B-Rev18` = `0` rows (`13` `SELECT` cols on `"User"`, `UserSession` `INSERT = '{}'`, `REFERENCES = '{}'`); runtime violation SQL fails `42501` |
| **C** | `maushuu_auth_issuer` & `<auth_login_role>` retain ONLY approved auth, `AccountToken`, `AuditLog`, and session-revocation privileges (zero `REFERENCES`; registration per `DEC-AUTH-REG-01`) | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev18` + `V5C-Rev18` | `Scenario N26`, `N27`, `N28`, `N30` | `V5B-Rev18` & `V5C-Rev18` = `0` rows (`UserSession` `SELECT("id","userId","revokedAt")`, `UPDATE("revokedAt")`, `INSERT = '{}'`, `REFERENCES = '{}'`; `EXECUTE` ONLY on `issue_user_session`); unauthorized SQL fails `42501` |
| **D** | `public.authenticate_user_session(text)` is owned by `maushuu_conversion_verifier`, uses `SET search_path = pg_catalog, public`, has zero stray overloads, and grants `EXECUTE` ONLY to runtime/verifier (`PUBLIC` = `false`) | `V5C-Rev18` + `V8A-Rev18` | `Scenario N20`, `N28`, `N29`, `N30` | `V5C-Rev18` = `0` rows; `V8A-Rev18` shows `type_only_args = 'text'`, `actual_owner = 'maushuu_conversion_verifier'`, `prosecdef = true`, `search_path=pg_catalog, public`, `public_exec_via_acl = false`, `overload_count = 1` |
| **E** | `public.verify_ingredient_conversion_factor(text, text, numeric, text, text, text)` is owned by `maushuu_conversion_verifier`, uses valid `NULLIF(...)`, trigger functions stay owned by `maushuu_migration_owner`, zero stray overloads | `V5B-Rev18` + `V5C-Rev18` + `V8A-Rev18` | `Scenario N6`–`N9`, `N13`–`N15`, `N17`, `N21`, `N28`–`N30` | `V5C-Rev18` = `0` rows; `V8A-Rev18` confirms `type_only_args`, `proowner`, `proconfig`, `overload_count = 1`, `public_exec_via_acl = false`; `ADMIN` promotes + writes `AuditLog` + invalidates meals |
| **F** | `public.issue_user_session(text, text, text, text)` is owned by `maushuu_conversion_verifier`, uses `pg_catalog.pg_advisory_xact_lock`, enforces `mustChangePassword = false`, callable ONLY by auth/verifier | `V5C-Rev18` + `V8A-Rev18` | `Scenario N20`–`N23`, `N27`, `N28`–`N30` | `V5C-Rev18` = `0` rows; `V8A-Rev18` shows `type_only_args = 'text, text, text, text'`, `proowner`, `auth_exec = true`, `runtime_exec = false`, `public_exec_via_acl = false`, `overload_count = 1`; `mustChangePassword = true` fails `42501` |
| **G** | Phase 1 `_prisma_migrations` ownership pre-transfer + 3-phase function ownership transfer succeed with zero stray overloads | `V5C-Rev18` + `V8A-Rev18` + `V8B-Rev18` + `V9` | `Scenario N24`, `Scenario N29` | Phase 1–3 complete cleanly under `BEGIN; SET LOCAL ROLE maushuu_migration_owner; ... COMMIT;`; `Step 2E` owner check & `V8A-Rev18` pass |
| **H** | `maushuu_migration_owner` & `<migration_login_role>` retain zero verifier membership after Phase 3 cleanup, while Migrations `#9`–`#14` still run | `V8B-Rev18` + `V9` | `Scenario N24`, `Scenario N29` | `V8B-Rev18` confirms `verifier_member_count = 0`, `mig_in_verifier = false`, `mig_login_verifier = false`, `verifier_has_schema_create = false`; `SET ROLE` fails `42501` |
| **I** | Neither runtime, auth issuer, nor `PUBLIC` can `SET ROLE maushuu_conversion_verifier`, create objects in `public`, or inherit global/schema `PUBLIC` default `EXECUTE` or table grants | `V5B-Rev18` + `V5C-Rev18` + `V8A-Rev18` + `V8B-Rev18` | `Scenario N16`, `N25`, `N26`, `N29`, `N30` | `V5B-Rev18` = `0` rows; `V5C-Rev18` = `0` rows; `V8B-Rev18` confirms `public_has_schema_create_via_acl = false`, `mig_has_global_or_public_fn_default_revocation = true`, `any_global_or_public_default_grants_public = false`, `MEMBER = false` |
| **J** | All 10 tables exist and final effective privileges across tables, columns (`SELECT`/`INSERT`/`UPDATE`/`REFERENCES`), inherited login roles, `PUBLIC` ACLs, global & schema `pg_default_acl`, function signatures/overloads/owners/`search_path`, and schema `CREATE` match documented matrices 100% | `V5-EXIST-Rev17` + `V5A-Rev17` + `V5B-Rev18` + `V5C-Rev18` + `V8A-Rev18` + `V8B-Rev18` | `Scenario N28`, `N29`, `N30` | `V5-EXIST-Rev17` = 10 `'OK'` rows; `V5A-Rev17` = 60 valid rows; `V5B-Rev18` = `0` rows; `V5C-Rev18` = `0` rows; `V8A-Rev18` = 6 exact rows; `V8B-Rev18` passes all assertions |

---

### 4. Issues Requiring Architectural Decisions, Final Documentation-Only Review & Live Staging Limitations

#### 4.1 Open Architectural / Business Decisions Requiring Owner Sign-Off
1. **`DEC-AUTH-REG-01` *(Architectural Decision — Phase 1.2B Auth Onboarding vs Direct Customer Registration)*:** Because `maushuu_app_runtime` is denied `"User"."passwordHash"` and `maushuu_auth_issuer` currently lacks direct `"User"` `INSERT`, owner sign-off is required before Phase 1.2B implementation to choose between **Option A1** (two-step activation using existing privileges), **Option A2 *(Recommended for single-step `POST /auth/register`)*** (dedicated `SECURITY DEFINER` `public.register_customer_user(...)` granted solely to `maushuu_auth_issuer`), or **Option B** (narrow `"User"` `INSERT` on `maushuu_auth_issuer` only). *Does not block Wave B2 Migration `#8`.*
2. **`DEC-TO-TASTE-01` *(Business Policy — Non-Zero `TO_TASTE` Materiality)*:** Option A (strict `UNVERIFIED` / require weighed quantity, active safe default) vs Option B (approved written materiality policy). *Does not block Migration `#8`.*
3. **Future Non-`'INR'` Currencies & Non-Conversion `Meal` Nutrition Invalidation Triggers:** Documented as deferred/service-layer unless explicit DB triggers are requested.

#### 4.2 Final Documentation-Only Consistency Review & Unproven Live PostgreSQL Items
- **Verified Statically in Documentation:** Valid SQL-standard `NULLIF(...)` syntax (zero `pg_catalog.nullif` remaining anywhere in the document); Phase 1 DBA `_prisma_migrations` ownership pre-transfer paired with Phase 2 precondition check (no invalid `SET LOCAL ROLE` ownership transfer in Migration `#8`); type-only `oidvectortypes(p.proargtypes)` identity matching + `UNEXPECTED_FUNCTION_OVERLOAD` check in `V5C-Rev18` separate from named/default inspection in `V8A-Rev18`; global (`defaclnamespace = 0`) + schema-`public` effective `pg_default_acl` checks across `V5B`/`V5C`/`V8B-Rev18`; deduplicated `missing_tables` + table/column `REFERENCES` reconciliation + exact 14-column `"User"` accounting in `V5B-Rev18`; zero `has_*_privilege('public', ...)` pseudo-role calls in any active query; zero expanded privileges.
- **Explicit Disclaimer — No Live PostgreSQL Validation Executed:** **Zero SQL queries, DDL statements, Prisma migrations, or role checks have been run against any live PostgreSQL instance.** Execution against a disposable staging PostgreSQL 18 instance (substituting `<app_login_role>`, `<auth_login_role>`, `<migration_login_role>`) is still mandatory prior to production cutover to confirm runtime execution of Migration `#8` Phases 1–3, `pg_proc.proconfig` exact text (`'search_path=pg_catalog, public'`), `V5-EXIST-Rev17`, `V5A-Rev17`, `V5B-Rev18`, `V5C-Rev18`, `V8A-Rev18`, `V8B-Rev18`, `N1`–`N30`, and `log_parameter_max_length = 0`.

---

### 5. Document Revision History Summary (Revisions 1–18)

| Revision | Summary of Additions & Corrections | Status |
|---|---|---|
| **Revisions 1–15** | Core Wave B1–B6 + deferred Wave C architecture, locked business decisions, `DEC-TO-TASTE-01`, `trg_ingredient_conversion_guard`, `SECURITY DEFINER` SHA-256 verification, isolated `maushuu_auth_issuer`, Single Authoritative Final Permission Block, 3-phase `OWNER TO` procedure | Valid core baseline preserved; superseded queries/details marked |
| **Revision 16** | `SET search_path = pg_catalog, public` + explicit schema qualification, placeholder-free Migration #8 SQL, removal of non-existent `"Ingredient"."description"` grant, `V5-Rev16` / `V8-Rev16`, `N28`–`N30` & `A`–`J` | Valid Migration `#8` DDL baseline preserved (with `NULLIF` & Phase 1 `_prisma_migrations` owner fixes applied in Revision 18); `V5-Rev16` / `V8-Rev16` superseded |
| **Revision 17** | `PUBLIC` ACL inspection via `pg_catalog.aclexplode()` (`grantee = 0`) + `acldefault()`, explicit 10-table existence validation (`V5-EXIST-Rev17` + `LEFT JOIN`), column-level `REFERENCES` reconciliation | Valid `V5-EXIST-Rev17`, `V5A-Rev17`, `PUBLIC` ACL, and `REFERENCES` baseline preserved; `V5B-Rev17`, `V5C-Rev17`, `V8A-Rev17`, `V8B-Rev17` **superseded by Revision 18** |
| **Revision 18** | **Type-only `V5C-Rev18` function identity signatures (`oidvectortypes(proargtypes)`) + overload detection**, **global (`defaclnamespace = 0`) + schema-`public` effective `pg_default_acl` verification in `V5B`/`V5C`/`V8B-Rev18`**, **clear `"User"` 14-column breakdown**, **Migration `#8` fixes (valid SQL `NULLIF(...)` replacing `pg_catalog.nullif`, Phase 1 `_prisma_migrations` ownership pre-transfer + Phase 2 precondition check)**, **trusted account-registration boundary & `DEC-AUTH-REG-01`**, **updated `N28`–`N30` + `A`–`J` Matrix**, and **consistency review** | **Current Final Pre-Implementation Specification** |

---

## Strict Read-Only Compliance Confirmation

- [x] **Only [`docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md`](file:///c:/Users/nidhi/OneDrive/Desktop/meal_service/meal_service/docs/WAVE_B_DATABASE_IMPLEMENTATION_PLAN.md) was modified (Revision 18).**
- [x] **Migrations #8–#13 (and #14) have NOT been created or applied (only the 7 pre-existing migrations exist in `prisma/migrations`).**
- [x] `prisma/schema.prisma`, migration files, `prisma/seed.ts`, application code, `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `prisma7.config.ts`, `.env`, and database backups were **not** modified or read for secrets.
- [x] Zero PostgreSQL connections or SQL/Prisma migration commands were executed against `meal_service` or `meal_service_restore_test_20261128`, and the backup remained untouched.
- [x] Zero Git commands (`status`, `add`, `commit`, `push`, `diff`, `log`, `remote`) were executed.
- [x] Zero live PostgreSQL validation is claimed; Phase 1.2B has not been started.

**Stopping here after Revision 18 and awaiting your explicit implementation approval (including `DEC-AUTH-REG-01` for Phase 1.2B) before creating or applying Migrations #8–#13 or starting Phase 1.2B.**
