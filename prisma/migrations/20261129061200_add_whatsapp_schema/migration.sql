-- CreateEnum
CREATE TYPE "WhatsAppConsentStatus" AS ENUM ('GRANTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "WhatsAppConsentSource" AS ENUM ('WEB_POST_INTEREST_FORM', 'WEB_RESULTS_PAGE', 'WHATSAPP_STOP_KEYWORD', 'ADMIN_MANUAL');

-- CreateEnum
CREATE TYPE "WhatsAppFlowState" AS ENUM ('WELCOME_PENDING', 'AWAITING_TIME_PREFERENCE_CHOICE', 'AWAITING_PREFERRED_TIME_TEXT', 'COMPLETED_WITH_TIME', 'COMPLETED_ANYTIME', 'MANUAL_HANDOFF', 'OPTED_OUT', 'FAILED');

-- CreateEnum
CREATE TYPE "WhatsAppTimePreferenceChoice" AS ENUM ('HAS_PREFERRED_TIME', 'ANYTIME');

-- CreateEnum
CREATE TYPE "WhatsAppMessageDirection" AS ENUM ('OUTBOUND', 'INBOUND');

-- CreateEnum
CREATE TYPE "WhatsAppMessageType" AS ENUM ('TEMPLATE', 'INTERACTIVE_BUTTON', 'BUTTON_REPLY', 'INTERACTIVE_REPLY', 'TEXT', 'MEDIA', 'UNSUPPORTED');

-- CreateEnum
CREATE TYPE "WhatsAppMessageStatus" AS ENUM ('QUEUED', 'ACCEPTED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'RECEIVED');

-- CreateEnum
CREATE TYPE "WhatsAppWebhookEventType" AS ENUM ('INBOUND_MESSAGE', 'MESSAGE_STATUS', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "WhatsAppWebhookProcessingStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'PROCESSED', 'IGNORED', 'FAILED');

-- CreateTable
CREATE TABLE "WhatsAppConsent" (
    "id" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "phoneNormalized" TEXT NOT NULL,
    "waId" TEXT NOT NULL,
    "status" "WhatsAppConsentStatus" NOT NULL DEFAULT 'GRANTED',
    "consentedAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "consentSource" "WhatsAppConsentSource" NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "consentTextSnapshot" TEXT NOT NULL,
    "revocationSource" "WhatsAppConsentSource",
    "revocationReason" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppSuppression" (
    "id" TEXT NOT NULL,
    "waId" TEXT NOT NULL,
    "phoneNormalized" TEXT NOT NULL,
    "suppressedAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "sourceConversationId" TEXT,
    "reconsentedAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppSuppression_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppConversation" (
    "id" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "userId" TEXT,
    "phoneNumberId" TEXT NOT NULL,
    "waId" TEXT NOT NULL,
    "flowState" "WhatsAppFlowState" NOT NULL DEFAULT 'WELCOME_PENDING',
    "nudgeCount" INTEGER NOT NULL DEFAULT 0,
    "preferredTimeChoice" "WhatsAppTimePreferenceChoice",
    "preferredContactTimeText" TEXT,
    "preferredTimeRespondedAt" TIMESTAMP(3),
    "finalThankYouSentAt" TIMESTAMP(3),
    "automationStoppedAt" TIMESTAMP(3),
    "customerWindowExpiresAt" TIMESTAMP(3),
    "lastInboundAt" TIMESTAMP(3),
    "lastOutboundAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "direction" "WhatsAppMessageDirection" NOT NULL,
    "messageType" "WhatsAppMessageType" NOT NULL,
    "metaMessageId" TEXT,
    "replyToMetaMessageId" TEXT,
    "idempotencyKey" TEXT,
    "senderPhoneNumberId" TEXT NOT NULL,
    "recipientWaId" TEXT NOT NULL,
    "templateName" TEXT,
    "templateLanguage" TEXT,
    "interactiveReplyId" TEXT,
    "interactiveReplyTitle" TEXT,
    "bodyText" TEXT,
    "metadataJson" JSONB,
    "deliveryStatus" "WhatsAppMessageStatus" NOT NULL DEFAULT 'QUEUED',
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "metaTimestamp" TIMESTAMP(3),
    "metaErrorCode" INTEGER,
    "metaErrorTitle" TEXT,
    "metaErrorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "nextRetryAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppWebhookEvent" (
    "id" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "eventType" "WhatsAppWebhookEventType" NOT NULL,
    "phoneNumberId" TEXT,
    "metaMessageId" TEXT,
    "waId" TEXT,
    "processingStatus" "WhatsAppWebhookProcessingStatus" NOT NULL DEFAULT 'RECEIVED',
    "payload" JSONB,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "WhatsAppWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConsent_customerRequirementId_key" ON "WhatsAppConsent"("customerRequirementId");

-- CreateIndex
CREATE INDEX "WhatsAppConsent_waId_status_idx" ON "WhatsAppConsent"("waId", "status");

-- CreateIndex
CREATE INDEX "WhatsAppConsent_status_consentedAt_idx" ON "WhatsAppConsent"("status", "consentedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppSuppression_waId_key" ON "WhatsAppSuppression"("waId");

-- CreateIndex
CREATE INDEX "WhatsAppSuppression_isActive_idx" ON "WhatsAppSuppression"("isActive");

-- CreateIndex
CREATE INDEX "WhatsAppSuppression_sourceConversationId_idx" ON "WhatsAppSuppression"("sourceConversationId");

-- CreateIndex
CREATE INDEX "WhatsAppConversation_customerRequirementId_idx" ON "WhatsAppConversation"("customerRequirementId");

-- CreateIndex
CREATE INDEX "WhatsAppConversation_userId_idx" ON "WhatsAppConversation"("userId");

-- CreateIndex
CREATE INDEX "WhatsAppConversation_phoneNumberId_waId_idx" ON "WhatsAppConversation"("phoneNumberId", "waId");

-- CreateIndex
CREATE INDEX "WhatsAppConversation_flowState_updatedAt_idx" ON "WhatsAppConversation"("flowState", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConversation_customerRequirementId_phoneNumberId_key" ON "WhatsAppConversation"("customerRequirementId", "phoneNumberId");

-- Enforce at most one active conversation per Meta sender phoneNumberId + customer waId
CREATE UNIQUE INDEX "WhatsAppConversation_one_active_per_sender_waid_key"
ON "WhatsAppConversation" ("phoneNumberId", "waId")
WHERE "isActive" = true;

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppMessage_metaMessageId_key" ON "WhatsAppMessage"("metaMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppMessage_idempotencyKey_key" ON "WhatsAppMessage"("idempotencyKey");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_conversationId_createdAt_idx" ON "WhatsAppMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_customerRequirementId_createdAt_idx" ON "WhatsAppMessage"("customerRequirementId", "createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_deliveryStatus_nextRetryAt_idx" ON "WhatsAppMessage"("deliveryStatus", "nextRetryAt");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_replyToMetaMessageId_idx" ON "WhatsAppMessage"("replyToMetaMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppWebhookEvent_dedupeKey_key" ON "WhatsAppWebhookEvent"("dedupeKey");

-- CreateIndex
CREATE INDEX "WhatsAppWebhookEvent_processingStatus_nextRetryAt_idx" ON "WhatsAppWebhookEvent"("processingStatus", "nextRetryAt");

-- CreateIndex
CREATE INDEX "WhatsAppWebhookEvent_metaMessageId_idx" ON "WhatsAppWebhookEvent"("metaMessageId");

-- CreateIndex
CREATE INDEX "WhatsAppWebhookEvent_receivedAt_idx" ON "WhatsAppWebhookEvent"("receivedAt");

-- CreateIndex
CREATE INDEX "WhatsAppWebhookEvent_phoneNumberId_waId_idx" ON "WhatsAppWebhookEvent"("phoneNumberId", "waId");

-- AddForeignKey
ALTER TABLE "WhatsAppConsent" ADD CONSTRAINT "WhatsAppConsent_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppSuppression" ADD CONSTRAINT "WhatsAppSuppression_sourceConversationId_fkey" FOREIGN KEY ("sourceConversationId") REFERENCES "WhatsAppConversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppConversation" ADD CONSTRAINT "WhatsAppConversation_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppConversation" ADD CONSTRAINT "WhatsAppConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppMessage" ADD CONSTRAINT "WhatsAppMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "WhatsAppConversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppMessage" ADD CONSTRAINT "WhatsAppMessage_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
