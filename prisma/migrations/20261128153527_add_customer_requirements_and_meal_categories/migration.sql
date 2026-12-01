-- CreateEnum
CREATE TYPE "MealCategoryType" AS ENUM ('VEGETARIAN', 'NON_VEGETARIAN');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "FitnessGoal" AS ENUM ('FAT_LOSS', 'MUSCLE_GAIN', 'MAINTENANCE', 'ENDURANCE', 'GENERAL_WELLNESS');

-- CreateEnum
CREATE TYPE "ActivityLevel" AS ENUM ('SEDENTARY', 'LIGHTLY_ACTIVE', 'MODERATELY_ACTIVE', 'VERY_ACTIVE', 'EXTRA_ACTIVE');

-- CreateEnum
CREATE TYPE "WorkoutFrequency" AS ENUM ('NONE', 'DAYS_1_2', 'DAYS_3_4', 'DAYS_5_6', 'DAILY');

-- CreateEnum
CREATE TYPE "WorkoutType" AS ENUM ('NONE', 'STRENGTH_TRAINING', 'CARDIO', 'YOGA_PILATES', 'MIXED', 'SPORTS', 'WALKING', 'HIIT', 'OTHER');

-- AlterTable
ALTER TABLE "Meal" ADD COLUMN     "category" "MealCategoryType" NOT NULL DEFAULT 'VEGETARIAN';

-- AlterTable
ALTER TABLE "MealPlan" ADD COLUMN     "category" "MealCategoryType" NOT NULL DEFAULT 'VEGETARIAN';

-- CreateTable
CREATE TABLE "CustomerRequirement" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "claimTokenHash" TEXT,
    "fullName" TEXT NOT NULL,
    "email" CITEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "age" INTEGER,
    "dateOfBirth" DATE,
    "gender" "Gender",
    "heightCm" DECIMAL(5,2) NOT NULL,
    "currentWeightKg" DECIMAL(5,2) NOT NULL,
    "fitnessGoal" "FitnessGoal" NOT NULL,
    "activityLevel" "ActivityLevel" NOT NULL,
    "workoutFrequency" "WorkoutFrequency" NOT NULL,
    "workoutType" "WorkoutType" NOT NULL,
    "additionalNotes" TEXT,
    "bmrCalculationMethod" TEXT NOT NULL DEFAULT 'MIFFLIN_ST_JEOR',
    "estimatedBmr" INTEGER NOT NULL,
    "estimatedTdee" INTEGER NOT NULL,
    "estimatedDailyCalories" INTEGER NOT NULL,
    "linkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerRequirementAllergy" (
    "id" TEXT NOT NULL,
    "customerRequirementId" TEXT NOT NULL,
    "allergenId" TEXT,
    "allergenName" TEXT NOT NULL,
    "severity" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerRequirementAllergy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomerRequirement_claimTokenHash_key" ON "CustomerRequirement"("claimTokenHash");

-- CreateIndex
CREATE INDEX "CustomerRequirement_userId_idx" ON "CustomerRequirement"("userId");

-- CreateIndex
CREATE INDEX "CustomerRequirement_email_idx" ON "CustomerRequirement"("email");

-- CreateIndex
CREATE INDEX "CustomerRequirement_createdAt_idx" ON "CustomerRequirement"("createdAt");

-- CreateIndex
CREATE INDEX "CustomerRequirementAllergy_customerRequirementId_idx" ON "CustomerRequirementAllergy"("customerRequirementId");

-- CreateIndex
CREATE INDEX "CustomerRequirementAllergy_allergenId_idx" ON "CustomerRequirementAllergy"("allergenId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerRequirementAllergy_customerRequirementId_allergenNa_key" ON "CustomerRequirementAllergy"("customerRequirementId", "allergenName");

-- CreateIndex
CREATE INDEX "Meal_category_isActive_idx" ON "Meal"("category", "isActive");

-- CreateIndex
CREATE INDEX "MealPlan_category_isActive_idx" ON "MealPlan"("category", "isActive");

-- AddForeignKey
ALTER TABLE "CustomerRequirement" ADD CONSTRAINT "CustomerRequirement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRequirementAllergy" ADD CONSTRAINT "CustomerRequirementAllergy_customerRequirementId_fkey" FOREIGN KEY ("customerRequirementId") REFERENCES "CustomerRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRequirementAllergy" ADD CONSTRAINT "CustomerRequirementAllergy_allergenId_fkey" FOREIGN KEY ("allergenId") REFERENCES "Allergen"("id") ON DELETE SET NULL ON UPDATE CASCADE;
