-- CreateEnum
CREATE TYPE "NutritionCalculationStatus" AS ENUM ('CALCULATED', 'UNAVAILABLE_UNDER_18');

-- AlterTable
ALTER TABLE "CustomerRequirement" ADD COLUMN     "nutritionCalculationStatus" "NutritionCalculationStatus" NOT NULL DEFAULT 'CALCULATED',
ALTER COLUMN "bmrCalculationMethod" DROP NOT NULL,
ALTER COLUMN "bmrCalculationMethod" DROP DEFAULT,
ALTER COLUMN "estimatedBmr" DROP NOT NULL,
ALTER COLUMN "estimatedTdee" DROP NOT NULL,
ALTER COLUMN "estimatedDailyCalories" DROP NOT NULL;
