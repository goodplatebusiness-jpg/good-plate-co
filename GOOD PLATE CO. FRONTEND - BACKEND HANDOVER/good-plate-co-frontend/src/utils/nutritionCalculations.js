/**
 * GOOD PLATE — Science-Informed Nutrition & Energy Calculation Engine
 * 
 * Implements:
 * 1. Body Mass Index (BMI)
 * 2. Mifflin-St Jeor Basal Metabolic Rate (BMR)
 * 3. Total Daily Energy Expenditure (TDEE) based on Activity Multipliers
 * 4. Goal-Based Daily Calorie Requirement
 * 5. Body-Weight-Calibrated Daily Protein Requirement
 */

// 1. BMI Calculation
export function calculateBMI(weightKg, heightCm) {
  const w = parseFloat(weightKg);
  const h = parseFloat(heightCm);
  if (!w || !h || w <= 0 || h <= 0) return null;

  const heightM = h / 100;
  const bmi = w / (heightM * heightM);
  const roundedBMI = Math.round(bmi * 10) / 10;

  let category = 'Normal Weight';
  let color = '#25D366'; // emerald
  let description = 'Your weight is in a balanced, healthy relationship with your height.';

  if (roundedBMI < 18.5) {
    category = 'Underweight';
    color = '#3B82F6'; // blue
    description = 'Your weight is lower than typical reference ranges. Gradual nutrient-dense nourishment may be beneficial.';
  } else if (roundedBMI >= 18.5 && roundedBMI < 25.0) {
    category = 'Normal Weight';
    color = '#25D366'; // emerald
    description = 'Your weight falls within the generally recommended healthy range for your height.';
  } else if (roundedBMI >= 25.0 && roundedBMI < 30.0) {
    category = 'Overweight';
    color = '#F59E0B'; // amber
    description = 'Your weight is slightly above standard reference ranges. Structured, balanced everyday nutrition can support sustainable body composition.';
  } else {
    category = 'Obesity Category';
    color = '#EF4444'; // red
    description = 'Your BMI indicates higher mass relative to height. A gentle, doctor-aligned nutritional habit is recommended.';
  }

  return {
    value: roundedBMI,
    category,
    color,
    description
  };
}

// 2. BMR & TDEE Calculation (Mifflin-St Jeor Formula)
export function calculateEnergyExpenditure(weightKg, heightCm, ageYears, metabolicSex = 'Female', activityLevel = 'Moderately Active') {
  const w = parseFloat(weightKg);
  const h = parseFloat(heightCm);
  const a = parseFloat(ageYears);

  if (!w || !h || !a || w <= 0 || h <= 0 || a <= 0) return null;

  // Mifflin-St Jeor Formula:
  // Male: 10 * weight(kg) + 6.25 * height(cm) - 5 * age + 5
  // Female: 10 * weight(kg) + 6.25 * height(cm) - 5 * age - 161
  const isMale = metabolicSex.toLowerCase() === 'male';
  const sexConstant = isMale ? 5 : -161;
  const bmr = Math.round((10 * w) + (6.25 * h) - (5 * a) + sexConstant);

  // Activity Factors
  const activityFactors = {
    'Sedentary': 1.2,
    'Lightly Active': 1.375,
    'Moderately Active': 1.55,
    'Very Active': 1.725,
    'Extra Active': 1.9
  };

  const factor = activityFactors[activityLevel] || 1.55;
  const tdee = Math.round(bmr * factor);

  return {
    bmr,
    activityLevel,
    activityFactor: factor,
    tdee,
    metabolicSex: isMale ? 'Male Baseline (+5)' : 'Female Baseline (-161)'
  };
}

// 3. Goal-Based Calorie Requirement
export function calculateDailyCalories(tdee, fitnessGoal = 'General Wellness', userProfile = {}) {
  if (!tdee || tdee <= 0) return null;

  const isMedical = userProfile.hasMedicalConditions === 'Yes' || userProfile.prescribedDiet === 'Yes';
  const isPregnant = userProfile.pregnantOrBreastfeeding === 'Yes';

  let targetMin = tdee;
  let targetMax = tdee;
  let label = 'Maintenance Energy';
  let explanation = 'Calibrated to match your daily energy expenditure and maintain metabolic equilibrium.';

  switch (fitnessGoal) {
    case 'Weight Loss':
      // Conservative, healthy deficit (-350 to -450 kcal), never aggressive
      targetMin = Math.max(1200, Math.round(tdee - 450));
      targetMax = Math.max(1300, Math.round(tdee - 300));
      label = 'Conservative Deficit Target';
      explanation = 'A gentle 300–450 kcal deficit supports sustainable fat loss while preserving lean mass and daily vitality.';
      break;

    case 'Weight Gain':
      // Conservative surplus (+300 to +400 kcal)
      targetMin = Math.round(tdee + 250);
      targetMax = Math.round(tdee + 400);
      label = 'Conservative Surplus Target';
      explanation = 'A modest 250–400 kcal surplus supplies steady energy for healthy tissue and weight development.';
      break;

    case 'Muscle Building':
      // Modest surplus with adequate energy
      targetMin = Math.round(tdee + 150);
      targetMax = Math.round(tdee + 350);
      label = 'Hypertrophy Energy Range';
      explanation = 'A targeted surplus of 150–350 kcal fuels workout recovery and supports muscle protein synthesis.';
      break;

    case 'Weight Maintenance':
    case 'General Wellness':
    default:
      targetMin = Math.round(tdee - 100);
      targetMax = Math.round(tdee + 100);
      label = 'Nutritional Maintenance Envelope';
      explanation = 'Balanced within ±100 kcal of your TDEE to stabilize energy, focus, and everyday wellness.';
      break;
  }

  return {
    targetMin,
    targetMax,
    targetDisplay: targetMin === targetMax ? `${targetMin} kcal/day` : `${targetMin} – ${targetMax} kcal/day`,
    label,
    explanation,
    isMedicalCaution: isMedical || isPregnant
  };
}

// 4. Goal-Based Protein Requirement
export function calculateDailyProtein(weightKg, fitnessGoal = 'General Wellness', userProfile = {}) {
  const w = parseFloat(weightKg);
  if (!w || w <= 0) return null;

  // Science-informed reference ranges (g per kg per day)
  // General wellness: ~0.8 - 1.0 g/kg
  // Weight management: ~1.2 - 1.6 g/kg
  // Muscle building: ~1.4 - 2.0 g/kg
  // Weight maintenance with activity: ~1.0 - 1.4 g/kg
  let factorMin = 0.8;
  let factorMax = 1.0;
  let goalContext = 'Everyday Tissue Health';

  switch (fitnessGoal) {
    case 'Weight Loss':
      factorMin = 1.2;
      factorMax = 1.6;
      goalContext = 'Lean Mass Sparing & Satiety';
      break;
    case 'Weight Gain':
      factorMin = 1.2;
      factorMax = 1.5;
      goalContext = 'Healthy Structural Tissue Support';
      break;
    case 'Muscle Building':
      factorMin = 1.4;
      factorMax = 2.0;
      goalContext = 'Muscle Repair & Hypertrophy';
      break;
    case 'Weight Maintenance':
      factorMin = 1.0;
      factorMax = 1.4;
      goalContext = 'Active Routine & Maintenance';
      break;
    case 'General Wellness':
    default:
      factorMin = 0.8;
      factorMax = 1.0;
      goalContext = 'Baseline Cellular Maintenance';
      break;
  }

  const targetMin = Math.round(w * factorMin);
  const targetMax = Math.round(w * factorMax);

  // Check for kidney disease in medical details
  const details = (userProfile.medicalConditionsDetail || '').toLowerCase();
  const hasKidneyConcern = details.includes('kidney') || details.includes('renal');

  return {
    factorMin,
    factorMax,
    factorDisplay: `${factorMin} – ${factorMax} g/kg/day`,
    targetMin,
    targetMax,
    targetDisplay: `${targetMin} – ${targetMax} g/day`,
    goalContext,
    hasKidneyConcern
  };
}
