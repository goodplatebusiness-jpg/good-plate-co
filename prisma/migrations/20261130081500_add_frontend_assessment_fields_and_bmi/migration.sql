-- AlterEnum
ALTER TYPE "WorkoutFrequency" ADD VALUE IF NOT EXISTS 'OCCASIONAL';

-- AlterTable
ALTER TABLE "CustomerRequirement"
ADD COLUMN "genderIdentity" TEXT,
ADD COLUMN "deliveryArea" TEXT,
ADD COLUMN "city" TEXT,
ADD COLUMN "activityTimeRange" TEXT,
ADD COLUMN "hasAllergies" BOOLEAN,
ADD COLUMN "allergiesDetail" TEXT,
ADD COLUMN "hasMedicalConditions" BOOLEAN,
ADD COLUMN "medicalConditionsDetail" TEXT,
ADD COLUMN "prescribedDiet" BOOLEAN,
ADD COLUMN "pregnantOrBreastfeeding" TEXT,
ADD COLUMN "estimatedBmi" DECIMAL(4,1),
ADD COLUMN "bmiCategory" TEXT;

-- CreateTable
CREATE TABLE "CustomerRequirementNutritionGoal" (
    "id" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "goalName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerRequirementNutritionGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerRequirementPhysicalActivity" (
    "id" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "activityName" TEXT NOT NULL,
    "otherDetail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerRequirementPhysicalActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerRequirementMealPreference" (
    "id" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "preferenceName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerRequirementMealPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomerRequirementNutritionGoal_customerRequirementId_goal_key" ON "CustomerRequirementNutritionGoal"("customerRequirementId", "goalName");

-- CreateIndex
CREATE INDEX "CustomerRequirementNutritionGoal_customerRequirementId_idx" ON "CustomerRequirementNutritionGoal"("customerRequirementId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerRequirementPhysicalActivity_customerRequirementId_a_key" ON "CustomerRequirementPhysicalActivity"("customerRequirementId", "activityName");

-- CreateIndex
CREATE INDEX "CustomerRequirementPhysicalActivity_customerRequirementId_idx" ON "CustomerRequirementPhysicalActivity"("customerRequirementId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerRequirementMealPreference_customerRequirementId_pre_key" ON "CustomerRequirementMealPreference"("customerRequirementId", "preferenceName");

-- CreateIndex
CREATE INDEX "CustomerRequirementMealPreference_customerRequirementId_idx" ON "CustomerRequirementMealPreference"("customerRequirementId");

-- AddForeignKey
ALTER TABLE "CustomerRequirementNutritionGoal" ADD CONSTRAINT "CustomerRequirementNutritionGoal_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRequirementPhysicalActivity" ADD CONSTRAINT "CustomerRequirementPhysicalActivity_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRequirementMealPreference" ADD CONSTRAINT "CustomerRequirementMealPreference_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
