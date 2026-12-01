import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { 
  Sparkles, ShieldCheck, Heart, ArrowLeft, ArrowRight, Check, 
  Activity, Scale, Flame, Dumbbell, Info,
  User, Calendar, Clock, Compass, AlertCircle, CheckCircle2,
  HelpCircle, Utensils, Sliders, Target, Eye, Award, Ruler
} from 'lucide-react';
import {
  ApiError,
  fetchCustomerRequirement,
  submitWhatsAppConsent,
  updateRequirementInterest,
} from '../utils/apiClient';

const ACTIVITY_LEVEL_LABELS = {
  SEDENTARY: 'Sedentary',
  LIGHTLY_ACTIVE: 'Lightly Active',
  MODERATELY_ACTIVE: 'Moderately Active',
  VERY_ACTIVE: 'Very Active',
  EXTRA_ACTIVE: 'Extra Active',
};

const DIETARY_PREFERENCE_LABELS = {
  VEGETARIAN: 'Vegetarian',
  NON_VEGETARIAN: 'Non-Vegetarian',
};

const FITNESS_GOAL_LABELS = {
  GENERAL_WELLNESS: 'General Wellness',
  WEIGHT_LOSS: 'Weight Loss',
  MUSCLE_GAIN: 'Muscle Gain',
  MAINTENANCE: 'Maintenance',
  HIGH_PROTEIN: 'High Protein',
  BALANCED_LIFESTYLE: 'Balanced Lifestyle',
};

function readSessionJson(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export default function NutritionProfilePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isProceeding, setIsProceeding] = useState(false);
  const [decisionError, setDecisionError] = useState(null);

  const routerSubmission = location.state?.submission || null;
  const submissionId = (() => {
    const fromState = routerSubmission?.submissionId || routerSubmission?.id;
    if (fromState) return fromState;
    try {
      return sessionStorage.getItem('gpc_submission_id') || null;
    } catch (_) {
      return null;
    }
  })();

  const claimToken = (() => {
    if (routerSubmission?.claimToken) return routerSubmission.claimToken;
    try {
      return sessionStorage.getItem('gpc_claim_token') || null;
    } catch (_) {
      return null;
    }
  })();

  const cachedFormData = readSessionJson('gpc_form_data');

  const [requirement, setRequirement] = useState(() => {
    if (routerSubmission) return routerSubmission;
    return readSessionJson('gpc_requirement');
  });

  const [nutritionEstimate, setNutritionEstimate] = useState(() => {
    if (routerSubmission?.nutritionEstimate) return routerSubmission.nutritionEstimate;
    return readSessionJson('gpc_nutrition_estimate');
  });

  const [isLoading, setIsLoading] = useState(Boolean(submissionId));
  const [errorState, setErrorState] = useState(() => {
    if (!submissionId) {
      return {
        type: 'MISSING_ID',
        title: 'Assessment Reference Missing',
        message: 'We could not find an active assessment reference. Please complete the assessment form to view your nutrition profile.',
      };
    }
    return null;
  });
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!submissionId) {
      setIsLoading(false);
      setRequirement(null);
      setNutritionEstimate(null);
      setErrorState({
        type: 'MISSING_ID',
        title: 'Assessment Reference Missing',
        message: 'We could not find an active assessment reference. Please complete the assessment form to view your nutrition profile.',
      });
      return;
    }

    let cancelled = false;

    const loadProfile = async () => {
      setIsLoading(true);
      setErrorState(null);

      try {
        const data = await fetchCustomerRequirement(submissionId, claimToken);
        if (cancelled) return;

        const nextReq = data?.requirement || null;
        const nextEstimate = data?.nutritionEstimate || nextReq?.nutritionEstimate || null;

        setRequirement(nextReq);
        setNutritionEstimate(nextEstimate);
        setIsLoading(false);

        try {
          sessionStorage.setItem('gpc_submission_id', submissionId);
          if (nextReq) sessionStorage.setItem('gpc_requirement', JSON.stringify(nextReq));
          if (nextEstimate) sessionStorage.setItem('gpc_nutrition_estimate', JSON.stringify(nextEstimate));
        } catch (_) {}
      } catch (err) {
        if (cancelled) return;
        setRequirement(null);
        setNutritionEstimate(null);

        if (err instanceof ApiError && err.status > 0) {
          if (err.status === 401 || err.status === 403) {
            setErrorState({
              type: 'AUTH_ERROR',
              title: 'Session Expired or Unauthorized',
              message: err.message || 'Your assessment session has expired or could not be verified. Please submit your assessment again to view your nutrition profile.',
            });
          } else if (err.status === 404) {
            setErrorState({
              type: 'NOT_FOUND',
              title: 'Assessment Not Found',
              message: 'We could not find this nutrition assessment. Please start a new assessment.',
            });
          } else if (err.status === 429) {
            setErrorState({
              type: 'RATE_LIMIT',
              title: 'Too Many Requests',
              message: 'Please wait a moment and try loading your nutrition profile again.',
            });
          } else {
            setErrorState({
              type: 'SERVER_ERROR',
              title: 'Unable to Load Nutrition Results',
              message: err.message || 'We could not retrieve your nutrition profile from the server. Please try again.',
            });
          }
        } else {
          setErrorState({
            type: 'NETWORK_ERROR',
            title: 'Backend Unavailable',
            message: 'Could not reach the server to load your nutrition profile. Please check your connection and try again.',
          });
        }
        setIsLoading(false);
      }
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [submissionId, claimToken, retryTick]);

  // Normalized customer view for header & back-navigation
  const customer = {
    ...(cachedFormData || {}),
    ...(requirement || {}),
    id: requirement?.id || submissionId || '—',
    currentWeight: requirement?.currentWeightKg ?? requirement?.currentWeight ?? cachedFormData?.currentWeight,
    activityLevel: ACTIVITY_LEVEL_LABELS[requirement?.activityLevel] || requirement?.activityLevel || cachedFormData?.activityLevel,
    foodPreference: DIETARY_PREFERENCE_LABELS[requirement?.dietaryPreference] || requirement?.foodPreference || cachedFormData?.foodPreference,
    fitnessGoal: FITNESS_GOAL_LABELS[requirement?.fitnessGoal] || requirement?.fitnessGoal,
    nutritionGoals: (Array.isArray(requirement?.nutritionGoals) && requirement.nutritionGoals.length > 0)
      ? requirement.nutritionGoals
      : (cachedFormData?.nutritionGoals || []),
  };

  // Validate backend-generated nutrition results (no frontend recalculation or fabricated values)
  const hasValidBackendResults = Boolean(
    !isLoading &&
    !errorState &&
    nutritionEstimate &&
    nutritionEstimate.calculationStatus === 'CALCULATED' &&
    nutritionEstimate.estimatedBmi !== null &&
    nutritionEstimate.estimatedBmi !== undefined &&
    nutritionEstimate.estimatedBmr !== null &&
    nutritionEstimate.estimatedBmr !== undefined &&
    nutritionEstimate.estimatedTdee !== null &&
    nutritionEstimate.estimatedTdee !== undefined &&
    (nutritionEstimate.dailyCalorieTargetDisplay || (nutritionEstimate.dailyCalorieTargetMin != null && nutritionEstimate.dailyCalorieTargetMax != null)) &&
    (nutritionEstimate.proteinTargetDisplay || (nutritionEstimate.proteinTargetMinGrams != null && nutritionEstimate.proteinTargetMaxGrams != null))
  );

  const calorieTargetText = nutritionEstimate?.dailyCalorieTargetDisplay ||
    (nutritionEstimate?.dailyCalorieTargetMin != null && nutritionEstimate?.dailyCalorieTargetMax != null
      ? `${nutritionEstimate.dailyCalorieTargetMin} – ${nutritionEstimate.dailyCalorieTargetMax} kcal/day`
      : '—');

  const proteinTargetText = nutritionEstimate?.proteinTargetDisplay ||
    (nutritionEstimate?.proteinTargetMinGrams != null && nutritionEstimate?.proteinTargetMaxGrams != null
      ? `${nutritionEstimate.proteinTargetMinGrams} – ${nutritionEstimate.proteinTargetMaxGrams} g/day`
      : '—');

  const isMedicalCaution = Boolean(
    requirement?.hasMedicalConditions ||
    requirement?.prescribedDiet ||
    (requirement?.pregnantOrBreastfeeding && requirement.pregnantOrBreastfeeding !== 'Not Applicable')
  );

  const hasKidneyConcern = Boolean(
    requirement?.hasMedicalConditions &&
    /kidney|renal/i.test(requirement?.medicalConditionsDetail || '')
  );

  // Decision Handlers (persisted to backend via PATCH /api/customer-requirements/[id]/interest)
  const submitInterestDecision = async (interestStatus) => {
    if (isProceeding) return;
    if (!submissionId) {
      setDecisionError('Assessment reference is missing. Please complete the assessment again.');
      return;
    }

    setIsProceeding(true);
    setDecisionError(null);

    try {
      const hasExplicitConsent = customer?.whatsappConsent === true;
      const alreadyRecordedConsent = Boolean(
        customer?.whatsappConsentRecorded || cachedFormData?.whatsappConsentRecorded
      );

      if (interestStatus === 'INTERESTED' && hasExplicitConsent && !alreadyRecordedConsent) {
        try {
          await submitWhatsAppConsent(submissionId, {
            whatsappConsentAccepted: true,
            consentSource: 'WEB_POST_INTEREST_FORM',
            claimToken,
          });
        } catch (consentErr) {
          setDecisionError(
            (consentErr instanceof ApiError && consentErr.message) ||
              'Unable to record your WhatsApp consent right now. Please try again.'
          );
          setIsProceeding(false);
          return;
        }

        try {
          const existingFormData = readSessionJson('gpc_form_data') || {};
          sessionStorage.setItem(
            'gpc_form_data',
            JSON.stringify({
              ...existingFormData,
              whatsappConsent: true,
              whatsappConsentRecorded: true,
            })
          );
        } catch (_) {}
      }

      const data = await updateRequirementInterest(submissionId, {
        interestStatus,
        claimToken,
      });

      const updatedStatus = data?.interestStatus || interestStatus;
      const updatedInterestedAt = data?.interestedAt ?? null;

      try {
        const existingReq = readSessionJson('gpc_requirement');
        if (existingReq) {
          sessionStorage.setItem('gpc_requirement', JSON.stringify({
            ...existingReq,
            interestStatus: updatedStatus,
            interestedAt: updatedInterestedAt,
          }));
        }
      } catch (_) {}

      setIsProceeding(false);

      if (interestStatus === 'INTERESTED') {
        navigate('/confirmation', {
          state: {
            customer: {
              ...customer,
              submissionId,
              claimToken,
              interestStatus: updatedStatus,
              interestedAt: updatedInterestedAt,
            },
          },
        });
      } else {
        navigate('/');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status > 0) {
        if (err.status === 401 || err.status === 403) {
          setDecisionError(
            err.message || 'Your session could not be verified. Please refresh your Nutrition Profile or start a new assessment.'
          );
        } else if (err.status === 404) {
          setDecisionError('We could not find this assessment record. Please start a new assessment.');
        } else if (err.status === 429) {
          setDecisionError('Too many requests. Please wait a moment and try again.');
        } else {
          setDecisionError(
            err.message || 'Unable to save your response right now. Please try again.'
          );
        }
      } else {
        setDecisionError('Could not reach the server to save your choice. Please check your connection and try again.');
      }
      setIsProceeding(false);
    }
  };

  const handleDecisionYes = () => submitInterestDecision('INTERESTED');

  const handleDecisionNo = () => submitInterestDecision('NOT_INTERESTED');

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-12 sm:py-20 relative overflow-hidden">
      
      {/* Subtle Ambient Glows */}
      <div className="absolute top-10 right-0 w-[30rem] h-[30rem] rounded-full bg-[#FFB800]/5 blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-20 left-0 w-[30rem] h-[30rem] rounded-full bg-[#F4A261]/10 blur-3xl pointer-events-none -z-10" />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 relative">

        {/* Top Back Link & Profile Reference */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link 
            to="/assessment"
            state={{ formData: customer, initialStep: 3 }}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-zinc-600 hover:text-[#C96A32] transition group"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>Back to Assessment</span>
          </Link>

          <div className="inline-flex items-center gap-2 text-xs font-bold text-zinc-700 bg-white border border-[#E8D6BD] px-4 py-1.5 rounded-full shadow-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Assessment Ref: {customer.id || '—'}</span>
          </div>
        </div>

        {/* Page Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-[#E8D6BD] text-xs font-bold text-[#18181B] shadow-xs">
            <Activity className="w-4 h-4 text-[#C96A32]" />
            <span className="tracking-wide">GOOD PLATE CO. Nutrition Analysis</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#18181B] font-display tracking-tight leading-tight">
            Your Nutrition, Your Way
          </h1>

          <p className="text-base text-zinc-600 leading-relaxed max-w-2xl mx-auto">
            A thoughtful overview of your body metrics, calculated calorie targets, and balanced macronutrient distribution.
          </p>
        </div>

        {/* Customer Summary Bar (Biometric Dossier Header) */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] p-6 sm:p-8 shadow-soft">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-5 border-b border-[#E8D6BD]/60 gap-3">
            <div>
              <span className="text-xs font-extrabold text-[#C96A32] uppercase tracking-widest block">
                Individual Biometric Baseline
              </span>
              <h3 className="text-lg sm:text-xl font-bold text-[#18181B] font-display mt-0.5">
                Client Profile: {customer.fullName || 'Individual'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Verified Assessment</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {/* Age */}
            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 flex flex-col justify-between hover:border-[#F4A261]/60 transition-all">
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-zinc-500 text-[11px] uppercase font-bold tracking-wider">Age</span>
                <span className="w-7 h-7 rounded-lg bg-[#FCE8D5]/70 flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-[#C96A32]" />
                </span>
              </div>
              <strong className="text-base sm:text-lg text-[#18181B] font-bold font-display">
                {customer.age ? `${customer.age} yrs` : '—'}
              </strong>
            </div>

            {/* Height */}
            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 flex flex-col justify-between hover:border-[#F4A261]/60 transition-all">
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-zinc-500 text-[11px] uppercase font-bold tracking-wider">Height</span>
                <span className="w-7 h-7 rounded-lg bg-[#FCE8D5]/70 flex items-center justify-center shrink-0">
                  <Ruler className="w-3.5 h-3.5 text-[#C96A32]" />
                </span>
              </div>
              <strong className="text-base sm:text-lg text-[#18181B] font-bold font-display">
                {customer.heightCm ? `${customer.heightCm} cm` : '—'}
              </strong>
            </div>

            {/* Current Weight */}
            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 flex flex-col justify-between hover:border-[#F4A261]/60 transition-all">
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-zinc-500 text-[11px] uppercase font-bold tracking-wider">Weight</span>
                <span className="w-7 h-7 rounded-lg bg-[#FCE8D5]/70 flex items-center justify-center shrink-0">
                  <Scale className="w-3.5 h-3.5 text-[#C96A32]" />
                </span>
              </div>
              <strong className="text-base sm:text-lg text-[#18181B] font-bold font-display">
                {customer.currentWeight ? `${customer.currentWeight} kg` : '—'}
              </strong>
            </div>

            {/* Nutrition Goals */}
            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 flex flex-col justify-between hover:border-[#F4A261]/60 transition-all">
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-zinc-500 text-[11px] uppercase font-bold tracking-wider">Goals</span>
                <span className="w-7 h-7 rounded-lg bg-[#FCE8D5]/70 flex items-center justify-center shrink-0">
                  <Target className="w-3.5 h-3.5 text-[#C96A32]" />
                </span>
              </div>
              <strong className="text-xs sm:text-[13px] text-[#18181B] font-bold break-words leading-tight line-clamp-2" title={Array.isArray(customer.nutritionGoals) && customer.nutritionGoals.length > 0 ? customer.nutritionGoals.join(', ') : (customer.nourishmentGoal || customer.fitnessGoal || 'General Wellness')}>
                {Array.isArray(customer.nutritionGoals) && customer.nutritionGoals.length > 0
                  ? customer.nutritionGoals.join(', ')
                  : (customer.nourishmentGoal || customer.fitnessGoal || 'General Wellness')}
              </strong>
            </div>

            {/* Activity Level */}
            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 flex flex-col justify-between hover:border-[#F4A261]/60 transition-all">
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-zinc-500 text-[11px] uppercase font-bold tracking-wider">Activity</span>
                <span className="w-7 h-7 rounded-lg bg-[#FCE8D5]/70 flex items-center justify-center shrink-0">
                  <Activity className="w-3.5 h-3.5 text-[#C96A32]" />
                </span>
              </div>
              <strong className="text-xs sm:text-[13px] text-[#18181B] font-bold break-words leading-tight line-clamp-2">
                {customer.activityLevel || '—'}
                {customer.activityTimeRange ? ` (${customer.activityTimeRange})` : ''}
              </strong>
            </div>

            {/* Dietary Style */}
            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 flex flex-col justify-between hover:border-[#F4A261]/60 transition-all">
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-zinc-500 text-[11px] uppercase font-bold tracking-wider">Diet Style</span>
                <span className="w-7 h-7 rounded-lg bg-[#FCE8D5]/70 flex items-center justify-center shrink-0">
                  <Utensils className="w-3.5 h-3.5 text-[#C96A32]" />
                </span>
              </div>
              <strong className="text-xs sm:text-[13px] text-[#18181B] font-bold break-words leading-tight line-clamp-2">
                {customer.foodPreference || '—'}
              </strong>
            </div>
          </div>
        </div>

        {/* Loading, Error, Missing/Invalid Data, or Backend-Generated Results */}
        {isLoading ? (
          <div className="p-8 rounded-3xl bg-white border border-[#E8D6BD] text-[#18181B] space-y-3 text-center shadow-soft">
            <Sparkles className="w-10 h-10 text-[#C96A32] mx-auto animate-spin" />
            <h3 className="text-lg font-bold font-display">Loading Your Nutrition Profile</h3>
            <p className="text-xs sm:text-sm max-w-md mx-auto text-zinc-600 leading-relaxed">
              Retrieving your verified assessment and nutrition targets from the server...
            </p>
          </div>
        ) : errorState ? (
          <div className="p-8 rounded-3xl bg-[#FFF5EB] border border-[#F4A261]/50 text-[#18181B] space-y-3 text-center shadow-soft">
            <AlertCircle className="w-10 h-10 text-[#C96A32] mx-auto" />
            <h3 className="text-lg font-bold font-display">{errorState.title}</h3>
            <p className="text-xs sm:text-sm max-w-md mx-auto text-zinc-600 leading-relaxed">
              {errorState.message}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {(errorState.type === 'NETWORK_ERROR' || errorState.type === 'SERVER_ERROR' || errorState.type === 'RATE_LIMIT') && (
                <button
                  type="button"
                  onClick={() => setRetryTick((t) => t + 1)}
                  className="inline-block px-6 py-2.5 rounded-xl bg-white hover:bg-zinc-50 border border-[#E8D6BD] text-[#18181B] text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  Try Again
                </button>
              )}
              <Link
                to="/assessment"
                className="inline-block px-6 py-2.5 rounded-xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-xs font-bold shadow-brand transition"
              >
                {errorState.type === 'MISSING_ID' || errorState.type === 'NOT_FOUND' ? 'Start Assessment' : 'Return to Assessment'}
              </Link>
            </div>
          </div>
        ) : !hasValidBackendResults ? (
          <div className="p-8 rounded-3xl bg-[#FFF5EB] border border-[#F4A261]/50 text-[#18181B] space-y-3 text-center shadow-soft">
            <AlertCircle className="w-10 h-10 text-[#C96A32] mx-auto" />
            <h3 className="text-lg font-bold font-display">Calculation Inputs Incomplete</h3>
            <p className="text-xs sm:text-sm max-w-md mx-auto text-zinc-600 leading-relaxed">
              {nutritionEstimate?.unavailableReason || 'Some required metrics (such as height, weight, or age) could not be verified reliably. Please update your assessment details to generate your full nutrition profile.'}
            </p>
            <div className="pt-2">
              <Link
                to="/assessment"
                className="inline-block px-6 py-2.5 rounded-xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-xs font-bold shadow-brand transition"
              >
                Update Assessment Information
              </Link>
            </div>
          </div>
        ) : (
          /* =========================================================================
              THE REFINED RESULT CARDS — BACKEND-GENERATED NUTRITION RESULTS
              ========================================================================= */
          <div className="space-y-6">
            
            {/* CARD 1: COMBINED COMPACT VISUAL CARD — BMI & BMR */}
            <div className="bg-white rounded-3xl border border-[#E8D6BD] p-6 sm:p-8 shadow-luxury space-y-6 card-hover-lift animate-page-enter stagger-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8D6BD]/70">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center font-bold">
                    <Scale className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider block">
                      Individual Body Baseline
                    </span>
                    <h3 className="text-xl font-extrabold text-[#18181B] font-display">
                      Body Mass Index (BMI) & Basal Metabolic Rate (BMR)
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
                    BMI: {nutritionEstimate.bmiCategory}
                  </span>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                    Resting Energy Baseline
                  </span>
                </div>
              </div>

              {/* Two Column Layout within Single Compact Card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                
                {/* Section A: Body Mass Index (BMI) */}
                <div className="p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3.5 flex flex-col justify-between">
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-zinc-600 uppercase tracking-wider block">
                      Body Mass Index (BMI)
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl sm:text-5xl font-extrabold text-[#18181B] font-display">
                        {nutritionEstimate.estimatedBmi}
                      </span>
                      <span className="text-sm font-bold text-zinc-500">kg/m²</span>
                    </div>

                    {/* Visual Segmented BMI Scale Bar */}
                    <div className="space-y-1.5 pt-1">
                      <div className="w-full h-2.5 rounded-full bg-gradient-to-r from-blue-400 via-emerald-400 via-amber-400 to-[#C96A32] relative shadow-inner">
                        <div 
                          className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#18181B] shadow-md transition-all duration-300"
                          style={{ 
                            left: `${Math.min(94, Math.max(6, ((Number(nutritionEstimate.estimatedBmi) - 15) / 25) * 100))}%` 
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-zinc-500 font-bold px-0.5">
                        <span>Under (&lt;18.5)</span>
                        <span className="text-emerald-700 font-extrabold">Normal (18.5–24.9)</span>
                        <span>Over (25–29.9)</span>
                        <span>Obese (30+)</span>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed pt-1">
                      A simple comparison of your height and weight to help understand your overall body baseline.
                    </p>
                  </div>
                </div>

                {/* Section B: Basal Metabolic Rate (BMR) */}
                <div className="p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3.5 flex flex-col justify-between">
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-zinc-600 uppercase tracking-wider block">
                      Resting Energy (BMR)
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl sm:text-5xl font-extrabold text-[#C96A32] font-display">
                        {Number(nutritionEstimate.estimatedBmr).toLocaleString('en-IN')}
                      </span>
                      <span className="text-sm font-bold text-zinc-500">kcal/day</span>
                    </div>

                    <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed pt-1">
                      The baseline energy your body naturally uses every day to keep you healthy and energized at rest.
                    </p>

                    <div className="p-3 rounded-xl bg-white/90 border border-[#E8D6BD] text-xs text-zinc-700 font-medium flex items-center gap-2">
                      <Flame className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Your natural baseline before daily activities and workouts.</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>


            {/* TWO COLUMNS FOR CALORIE TARGET & PROTEIN REQUIREMENTS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">

              {/* CARD 2: DAILY CALORIE TARGET & ENERGY BALANCE */}
              <div className="bg-white rounded-3xl border border-[#E8D6BD] p-6 sm:p-8 shadow-luxury flex flex-col justify-between space-y-6 card-hover-lift animate-page-enter stagger-2">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-[#FCE8D5] border border-[#F4A261]/40 text-[#C96A32] flex items-center justify-center font-bold">
                        <Target className="w-5 h-5 text-[#C96A32]" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider block">
                          Goal-Calibrated Nourishment
                        </span>
                        <h3 className="text-xl font-extrabold text-[#18181B] font-display">
                          Daily Calorie Target
                        </h3>
                      </div>
                    </div>

                    <span className="text-xs font-bold px-3.5 py-1.5 rounded-full bg-[#FCE8D5] text-[#C96A32] border border-[#F4A261]/40">
                      {Array.isArray(customer.nutritionGoals) && customer.nutritionGoals.length > 0
                        ? `${customer.nutritionGoals[0]}${customer.nutritionGoals.length > 1 ? ` +${customer.nutritionGoals.length - 1}` : ''}`
                        : (customer.nourishmentGoal || customer.fitnessGoal || 'General Wellness')}
                    </span>
                  </div>

                  {/* Daily Calorie Output */}
                  <div className="pt-2">
                    <span className="text-xs text-zinc-500 block font-bold uppercase tracking-wider">
                      Estimated Daily Calorie Range
                    </span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-3xl sm:text-4xl font-extrabold text-[#18181B] font-display">
                        {calorieTargetText}
                      </span>
                    </div>
                  </div>

                  {/* Total Daily Energy Expenditure Overview */}
                  <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-xs flex items-center justify-between">
                    <span className="text-zinc-600 font-medium">Estimated Daily Energy Expenditure:</span>
                    <strong className="text-sm font-bold text-[#18181B] font-display">
                      {Number(nutritionEstimate.estimatedTdee).toLocaleString('en-IN')} kcal/day
                    </strong>
                  </div>

                  <p className="text-sm text-zinc-600 leading-relaxed pt-1">
                    Your estimated daily calories provide steady fuel for your day while supporting your wellness goals comfortably.
                  </p>

                  {/* Medical / Pregnancy Caution Notice */}
                  {isMedicalCaution && (
                    <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-900 space-y-1">
                      <strong>Professional Guidance Note:</strong>
                      <p className="text-xs leading-relaxed">
                        Because you indicated a medical condition, prescribed diet, or pregnancy, automatic calorie restriction is not recommended without clinical consultation.
                      </p>
                    </div>
                  )}
                </div>
              </div>


              {/* CARD 3: DAILY PROTEIN RANGE */}
              <div className="bg-white rounded-3xl border border-[#E8D6BD] p-6 sm:p-8 shadow-luxury flex flex-col justify-between space-y-6 card-hover-lift animate-page-enter stagger-3">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-purple-50 border border-purple-200 text-purple-800 flex items-center justify-center font-bold">
                        <Dumbbell className="w-5 h-5 text-purple-700" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider block">
                          Macronutrient Focus
                        </span>
                        <h3 className="text-xl font-extrabold text-[#18181B] font-display">
                          Daily Protein Range
                        </h3>
                      </div>
                    </div>

                    <span className="text-xs font-bold px-3.5 py-1.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
                      {customer.fitnessGoal || 'General Wellness'}
                    </span>
                  </div>

                  {/* Protein Output */}
                  <div className="pt-2">
                    <span className="text-xs text-zinc-500 block font-bold uppercase tracking-wider">
                      Recommended Daily Nourishment
                    </span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-3xl sm:text-4xl font-extrabold text-[#18181B] font-display">
                        {proteinTargetText}
                      </span>
                    </div>
                  </div>

                  {/* Protein Purpose */}
                  <p className="text-sm text-zinc-600 leading-relaxed pt-1">
                    Daily protein helps support muscle recovery, keeps you comfortably full, and maintains your everyday energy.
                  </p>

                  {/* Selected Preferred Sources & Special Palate */}
                  <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-xs space-y-1.5">
                    <span className="text-zinc-500 block font-bold uppercase tracking-wider">
                      What Makes a Meal Special for You:
                    </span>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {(customer.specialMealPreferences && customer.specialMealPreferences.length > 0
                        ? customer.specialMealPreferences
                        : (customer.preferredProteins || ['Comforting & familiar flavours', 'Traditional Indian favourites'])
                      ).map((p) => (
                        <span key={p} className="px-2.5 py-1 rounded-lg bg-white border border-[#E8D6BD] text-zinc-700 font-semibold text-[11px]">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Kidney / Medical Concern Note */}
                  {hasKidneyConcern && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <strong>Medical Consultation Advised:</strong> Individuals with renal or kidney health concerns should consult their nephrologist regarding high protein thresholds.
                    </div>
                  )}
                </div>
              </div>

            </div>

          </div>
        )}


        {/* TRUST AND TRANSPARENCY DISCLAIMER */}
        <div className="p-6 rounded-3xl bg-zinc-100/90 border border-zinc-200/90 text-xs text-zinc-600 flex items-start gap-3.5 shadow-xs">
          <Info className="w-5 h-5 text-zinc-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-zinc-800">Trust & Transparency Note:</strong> Your results are estimates calculated from the information you provided. They are intended for general educational guidance and do not replace advice from a qualified healthcare or nutrition professional. GOOD PLATE CO. does not provide clinical diagnoses, cure disease, or promise guaranteed physical outcomes.
          </p>
        </div>


        {/* =========================================================================
            SECTION: TRANSITION TOWARDS GOOD PLATE & THE CLEAR DECISION
            ========================================================================= */}
        <div className="bg-white rounded-3xl border-2 border-[#F4A261]/40 shadow-luxury p-8 sm:p-12 space-y-10 relative overflow-hidden">
          
          <div className="text-center space-y-4 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FCE8D5] text-[#C96A32] text-xs font-bold uppercase tracking-widest border border-[#F4A261]/40">
              Moving From Analysis to Daily Action
            </div>

            {/* Exact Required Heading */}
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#18181B] font-display tracking-tight leading-tight">
              Understanding Your Numbers Is Just the Beginning.
            </h2>

            {/* Exact Required Content */}
            <p className="text-base text-zinc-600 leading-relaxed">
              Your body has its own requirements. Your goals, food preferences and everyday routine deserve an approach that considers all of them. GOOD PLATE CO. brings these elements together to help you move towards a more structured and thoughtful nutrition routine.
            </p>
          </div>

          {/* 3 Balanced Visual Pillars (Food Preferences removed from this transition per Phase 13) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
            
            <div className="p-6 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3 card-hover-lift">
              <div className="w-10 h-10 rounded-xl bg-[#FCE8D5] text-[#C96A32] flex items-center justify-center font-bold text-base shadow-xs border border-[#F4A261]/30">
                ✦
              </div>
              <h4 className="text-base font-bold text-[#18181B] font-display">
                Personalised Approach
              </h4>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Grounding daily meals in your calculated energy demands and metabolic reality.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3 card-hover-lift">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-base shadow-xs">
                ✦
              </div>
              <h4 className="text-base font-bold text-[#18181B] font-display">
                Individual Requirements
              </h4>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Adapting to your workday tempo, desk habits, and real-world hunger rhythms.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3 card-hover-lift">
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold text-base shadow-xs">
                ✦
              </div>
              <h4 className="text-base font-bold text-[#18181B] font-display">
                Structured Everyday Nutrition
              </h4>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Transforming mindful nourishment into a frictionless, automatic daily habit.
              </p>
            </div>

          </div>

          {/* =========================================================================
              THE CLEAR DECISION: YES / NO
              ========================================================================= */}
          <div className="pt-8 border-t border-[#E8D6BD]/70 text-center space-y-6">
            
            <div className="space-y-2">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#18181B] font-display">
                Ready to take the next step towards a healthier, more balanced routine?
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 max-w-lg mx-auto leading-relaxed">
                Explore personalized everyday guidance with our team, or return anytime at your own pace.
              </p>
            </div>

            {/* Decision Error Banner */}
            {decisionError && (
              <div className="max-w-lg mx-auto p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium flex items-start gap-2.5 text-left">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{decisionError}</span>
              </div>
            )}

            {/* Back & Forward Decision Choices */}
            <div className="flex flex-col-reverse sm:flex-row items-center justify-center gap-3.5 sm:gap-4 pt-2">
              <Link
                to="/assessment"
                state={{ formData: customer, initialStep: 3 }}
                className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-white hover:bg-zinc-50 border border-[#E8D6BD] text-zinc-700 hover:text-black text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs btn-press"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Assessment</span>
              </Link>

              <button
                type="button"
                disabled={isProceeding}
                onClick={handleDecisionNo}
                className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white hover:bg-zinc-50 border border-[#E8D6BD] text-zinc-700 hover:text-black text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-xs btn-press"
              >
                <span>No, Maybe Later</span>
              </button>

              <button
                type="button"
                disabled={isProceeding}
                onClick={handleDecisionYes}
                className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-sm font-bold shadow-brand hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 group btn-press"
              >
                <span>Yes, I&apos;m Interested</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </button>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
}
