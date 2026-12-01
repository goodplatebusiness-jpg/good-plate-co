-- Prevent terminal or cancelled messages (e.g. from opted-out/superseded conversations) from ever scheduling retries
ALTER TABLE "WhatsAppMessage"
ADD CONSTRAINT "WhatsAppMessage_terminal_status_no_retry_chk"
CHECK (
  "deliveryStatus" NOT IN ('SENT', 'DELIVERED', 'READ', 'RECEIVED', 'CANCELLED')
  OR "nextRetryAt" IS NULL
);
