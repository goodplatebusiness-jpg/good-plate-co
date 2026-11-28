-- CreateTable
CREATE TABLE "FeedbackSuggestion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "category" TEXT,
    "subject" TEXT,
    "message" TEXT NOT NULL,
    "rating" INTEGER,
    "orderId" TEXT,
    "mealId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "adminResponse" TEXT,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedbackSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeedbackSuggestion_userId_idx" ON "FeedbackSuggestion"("userId");

-- CreateIndex
CREATE INDEX "FeedbackSuggestion_orderId_idx" ON "FeedbackSuggestion"("orderId");

-- CreateIndex
CREATE INDEX "FeedbackSuggestion_mealId_idx" ON "FeedbackSuggestion"("mealId");

-- CreateIndex
CREATE INDEX "FeedbackSuggestion_status_idx" ON "FeedbackSuggestion"("status");

-- AddForeignKey
ALTER TABLE "FeedbackSuggestion" ADD CONSTRAINT "FeedbackSuggestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackSuggestion" ADD CONSTRAINT "FeedbackSuggestion_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackSuggestion" ADD CONSTRAINT "FeedbackSuggestion_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "Meal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
