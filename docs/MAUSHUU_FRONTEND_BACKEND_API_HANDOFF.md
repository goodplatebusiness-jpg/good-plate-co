# Maushuu (Good Plate Co.) — Frontend–Backend API Integration Handoff Document

> **Document Status:** Updated from Current Backend Codebase (Phases 2A–2G, 4A–4G, and Business Email Outbox Complete)  
> **Updated:** 2026-11-29  
> **Target Audience:** Frontend integration teammate building the lead-generation & personalized nutrition web experience  
> **Production Readiness Note:** Automated tests (`88/88` across 12 suites using mocked WhatsApp fetch and mocked SMTP transport against isolated PostgreSQL `meal_service_test`) pass in development. **Real Meta WhatsApp delivery and live SMTP email delivery have NOT been executed or verified against production credentials yet** (`WHATSAPP_ENABLED="false"` and `EMAIL_ENABLED="false"` by default).

---

## 1. Agreed Customer Journey (Anonymous-First, No Login Required)

Our website is a **lead-generation and personalized nutrition service**. **No customer registration or login is required** at any step of this journey.

1. **Visitor opens the website** and loads optional reference data (`GET /api/allergens`, `GET /api/plans`, `GET /api/meals`).
2. **Visitor completes the nutrition questionnaire** (`POST /api/customer-requirements`).
3. **Backend validates & persists** the submission in PostgreSQL (`CustomerRequirement` + `CustomerRequirementAllergy`) and issues an `HttpOnly` `maushuu_req_claim` cookie plus an in-body fallback `claimToken`.
4. **Backend calculates personalized nutrition estimates** (Mifflin-St Jeor BMR, TDEE, daily calories, protein/carbs/fat) for adults aged `18–120`, or returns `UNAVAILABLE_UNDER_18` for ages `2–17` without failing submission.
5. **Visitor reviews personalized nutrition results** (or the under-18 manual-review confirmation).
6. **Visitor expresses interest or non-interest** (`PATCH /api/customer-requirements/[id]/interest` with `"INTERESTED"` or `"NOT_INTERESTED"`).
7. **WhatsApp consent is collected separately and is optional** (`POST /api/customer-requirements/[id]/whatsapp-consent` only when the visitor explicitly checks the opt-in checkbox).
8. **Eligible interested visitors receive the WhatsApp welcome message** automatically once **both** `GRANTED` WhatsApp consent **and** `INTERESTED` status exist (assuming `WHATSAPP_ENABLED="true"` and Meta credentials are configured in production).
9. **Business team receives an internal email notification** once, on the **first successful transition to `INTERESTED`**, independently of WhatsApp consent (assuming `EMAIL_ENABLED="true"` and SMTP is configured in production).

### Explicitly Out of Scope / Not Implemented for Frontend Integration
- **No** customer dashboard, subscriptions creation, checkout, or payment APIs are implemented. Do **not** build checkout or subscription-management flows against non-existent endpoints.
- **No** separate nutrition calculation endpoint (`POST /api/nutrition`) exists — nutrition estimates are calculated and returned inside `POST /api/customer-requirements`.
- **No** anonymous `GET /api/customer-requirements/[id]` endpoint exists — retain the `POST` response (`requirement` + `nutritionEstimate`) in client state / `sessionStorage`.
- **No** passwordless/email/phone verification or customer account conversion flow is required or enabled in the current release (`app/api/auth/*` and `app/api/customer-requirements/link` are internal/pre-work only and must **not** be made a prerequisite in the UI).
- **Backend-only webhook:** `GET` & `POST /api/webhooks/whatsapp` is a **Meta-to-backend endpoint** verified by `X-Hub-Signature-256` HMAC signatures. The frontend must **never** call it.

---

## 2. Frontend-Facing API Inventory

| Method & URL | Auth / Origin | Purpose | Implementation |
|---|---|---|---|
| `POST /api/customer-requirements` | Anonymous (optional `maushuu_session`) | Save questionnaire, compute nutrition, return `submissionId`, `nutritionEstimate`, `claimToken`, set `maushuu_req_claim` | `app/api/customer-requirements/route.ts` |
| `PATCH /api/customer-requirements/[id]/interest` | `maushuu_req_claim` cookie or `claimToken` (or verified owner) + Same-Origin `Origin` | Record `"INTERESTED"` or `"NOT_INTERESTED"`, trigger business lead email on first `"INTERESTED"`, trigger WhatsApp welcome if consented | `app/api/customer-requirements/[id]/interest/route.ts` |
| `POST /api/customer-requirements/[id]/whatsapp-consent` | `maushuu_req_claim` cookie or `claimToken` (or verified owner) + Same-Origin `Origin` | Store explicit WhatsApp opt-in + immutable audit event; send WhatsApp welcome only if already `"INTERESTED"` | `app/api/customer-requirements/[id]/whatsapp-consent/route.ts` |
| `GET /api/allergens` | Public | List seeded master allergens sorted A–Z (`id`, `name`) | `app/api/allergens/route.ts` |
| `GET /api/plans` | Public | List active `VEGETARIAN` meal plans | `app/api/plans/route.ts` |
| `GET /api/meals` | Public | List active `VEGETARIAN` 30-day menu meals (optional `slot` filter) | `app/api/meals/route.ts` |

---

## 3. Endpoint Specifications

> **Global Conventions (`lib/http/responses.ts`):**
> - Every error payload has the exact envelope `{ "error": { "code": string, "message": string, "details"?: { "fieldErrors"?: Record<string, string>, "retryAfterSeconds"?: number } } }`.
> - Questionnaire, interest, and WhatsApp consent endpoints always set `Cache-Control: no-store`.
> - Public catalog endpoints (`GET /api/allergens`, `/api/plans`, `/api/meals`) do not set `Cache-Control: no-store` and are not rate-limited.

---

### 3.1 `POST /api/customer-requirements`

- **Purpose:** Validate and persist a visitor questionnaire submission, run adult nutrition calculation (`18–120`) or mark pediatric under-18 (`2–17`), attach `maushuu_req_claim` cookie, and return `claimToken` + `nutritionEstimate`.
- **Auth:** Anonymous (`credentials: "include"` recommended so `maushuu_req_claim` is saved across all fetches).
- **Headers & Size Cap:**
  - `Content-Type: application/json` (**Required**)
  - `Idempotency-Key` (**Optional, strongly recommended**): **8–128** non-whitespace characters. Reusing a different payload or client IP with the same key returns `409 IDEMPOTENCY_KEY_CONFLICT`.
  - Max request body: **32 KB (`32,768` bytes)** -> `413 PAYLOAD_TOO_LARGE`.
- **Rate Limit:** **15 requests / 15 minutes** per client IP (`requirements` bucket).

#### Request Body Fields (`validateCustomerRequirementInput`)

| Field | Required? | Type | Validation & Normalization Rules |
|---|---|---|---|
| `fullName` | **Yes** | `string` | Trimmed, internal whitespace collapsed; **2–120** characters |
| `phone` | **Yes** | `string` | Max 25 chars. Normalized to `phoneNormalized` (India-first: 10 digits starting `6–9` or `0/+91/91/0091` -> `+91XXXXXXXXXX`; international `+`/`00` + 7–15 non-zero-leading digits -> `+<digits>`). Rejects `--`, `((`, `))`, `()`, mismatched parentheses |
| `age` | **Yes** (unless `dateOfBirth` sent) | `number` or numeric `string` | Integer **2–120** inclusive |
| `dateOfBirth` | **Yes** (unless `age` sent) | `string` (`YYYY-MM-DD`) | Valid UTC calendar date, not in future, derived age **2–120**. If both sent, `|derivedAge - age| <= 1` required and **`dateOfBirth` takes precedence** |
| `gender` | **Yes** | `"MALE"` \| `"FEMALE"` | Case-insensitive trimmed & uppercased |
| `heightCm` | **Yes** | finite `number` or numeric `string` | Rounded to 2 decimals. **Ages 2–17:** `50–250` cm. **Ages 18–120:** `100–250` cm |
| `currentWeightKg` | **Yes** | finite `number` or numeric `string` | Rounded to 2 decimals. **Ages 2–17:** `8–300` kg. **Ages 18–120:** `25–300` kg |
| `fitnessGoal` | **Yes** | `"FAT_LOSS"` \| `"MUSCLE_GAIN"` \| `"MAINTENANCE"` \| `"ENDURANCE"` \| `"GENERAL_WELLNESS"` | Case-insensitive |
| `activityLevel` | **Yes** | `"SEDENTARY"` \| `"LIGHTLY_ACTIVE"` \| `"MODERATELY_ACTIVE"` \| `"VERY_ACTIVE"` \| `"EXTRA_ACTIVE"` | Case-insensitive |
| `dietaryPreference` | **Yes** | `"VEGETARIAN"` \| `"EGGETARIAN"` \| `"NON_VEGETARIAN"` \| `"VEGAN"` \| `"JAIN"` \| `"NO_PREFERENCE"` | Case-insensitive |
| `consentAccepted` | **Yes** | `boolean` | **Must be strict boolean `true`** (`"true"` / `1` / `false` fail with `400 VALIDATION_ERROR`) |
| `email` | Optional | `string \| null` | Trimmed, lowercased, max 254 chars, valid email regex (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`) |
| `workoutFrequency` | Optional | `"NONE"` \| `"DAYS_1_2"` \| `"DAYS_3_4"` \| `"DAYS_5_6"` \| `"DAILY"` \| `null` | Case-insensitive |
| `workoutType` | Optional | `"NONE"` \| `"STRENGTH_TRAINING"` \| `"CARDIO"` \| `"YOGA_PILATES"` \| `"MIXED"` \| `"SPORTS"` \| `"WALKING"` \| `"HIIT"` \| `"OTHER"` \| `null` | Case-insensitive |
| `allergies` | Optional | Array (max **30** items) | Each item requires `allergenId` (UUID from `GET /api/allergens`) and/or `name` (`string <= 100` chars). Optional `severity` (`"MILD" \| "MODERATE" \| "SEVERE"`) & `notes` (`string <= 300`). Deduplicated |
| `additionalNotes` | Optional | `string \| null` | Trimmed, max **2,000** chars |
| `website` | **Honeypot — keep empty/unset** | `string` | If non-empty -> `400 SPAM_DETECTED` |
| `targetWeight`, `targetWeightKg`, `target_weight`, `target_weight_kg` | **Forbidden** | — | Explicitly rejected (`400 VALIDATION_ERROR`) |

#### Success Response (`201 Created`, or `200 OK` with `"duplicate": true`)
- **Cookies set:** `maushuu_req_claim=<submissionId>.<64-hex-claimToken>; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax` (+ `Secure` in production) when `rawClaimToken` is issued/recovered.
- **Note on `claimToken` omission:** `claimToken` is returned on initial creation (`201`), concurrent in-flight retry, and dropped-response `Idempotency-Key` recovery (without matching cookie while `interestStatus === "PENDING"`, max 3 recoveries). It is **omitted** on sequential replays that already send a valid `maushuu_req_claim` cookie or on 60-second duplicate hits without `Idempotency-Key`.

```json
{
  "submissionId": "7d9c2a1b-4c6e-4f8a-9b0d-1234567890ab",
  "requirement": {
    "id": "7d9c2a1b-4c6e-4f8a-9b0d-1234567890ab",
    "userId": null,
    "fullName": "Priya Deshmukh",
    "email": "priya@example.com",
    "phone": "+91 9820112233",
    "phoneNormalized": "+919820112233",
    "age": 30,
    "dateOfBirth": null,
    "gender": "FEMALE",
    "heightCm": 164,
    "currentWeightKg": 62,
    "fitnessGoal": "FAT_LOSS",
    "activityLevel": "MODERATELY_ACTIVE",
    "workoutFrequency": "DAYS_3_4",
    "workoutType": "YOGA_PILATES",
    "dietaryPreference": "VEGETARIAN",
    "allergies": [
      {
        "id": "11111111-1111-4111-8111-111111111111",
        "allergenId": "22222222-2222-4222-8222-222222222222",
        "name": "Peanuts",
        "severity": "SEVERE",
        "notes": "Strictly no peanuts"
      }
    ],
    "additionalNotes": "Prefer lighter dinner portions on weekdays.",
    "nutritionEstimate": {
      "calculationStatus": "CALCULATED",
      "unavailableReason": null,
      "bmrCalculationMethod": "MIFFLIN_ST_JEOR",
      "macroFormulaVersion": "MAUSHUU_MACRO_V1",
      "estimatedBmr": 1334,
      "estimatedTdee": 2068,
      "estimatedDailyCalories": 1758,
      "estimatedProteinGrams": 118,
      "estimatedCarbsGrams": 211,
      "estimatedFatGrams": 49,
      "macroCalories": {
        "protein": 472,
        "carbs": 844,
        "fat": 441,
        "total": 1757
      },
      "isMedicalPrescription": false,
      "disclaimer": "These calorie and macronutrient values are automated general wellness estimates (Mifflin-St Jeor) for informational use only and are not medical advice or a clinical prescription."
    },
    "interestStatus": "PENDING",
    "interestedAt": null,
    "consentAcceptedAt": "2026-11-29T10:00:00.000Z",
    "linkedAt": null,
    "createdAt": "2026-11-29T10:00:00.000Z",
    "updatedAt": "2026-11-29T10:00:00.000Z"
  },
  "nutritionEstimate": {
    "calculationStatus": "CALCULATED",
    "unavailableReason": null,
    "method": "MIFFLIN_ST_JEOR",
    "bmrCalculationMethod": "MIFFLIN_ST_JEOR",
    "macroFormulaVersion": "MAUSHUU_MACRO_V1",
    "ageUsed": 30,
    "activityMultiplier": 1.55,
    "estimatedBmr": 1334,
    "estimatedTdee": 2068,
    "estimatedDailyCalories": 1758,
    "estimatedProteinGrams": 118,
    "estimatedCarbsGrams": 211,
    "estimatedFatGrams": 49,
    "macroCalories": {
      "protein": 472,
      "carbs": 844,
      "fat": 441,
      "total": 1757
    },
    "isMedicalPrescription": false,
    "disclaimer": "These calorie and macronutrient values are automated general wellness estimates (Mifflin-St Jeor) for informational use only and are not medical advice or a clinical prescription."
  },
  "claimToken": "a3f1...64-hex-characters...",
  "nextStep": "REVIEW_NUTRITION_AND_INTEREST"
}
```

- **Possible Errors:** `400 VALIDATION_ERROR`, `400 INVALID_ALLERGEN`, `400 INVALID_JSON` / `INVALID_BODY`, `400 SPAM_DETECTED`, `409 IDEMPOTENCY_KEY_CONFLICT`, `413 PAYLOAD_TOO_LARGE`, `429 RATE_LIMIT_EXCEEDED` (with `Retry-After` header), `500 INTERNAL_SERVER_ERROR`.

---

### 3.2 `PATCH /api/customer-requirements/[id]/interest`

- **Purpose:** Record or toggle visitor interest (`"INTERESTED"` or `"NOT_INTERESTED"`). On first `"INTERESTED"`, triggers business lead notification email (non-blocking) and, if WhatsApp consent is already `"GRANTED"`, triggers WhatsApp welcome dispatch.
- **Auth & Security:** Authorized via `maushuu_req_claim` cookie OR body `claimToken` (verified in constant time with `crypto.timingSafeEqual`). Rejects cross-origin `Origin` headers (`403 INVALID_ORIGIN`). Note: authenticated staff sessions receive `403 STAFF_INTEREST_FORBIDDEN` and unverified customer sessions receive `403 UNVERIFIED_CUSTOMER_ACCOUNT`, so **anonymous visitors should have no active staff/unverified session cookie when calling this route**.
- **Headers & Size Cap:** `Content-Type: application/json`, same-origin `Origin`, max body **4 KB (`4,096` bytes)**.
- **Rate Limit:** **20 requests / 15 minutes** per client IP (`requirementInterest` bucket).

#### Request Body
```json
{
  "interestStatus": "INTERESTED",
  "claimToken": "optional-64-hex-token-fallback"
}
```
- `interestStatus` (**Required**): `"INTERESTED"` | `"NOT_INTERESTED"` (case-insensitive; `"PENDING"` is rejected with `400 VALIDATION_ERROR`).
- `claimToken` (**Optional**): 32–128 hex string fallback when `maushuu_req_claim` cookie is absent.

#### Success Response (`200 OK`, `Cache-Control: no-store`)
```json
{
  "success": true,
  "requirementId": "7d9c2a1b-4c6e-4f8a-9b0d-1234567890ab",
  "interestStatus": "INTERESTED",
  "interestedAt": "2026-11-29T10:02:10.000Z"
}
```
- If `interestStatus` is `"NOT_INTERESTED"`, `"interestedAt": null` and `whatsappDispatch` is omitted.
- If `"INTERESTED"` and valid `GRANTED` WhatsApp consent already exists, `"whatsappDispatch"` is included:
```json
{
  "success": true,
  "requirementId": "7d9c2a1b-4c6e-4f8a-9b0d-1234567890ab",
  "interestStatus": "INTERESTED",
  "interestedAt": "2026-11-29T10:02:10.000Z",
  "whatsappDispatch": {
    "status": "DISPATCHED",
    "conversationId": "conv-uuid",
    "attemptNumber": 1,
    "messageId": "msg-uuid",
    "deliveryOutcomeUncertain": false
  }
}
```
- **Possible Errors:** `400 VALIDATION_ERROR` (invalid UUID `id`, missing/invalid `interestStatus`, bad `claimToken`), `400 INVALID_JSON` / `INVALID_BODY`, `401 MISSING_REQUIREMENT_CLAIM`, `403 INVALID_ORIGIN`, `403 INVALID_REQUIREMENT_CLAIM` (uniform `403` for nonexistent UUID or mismatched token), `403 STAFF_INTEREST_FORBIDDEN` / `UNVERIFIED_CUSTOMER_ACCOUNT` / `ACCOUNT_NOT_ACTIVE`, `413 PAYLOAD_TOO_LARGE`, `429 RATE_LIMIT_EXCEEDED` (with `Retry-After`), `500 INTERNAL_SERVER_ERROR`.

---

### 3.3 `POST /api/customer-requirements/[id]/whatsapp-consent`

- **Purpose:** Persist explicit optional WhatsApp opt-in (`WhatsAppConsent` + immutable `WhatsAppConsentEvent` audit log) separately from questionnaire consent. Dispatches the WhatsApp welcome template **only if `interestStatus` is already `"INTERESTED"`**; otherwise returns `dispatch.status = "DEFERRED_AWAITING_INTEREST"`.
- **Auth & Security:** `maushuu_req_claim` cookie or body `claimToken`, same-origin `Origin` enforced (`403 INVALID_ORIGIN`). Max body **4 KB (`4,096` bytes)**.
- **Rate Limit:** **10 requests / 15 minutes** per client IP (`whatsappConsent` bucket).

#### Request Body
```json
{
  "whatsappConsentAccepted": true,
  "consentSource": "WEB_RESULTS_PAGE",
  "reconsent": false,
  "claimToken": "optional-64-hex-token-fallback"
}
```
- `whatsappConsentAccepted` (**Required**): Must be strict boolean `true` (`false` or `"true"` rejected with `400 VALIDATION_ERROR`). Never call this endpoint if the checkbox is unchecked.
- `consentSource` (**Optional**, default `"WEB_RESULTS_PAGE"`): `"WEB_RESULTS_PAGE"` | `"WEB_POST_INTEREST_FORM"`.
- `reconsent` (**Optional**, default `false`): Boolean; set `true` only when an opted-out user explicitly opts back in via the website (`409 WHATSAPP_RECIPIENT_SUPPRESSED` otherwise).
- `claimToken` (**Optional**): 32–128 hex string fallback.

#### Success Response (`201 Created` on new grant/re-grant, or `200 OK` on idempotent replay; `Cache-Control: no-store`)
```json
{
  "success": true,
  "requirementId": "7d9c2a1b-4c6e-4f8a-9b0d-1234567890ab",
  "duplicate": false,
  "consent": {
    "status": "GRANTED",
    "consentedAt": "2026-11-29T10:01:00.000Z",
    "consentSource": "WEB_RESULTS_PAGE",
    "policyVersion": "whatsapp_contact_v1"
  },
  "dispatch": {
    "status": "DEFERRED_AWAITING_INTEREST",
    "conversationId": null,
    "attemptNumber": null,
    "messageId": null,
    "deliveryOutcomeUncertain": false
  }
}
```
- **Possible Errors:** `400 VALIDATION_ERROR`, `400 INVALID_JSON` / `INVALID_BODY`, `401 MISSING_REQUIREMENT_CLAIM`, `403 INVALID_ORIGIN`, `403 INVALID_REQUIREMENT_CLAIM`, `403 STAFF_CONSENT_FORBIDDEN` / `UNVERIFIED_CUSTOMER_ACCOUNT` / `ACCOUNT_NOT_ACTIVE`, `409 WHATSAPP_RECIPIENT_SUPPRESSED`, `413 PAYLOAD_TOO_LARGE`, `429 RATE_LIMIT_EXCEEDED` (with `Retry-After`), `500 WHATSAPP_CONFIGURATION_ERROR` / `INTERNAL_SERVER_ERROR`.

---

### 3.4 `GET /api/allergens`

- **Purpose:** Populate allergen multi-select choices in the questionnaire.
- **Auth:** Public. **Params:** None.
- **Success Response (`200 OK`):**
  ```json
  {
    "allergens": [
      { "id": "uuid", "name": "Dairy" },
      { "id": "uuid", "name": "Peanuts" }
    ]
  }
  ```
- **Errors:** `500 INTERNAL_SERVER_ERROR`.

---

### 3.5 `GET /api/plans`

- **Purpose:** List active vegetarian meal plans sorted by `durationDays ASC`.
- **Auth:** Public.
- **Query Params:** Optional `category` (`"VEGETARIAN"` only; `"NON_VEGETARIAN"` -> `400 CATEGORY_UNAVAILABLE`; anything else -> `400 INVALID_CATEGORY`).
- **Success Response (`200 OK`):**
  ```json
  {
    "availableCategories": ["VEGETARIAN"],
    "plans": [
      {
        "id": "uuid",
        "name": "7-Day Vegetarian Trial Plan",
        "description": "...",
        "category": "VEGETARIAN",
        "price": "2100.00",
        "durationDays": 7,
        "availableVegetarianMealsCount": 120,
        "createdAt": "2026-11-28T10:00:00.000Z",
        "updatedAt": "2026-11-28T10:00:00.000Z"
      }
    ]
  }
  ```
- **Errors:** `400 CATEGORY_UNAVAILABLE`, `400 INVALID_CATEGORY`, `500 INTERNAL_SERVER_ERROR`.

---

### 3.6 `GET /api/meals`

- **Purpose:** List active `VEGETARIAN` 30-day menu meals sorted by `name ASC`.
- **Auth:** Public.
- **Query Params:** Optional `category` (`"VEGETARIAN"` only), optional `slot` (`"BREAKFAST" | "LUNCH" | "SNACK" | "DINNER"`).
- **Success Response (`200 OK`):**
  ```json
  {
    "availableCategories": ["VEGETARIAN"],
    "total": 120,
    "meals": [
      {
        "id": "uuid",
        "name": "Moong Dal Chilla with Mint Chutney",
        "description": "...",
        "category": "VEGETARIAN",
        "calories": 320,
        "protein": 16,
        "carbs": null,
        "fat": null,
        "categories": ["VEGETARIAN", "BREAKFAST"]
      }
    ]
  }
  ```
  *(Note: `description`, `calories`, `protein`, `carbs`, and `fat` are nullable in schema; seeded vegetarian meals populate `calories` and `protein` while `carbs` and `fat` may be `null`.)*
- **Errors:** `400 CATEGORY_UNAVAILABLE`, `400 INVALID_CATEGORY`, `400 INVALID_SLOT`, `500 INTERNAL_SERVER_ERROR`.

---

## 4. Nutrition Response & Under-18 Behavior (`lib/services/nutrition-calculator.ts`)

Both `requirement.nutritionEstimate` and top-level `nutritionEstimate` use the following fields and exact units:

| Field | Type | Adult (`18–120`) | Under-18 (`2–17`) |
|---|---|---|---|
| `calculationStatus` | `"CALCULATED" \| "UNAVAILABLE_UNDER_18"` | `"CALCULATED"` | `"UNAVAILABLE_UNDER_18"` |
| `unavailableReason` | `string \| null` | `null` | Exact explanation string stating adult Mifflin-St Jeor is not generated for under 18 and questionnaire is saved for manual team review |
| `bmrCalculationMethod` | `string \| null` | `"MIFFLIN_ST_JEOR"` | `null` |
| `macroFormulaVersion` | `string \| null` | `"MAUSHUU_MACRO_V1"` | `null` |
| `estimatedBmr` | `number \| null` | Integer **kcal/day** | `null` |
| `estimatedTdee` | `number \| null` | Integer **kcal/day** | `null` |
| `estimatedDailyCalories` | `number \| null` | Integer **kcal/day** | `null` |
| `estimatedProteinGrams` | `number \| null` | Integer **g/day** | `null` |
| `estimatedCarbsGrams` | `number \| null` | Integer **g/day** | `null` |
| `estimatedFatGrams` | `number \| null` | Integer **g/day** | `null` |
| `macroCalories` | `{ protein, carbs, fat, total } \| null` | Integer **kcal/day** (`4`/`4`/`9` kcal/g) | `null` |
| `isMedicalPrescription` | `false` | `false` | `false` |
| `disclaimer` | `string` | General wellness informational disclaimer | Pediatric dietitian/pediatrician disclaimer |

*(Top-level `nutritionEstimate` also includes `method`, `ageUsed`, and `activityMultiplier`.)*

### Frontend Rules for Nutrition Rendering
- Always check `nutritionEstimate.calculationStatus === "CALCULATED"` before displaying calorie or macro cards.
- For `"UNAVAILABLE_UNDER_18"`, hide calorie/macro numbers completely, display `unavailableReason` + `disclaimer`, confirm the questionnaire is saved, and still allow the interest + optional WhatsApp consent steps. **Never convert `null` to `0`.**

---

## 5. WhatsApp Integration Reference (Implemented & Tested with Mocked Fetch)

### 5.1 Exact Consent Wording & Input
Must be presented as an **unchecked-by-default optional checkbox** with this exact wording from `lib/validation/whatsapp-consent.ts`:
> `"I agree to receive WhatsApp messages from Maushuu regarding my meal service enquiry. I understand that I can withdraw my consent at any time."`

- `consentSource`: `"WEB_RESULTS_PAGE"` (default) or `"WEB_POST_INTEREST_FORM"`.
- Welcome template is dispatched **only once both** `WhatsAppConsent.status === "GRANTED"` (and not suppressed) **and** `CustomerRequirement.interestStatus === "INTERESTED"` exist, regardless of which order the visitor completes them.

### 5.2 All `dispatch.status` / `whatsappDispatch.status` Values & Recommended UI Copy

| Status | Meaning | Recommended Frontend UI Message |
|---|---|---|
| `"DEFERRED_AWAITING_INTEREST"` | Consent saved while `interestStatus` is `PENDING`/`NOT_INTERESTED`; no WhatsApp message sent yet | Show confirmation that WhatsApp preference is saved; invite visitor to click **I am Interested** to proceed |
| `"DISPATCHED"` | Welcome template accepted by Meta Cloud API (`ACCEPTED`) | "WhatsApp consent recorded and welcome message initiated to your phone number." |
| `"ALREADY_SENT"` | Welcome conversation/message already exists for this requirement | "Your WhatsApp enquiry conversation is already active." |
| `"IN_PROGRESS"` | Welcome send already queued concurrently | "Your WhatsApp welcome message is currently being sent." |
| `"BLOCKED_SUPPRESSED"` | Phone number previously sent `STOP`; explicit `reconsent: true` required | Inform user this number is currently unsubscribed and ask for explicit re-consent confirmation if they wish to opt back in |
| `"DISABLED"` | Backend `WHATSAPP_ENABLED="false"` (dev / Meta setup pending) | Still show enquiry saved! Display e.g. "Enquiry saved; WhatsApp messaging is currently disabled in this environment." |
| `"FAILED"` | Meta rejected the send (transient error scheduled for retry, or permanent failure) | Never block the enquiry! "Your enquiry is saved. We couldn't start WhatsApp automatically right now; our team can still reach you." |
| `"UNCERTAIN_TIMEOUT"` | Meta request timed out or network dropped (`deliveryOutcomeUncertain: true`); recovery waits passively rather than blindly duplicating | "Your enquiry is saved. Please check your WhatsApp shortly; our team will follow up if needed." |

### 5.3 Backend WhatsApp Conversation State Machine (Reference Only)
Handled exclusively by backend + Meta webhook (`GET`/`POST /api/webhooks/whatsapp` — **not called by frontend**):
1. Welcome template presents buttons: `"Yes, set a time"` (`payload: "MAUSHUU_PREF_TIME_YES"`) and `"No, anytime is fine"` (`payload: "MAUSHUU_PREF_TIME_NO"`).
2. **`YES`:** Moves to `AWAITING_PREFERRED_TIME_TEXT` and asks for preferred date/time.
   - Replies `<= 1000` characters save `preferredContactTimeText`, move to `COMPLETED_WITH_TIME`, set `automationStoppedAt`, and send the final thank-you message.
   - Replies `> 1000` characters are not saved/truncated and prompt the customer to send a shorter reply (`<= 1000` chars).
3. **`NO`:** Records `ANYTIME`, moves to `COMPLETED_ANYTIME`, sets `automationStoppedAt`, and sends the final thank-you message.
4. **After Final Thank-You (`MANUAL_HANDOFF`):** Any subsequent normal message moves the conversation to `MANUAL_HANDOFF`, saves the inbound message for Maushuu's team, and sends **zero automated replies**.
5. **`STOP` / Opt-Out Keywords:** Exact message match (`STOP`, `STOPALL`, `UNSUBSCRIBE`, `CANCEL`, `END`, `QUIT`, `OPT OUT`, `OPT-OUT`, `OPTOUT`, case-insensitive) from **any** state immediately revokes consent, creates active `WhatsAppSuppression`, cancels pending retries, sets `OPTED_OUT` + `isActive = false`, and attempts a single non-retried confirmation message. Re-consent requires a new website submission with `reconsent: true`.

---

## 6. Business Email Notification (`lib/email/` & `scripts/business-email-worker.ts`)

- **Trigger:** Runs inside `PATCH /api/customer-requirements/[id]/interest` strictly on `"INTERESTED"` updates.
  - **No** email on `POST /api/customer-requirements` alone.
  - **No** email on `"NOT_INTERESTED"`.
  - **No** email on `POST .../whatsapp-consent` alone.
  - Works **independently** of WhatsApp consent (visitors who decline WhatsApp still generate a business lead email when they click `"INTERESTED"`).
- **Non-Blocking Guarantee:** Email failure or invalid/disabled email config **never** fails or slows down `200 OK` on `PATCH .../interest`.
- **Duplicate Prevention & Outbox:** Reuses `Notification` (`type = "BUSINESS_LEAD_EMAIL"`, `channel = "EMAIL"`, `status = "PENDING" | "SENT" | "FAILED"`). A deterministic RFC-4122 UUIDv5 primary key (`Notification_pkey`) derived from `("BUSINESS_LEAD_EMAIL", requirementId)` + PostgreSQL advisory lock enforces at most **one** notification per requirement even under concurrent or repeated `INTERESTED` clicks.
- **Retry Worker:** `node scripts/business-email-worker.ts --once` safely retries transient `FAILED` (e.g. SMTP `421`/`429`/`ECONNREFUSED`, max 3 attempts) and unstarted `PENDING` rows, while blocking auto-retry on uncertain timeouts (`ETIMEDOUT`) or mid-flight crashes (`INTERRUPTED_IN_FLIGHT`).
- **Configuration Status:** Disabled by default (`EMAIL_ENABLED="false"`). Required when enabled: `EMAIL_ENABLED`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `BUSINESS_NOTIFICATION_TO` (optional `SMTP_SECURE`, `EMAIL_SMTP_TIMEOUT_MS`). **Note:** Current HTML/text email body uses placeholder copy pending business-owner approval.

---

## 7. Frontend Integration Instructions & Code Examples

### Important Client Rules
1. **Always pass `credentials: "include"`** on `POST /api/customer-requirements`, `PATCH .../interest`, and `POST .../whatsapp-consent` so `HttpOnly` `maushuu_req_claim` travels automatically.
2. **Retain `submissionId` and `claimToken` in memory / `sessionStorage`** (fallback if third-party/cookie restrictions strip cookies). Never overwrite a saved `claimToken` with `undefined` when a duplicate `200` response omits `claimToken`. Never store `claimToken` in URLs or `localStorage`.
3. **Send a fresh `Idempotency-Key` header** (UUID v4) on `POST /api/customer-requirements`. Reuse the **same** key only when retrying the exact same payload after a network error; regenerate it whenever the user edits any form field.
4. **Handle `429 RATE_LIMIT_EXCEEDED`** by reading `Retry-After` (seconds) or `error.details.retryAfterSeconds` and disabling resubmission briefly with a friendly message.

```ts
// 1. Submit questionnaire (anonymous)
const idempotencyKey = crypto.randomUUID();
const createRes = await fetch("/api/customer-requirements", {
  method: "POST",
  credentials: "include",
  headers: {
    "Content-Type": "application/json",
    "Idempotency-Key": idempotencyKey,
  },
  body: JSON.stringify(formPayload), // Ensure consentAccepted === true (boolean) and no targetWeight fields
});
const createData = await createRes.json();
if (!createRes.ok) {
  // Handle 400 details.fieldErrors, 409 IDEMPOTENCY_KEY_CONFLICT, 429 Retry-After, etc.
  throw createData.error;
}
const submissionId: string = createData.submissionId;
let retainedClaimToken: string | undefined = createData.claimToken;
if (retainedClaimToken) {
  sessionStorage.setItem(`req_claim_${submissionId}`, retainedClaimToken);
}

// 2. Optional WhatsApp consent (ONLY if visitor checked the optional WhatsApp checkbox)
if (whatsappCheckboxChecked) {
  const claim = retainedClaimToken ?? sessionStorage.getItem(`req_claim_${submissionId}`) ?? undefined;
  const consentRes = await fetch(`/api/customer-requirements/${submissionId}/whatsapp-consent`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      whatsappConsentAccepted: true,
      consentSource: "WEB_RESULTS_PAGE",
      reconsent: false,
      ...(claim ? { claimToken: claim } : {}),
    }),
  });
  const consentData = await consentRes.json();
  // Note: If 409 WHATSAPP_RECIPIENT_SUPPRESSED, prompt user to confirm re-opt-in and retry with reconsent: true
}

// 3. Express interest ("INTERESTED" or "NOT_INTERESTED")
const claim = retainedClaimToken ?? sessionStorage.getItem(`req_claim_${submissionId}`) ?? undefined;
const interestRes = await fetch(`/api/customer-requirements/${submissionId}/interest`, {
  method: "PATCH",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    interestStatus: "INTERESTED",
    ...(claim ? { claimToken: claim } : {}),
  }),
});
const interestData = await interestRes.json();
// Render confirmation regardless of interestData.whatsappDispatch?.status
```

---

## 8. Security, Deployment & Pending Production Configuration

- **Same-Origin / Proxy Requirement:** Zero CORS headers exist in `next.config.ts` or any route handler. `PATCH .../interest` and `POST .../whatsapp-consent` enforce `isAllowedOrigin(request)` (`403 INVALID_ORIGIN` on mismatched `Origin` host). Serve frontend and API from the **same domain/origin** (or configure a reverse proxy forwarding matching host headers).
- **`HttpOnly` Cookies:** `maushuu_req_claim` (`Max-Age=604800`, `SameSite=Lax`, `Path=/`, `Secure` when `NODE_ENV=production`) cannot be read via `document.cookie`.
- **Body Size Caps:** `32 KB` on questionnaire submit; `4 KB` on `/interest` and `/whatsapp-consent`.
- **Anti-Spam & Rate Limits (per-process sliding 15-min window):**
  - `POST /api/customer-requirements`: `15 / 15 min` (+ honeypot `website` -> `400 SPAM_DETECTED`)
  - `PATCH /interest`: `20 / 15 min`
  - `POST /whatsapp-consent`: `10 / 15 min`
  - Set `TRUST_PROXY="true"` and exact `TRUST_PROXY_HOPS` behind Nginx/Cloudflare/ALB; otherwise all traffic shares `"local"`. Single-node in-memory rate limits & idempotency stores require Redis before multi-instance autoscaling.
- **Environment Variables Checklist (Production Pending):**
  - **Core:** `DATABASE_URL`, `NODE_ENV="production"`, `TRUST_PROXY`, `TRUST_PROXY_HOPS`.
  - **WhatsApp (currently `WHATSAPP_ENABLED="false"` in dev):** `WHATSAPP_ENABLED`, `WHATSAPP_API_VERSION`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_WELCOME_TEMPLATE_NAME`, `WHATSAPP_WELCOME_TEMPLATE_LANG`, `WHATSAPP_CONSENT_POLICY_VERSION` (optional: `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_SENDER_DISPLAY_NUMBER`, `WHATSAPP_API_TIMEOUT_MS`).
  - **Business Email (currently `EMAIL_ENABLED="false"` in dev):** `EMAIL_ENABLED`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `BUSINESS_NOTIFICATION_TO` (optional: `SMTP_SECURE`, `EMAIL_SMTP_TIMEOUT_MS`).
  - **Pending External Production Actions (Not Complete):** Apply all 14 Prisma migrations to production DB, provision HTTPS domain, verify Meta Business Manager & billing, approve welcome template on production WABA, register dedicated business WhatsApp sender, subscribe `https://<domain>/api/webhooks/whatsapp`, configure real SMTP credentials, approve final business email copy, and schedule `scripts/whatsapp-recovery-worker.ts --once` & `scripts/business-email-worker.ts --once`.

