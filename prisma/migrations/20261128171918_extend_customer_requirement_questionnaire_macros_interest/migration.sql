-- CreateEnum
CREATE TYPE "DietaryPreference" AS ENUM ('VEGETARIAN', 'EGGETARIAN', 'NON_VEGETARIAN', 'VEGAN', 'JAIN', 'NO_PREFERENCE');

-- CreateEnum
CREATE TYPE "InterestStatus" AS ENUM ('PENDING', 'INTERESTED', 'NOT_INTERESTED');

-- AlterTable
ALTER TABLE "CustomerRequirement" ADD COLUMN     "consentAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "dietaryPreference" "DietaryPreference",
ADD COLUMN     "estimatedCarbsGrams" INTEGER,
ADD COLUMN     "estimatedFatGrams" INTEGER,
ADD COLUMN     "estimatedProteinGrams" INTEGER,
ADD COLUMN     "interestStatus" "InterestStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "interestedAt" TIMESTAMP(3),
ADD COLUMN     "macroFormulaVersion" TEXT,
ADD COLUMN     "phoneNormalized" TEXT,
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "workoutFrequency" DROP NOT NULL,
ALTER COLUMN "workoutType" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "CustomerRequirement_phoneNormalized_idx" ON "CustomerRequirement"("phoneNormalized");

-- CreateIndex
CREATE INDEX "CustomerRequirement_interestStatus_createdAt_idx" ON "CustomerRequirement"("interestStatus", "createdAt");
