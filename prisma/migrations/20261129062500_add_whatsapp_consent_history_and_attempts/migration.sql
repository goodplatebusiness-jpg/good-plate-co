-- CreateEnum
CREATE TYPE "WhatsAppConsentEventType" AS ENUM ('CONSENT_GRANTED', 'CONSENT_REVOKED', 'CONSENT_REGRANTED');

-- AlterEnum
ALTER TYPE "WhatsAppMessageStatus" ADD VALUE 'CANCELLED';

-- DropIndex
DROP INDEX "WhatsAppConversation_customerRequirementId_phoneNumberId_key";

-- AlterTable
ALTER TABLE "WhatsAppConversation" ADD COLUMN     "attemptNumber" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "consentEventId" TEXT;

-- AlterTable
ALTER TABLE "WhatsAppMessage" ADD COLUMN     "cancellationReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WhatsAppSuppression" ADD COLUMN     "reconsentEventId" TEXT,
ADD COLUMN     "revocationEventId" TEXT;

-- CreateTable
CREATE TABLE "WhatsAppConsentEvent" (
    "id" TEXT NOT NULL,
    "whatsAppConsentId" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "phoneNormalized" TEXT NOT NULL,
    "waId" TEXT NOT NULL,
    "previousStatus" "WhatsAppConsentStatus",
    "newStatus" "WhatsAppConsentStatus" NOT NULL,
    "eventType" "WhatsAppConsentEventType" NOT NULL,
    "consentSource" "WhatsAppConsentSource" NOT NULL,
    "consentTextSnapshot" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "eventTimestamp" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "revocationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppConsentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WhatsAppConsentEvent_whatsAppConsentId_eventTimestamp_idx" ON "WhatsAppConsentEvent"("whatsAppConsentId", "eventTimestamp");

-- CreateIndex
CREATE INDEX "WhatsAppConsentEvent_customerRequirementId_eventTimestamp_idx" ON "WhatsAppConsentEvent"("customerRequirementId", "eventTimestamp");

-- CreateIndex
CREATE INDEX "WhatsAppConsentEvent_waId_eventTimestamp_idx" ON "WhatsAppConsentEvent"("waId", "eventTimestamp");

-- CreateIndex
CREATE INDEX "WhatsAppConsentEvent_eventType_eventTimestamp_idx" ON "WhatsAppConsentEvent"("eventType", "eventTimestamp");

-- CreateIndex
CREATE INDEX "WhatsAppConversation_customerRequirementId_phoneNumberId_idx" ON "WhatsAppConversation"("customerRequirementId", "phoneNumberId");

-- CreateIndex
CREATE INDEX "WhatsAppConversation_consentEventId_idx" ON "WhatsAppConversation"("consentEventId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConversation_customerRequirementId_phoneNumberId_at_key" ON "WhatsAppConversation"("customerRequirementId", "phoneNumberId", "attemptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConversation_consentEventId_phoneNumberId_key" ON "WhatsAppConversation"("consentEventId", "phoneNumberId");

-- CreateIndex
CREATE INDEX "WhatsAppSuppression_revocationEventId_idx" ON "WhatsAppSuppression"("revocationEventId");

-- CreateIndex
CREATE INDEX "WhatsAppSuppression_reconsentEventId_idx" ON "WhatsAppSuppression"("reconsentEventId");

-- AddForeignKey
ALTER TABLE "WhatsAppConsentEvent" ADD CONSTRAINT "WhatsAppConsentEvent_whatsAppConsentId_fkey" FOREIGN KEY ("whatsAppConsentId") REFERENCES "WhatsAppConsent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppConsentEvent" ADD CONSTRAINT "WhatsAppConsentEvent_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppSuppression" ADD CONSTRAINT "WhatsAppSuppression_revocationEventId_fkey" FOREIGN KEY ("revocationEventId") REFERENCES "WhatsAppConsentEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppSuppression" ADD CONSTRAINT "WhatsAppSuppression_reconsentEventId_fkey" FOREIGN KEY ("reconsentEventId") REFERENCES "WhatsAppConsentEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppConversation" ADD CONSTRAINT "WhatsAppConversation_consentEventId_fkey" FOREIGN KEY ("consentEventId") REFERENCES "WhatsAppConsentEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Enforce at most one active conversation attempt per (customerRequirementId, phoneNumberId)
CREATE UNIQUE INDEX "WhatsAppConversation_one_active_per_req_sender_key"
ON "WhatsAppConversation" ("customerRequirementId", "phoneNumberId")
WHERE "isActive" = true;

-- Enforce positive attemptNumber on WhatsAppConversation
ALTER TABLE "WhatsAppConversation"
ADD CONSTRAINT "WhatsAppConversation_attempt_number_positive_chk"
CHECK ("attemptNumber" >= 1);

-- Enforce that OPTED_OUT conversations can never remain active
ALTER TABLE "WhatsAppConversation"
ADD CONSTRAINT "WhatsAppConversation_opted_out_inactive_chk"
CHECK ("flowState" <> 'OPTED_OUT' OR "isActive" = false);
