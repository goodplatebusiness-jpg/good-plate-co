import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { 
  Sparkles, Heart, ArrowLeft, ArrowRight, Check, 
  User, Phone, Mail, Scale,
  Activity, Utensils, Info, CheckCircle2
} from 'lucide-react';
import {
  ApiError,
  submitCustomerRequirement,
  submitWhatsAppConsent,
} from '../utils/apiClient';

const ACTIVITY_OPTIONS = [
  {
    value: 'Sedentary',
    label: 'Mostly sitting (under 30 mins of daily movement)',
    timeRange: 'Under 30 mins/day'
  },
  {
    value: 'Lightly Active',
    label: 'A little active (30–60 mins of light movement/day)',
    timeRange: '30–60 mins/day'
  },
  {
    value: 'Moderately Active',
    label: 'Moderately active (1–2 hours of walking/movement/day)',
    timeRange: '1–2 hours/day'
  },
  {
    value: 'Very Active',
    label: 'Quite active (2–4 hours on your feet/day)',
    timeRange: '2–4 hours/day'
  },
  {
    value: 'Extra Active',
    label: 'Very active (4+ hours of active movement/day)',
    timeRange: '4+ hours/day'
  }
];

const INITIAL_FORM_DATA = {
  // SECTION 1: Let's Begin (Personal Details & Physical Baseline)
  fullName: '',
  email: '',
  phone: '',
  dateOfBirth: '',
  age: '',
  gender: 'Female', // Male, Female, Non-Binary, Prefer not to say
  metabolicSex: 'Female', // Physiological calculation parameter (Female / Male) for Mifflin-St Jeor BMR
  heightCm: '',
  currentWeight: '',
  deliveryArea: '',
  city: 'Bengaluru',

  // SECTION 2: Your Everyday Routine
  nutritionGoals: [],
  fitnessGoal: 'General Wellness', // Safe default preserved for calculation engines
  activityLevel: 'Moderately Active',
  activityTimeRange: '1–2 hours/day',
  workoutFrequency: '3–4 Days/Week',
  physicalActivities: ['Walking'],
  physicalActivitiesOther: '',

  // SECTION 3: Your Food Story (Diet, Allergies, Special Preferences)
  foodPreference: 'Vegetarian', // Vegetarian, Non-Vegetarian
  hasAllergies: 'No', // Yes / No
  allergiesDetail: '',
  specialMealPreferences: [
    'Comforting & familiar flavours',
    'Traditional Indian favourites'
  ],
  whatsappConsent: false, // Optional WhatsApp communication consent (unchecked by default)

  // Default system values preserved for backend compatibility
  hasMedicalConditions: 'No',
  medicalConditionsDetail: '',
  prescribedDiet: 'No',
  pregnantOrBreastfeeding: 'Not Applicable',
  additionalHealthNotes: '',
  consent: true
};

// Capture the history key at page boot so reloads/direct loads always ignore stale location.state
const INITIAL_BOOT_HISTORY_KEY =
  typeof window !== 'undefined' ? (window.history.state?.key ?? 'default') : 'default';

export default function InterestFormPage() {
  const navigate = useNavigate();
  const location = useLocation();

  // Only treat router location.state as active on genuine in-app transitions after initial page load
  const isFreshBrowserLoad = location.key === INITIAL_BOOT_HISTORY_KEY;
  const navState = !isFreshBrowserLoad ? location.state : null;

  const hasSubmittedNavState = Boolean(navState?.formData || navState?.customer);
  const isPostSubmitFreshStart = (() => {
    if (hasSubmittedNavState) return false;
    try {
      return sessionStorage.getItem('goodplate_form_submitted') === 'true';
    } catch (_) {
      return false;
    }
  })();

  // Active multi-step state (1 to 3), restored when returning from later pages
  const [currentStep, setCurrentStep] = useState(() => {
    const requestedStep = Number(navState?.initialStep);
    if (requestedStep >= 1 && requestedStep <= 3) return requestedStep;
    if (isPostSubmitFreshStart) {
      try {
        sessionStorage.removeItem('goodplate_form_draft');
        sessionStorage.removeItem('goodplate_form_step');
      } catch (_) {}
      return 1;
    }
    try {
      const savedStep = Number(sessionStorage.getItem('goodplate_form_step'));
      if (savedStep >= 1 && savedStep <= 3) return savedStep;
    } catch (e) {}
    return 1;
  });
  const [slideDirection, setSlideDirection] = useState('next');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const idempotencyKeyRef = useRef(null);
  const skipDraftPersistRef = useRef(
    Boolean(navState?.formData?.id || navState?.customer?.id || isPostSubmitFreshStart)
  );

  const beginNewDraftEdit = () => {
    idempotencyKeyRef.current = null;
    skipDraftPersistRef.current = false;
    try {
      sessionStorage.removeItem('goodplate_form_submitted');
    } catch (_) {}
  };

  const getOrCreateIdempotencyKey = () => {
    if (idempotencyKeyRef.current) return idempotencyKeyRef.current;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `gpc_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    idempotencyKeyRef.current = generated;
    return generated;
  };

  // Helper to derive age from Date of Birth
  const deriveAge = (dobString) => {
    if (!dobString) return '';
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return '';
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age >= 0 ? age : '';
  };

  // Form State covering all 3 refined sections (persisted across Back/Next navigation)
  const [formData, setFormData] = useState(() => {
    const stateData = navState?.formData || navState?.customer;
    if (stateData && typeof stateData === 'object') {
      return { ...INITIAL_FORM_DATA, ...stateData };
    }
    if (isPostSubmitFreshStart) {
      try {
        sessionStorage.removeItem('goodplate_form_draft');
        sessionStorage.removeItem('goodplate_form_step');
      } catch (_) {}
      return INITIAL_FORM_DATA;
    }
    try {
      const draft = sessionStorage.getItem('goodplate_form_draft');
      if (draft) {
        return { ...INITIAL_FORM_DATA, ...JSON.parse(draft) };
      }
    } catch (e) {}
    return INITIAL_FORM_DATA;
  });

  // Persist draft and active step across forward/back route navigation
  useEffect(() => {
    if (skipDraftPersistRef.current) return;
    try {
      sessionStorage.setItem('goodplate_form_draft', JSON.stringify(formData));
      sessionStorage.setItem('goodplate_form_step', String(currentStep));
    } catch (e) {}
  }, [formData, currentStep]);

  // Handle generic field change
  const handleChange = (field, value) => {
    beginNewDraftEdit();
    setFormData(prev => {
      if (field === 'activityLevel') {
        const matched = ACTIVITY_OPTIONS.find(opt => opt.value === value);
        return {
          ...prev,
          activityLevel: value,
          activityTimeRange: matched ? matched.timeRange : prev.activityTimeRange
        };
      }
      return { ...prev, [field]: value };
    });
    if (errors[field]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  // Toggle multi-select array for "Your Personal Nutrition Goals"
  const toggleNutritionGoal = (goal) => {
    beginNewDraftEdit();
    setFormData(prev => {
      const current = Array.isArray(prev.nutritionGoals) ? prev.nutritionGoals : [];
      const exists = current.includes(goal);
      const updated = exists ? current.filter(item => item !== goal) : [...current, goal];
      return { ...prev, nutritionGoals: updated };
    });
    if (errors.nutritionGoals) {
      setErrors(prev => {
        const next = { ...prev };
        delete next.nutritionGoals;
        return next;
      });
    }
  };

  // Toggle multi-select array for "What Physical Activities Do You Usually Do?"
  const togglePhysicalActivity = (activity) => {
    beginNewDraftEdit();
    setFormData(prev => {
      const current = Array.isArray(prev.physicalActivities) ? prev.physicalActivities : [];
      const noneOption = "I currently don't follow any regular physical activity";
      
      let updated;
      if (activity === noneOption) {
        // If selecting none, clear everything else and keep/toggle only this
        if (current.includes(noneOption)) {
          updated = [];
        } else {
          updated = [noneOption];
        }
      } else {
        // If selecting an active item, remove the "none" option
        const filtered = current.filter(item => item !== noneOption);
        if (filtered.includes(activity)) {
          updated = filtered.filter(item => item !== activity);
        } else {
          updated = [...filtered, activity];
        }
      }

      return {
        ...prev,
        physicalActivities: updated,
        // Clear other input if "Other physical activities" was deselected
        physicalActivitiesOther: updated.includes('Other physical activities') ? prev.physicalActivitiesOther : ''
      };
    });

    if (errors.physicalActivities) {
      setErrors(prev => {
        const next = { ...prev };
        delete next.physicalActivities;
        return next;
      });
    }
  };

  // Toggle multi-select array for "What Makes a Meal Special for You?"
  const toggleSpecialPreference = (item) => {
    beginNewDraftEdit();
    setFormData(prev => {
      const list = prev.specialMealPreferences || [];
      const exists = list.includes(item);
      const updated = exists ? list.filter(i => i !== item) : [...list, item];
      return { ...prev, specialMealPreferences: updated };
    });
  };

  // Per-step Validation Logic (3 clean steps)
  const validateStep = (stepNumber) => {
    const errs = {};

    if (stepNumber === 1) {
      if (!formData.fullName.trim()) {
        errs.fullName = 'Please enter your full name.';
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!formData.email.trim()) {
        errs.email = 'Please enter your email address.';
      } else if (!emailRegex.test(formData.email.trim())) {
        errs.email = 'Please enter a valid email address.';
      }

      const cleanPhone = formData.phone.replace(/[^0-9]/g, '');
      if (!formData.phone.trim()) {
        errs.phone = 'Please enter your mobile number.';
      } else if (cleanPhone.length < 10) {
        errs.phone = 'Please enter a valid 10-digit mobile number.';
      }

      if (!formData.dateOfBirth) {
        errs.dateOfBirth = 'Please select your date of birth.';
      } else {
        const selected = new Date(formData.dateOfBirth);
        const today = new Date();
        if (selected > today) {
          errs.dateOfBirth = 'Date of birth cannot be in the future.';
        }
      }

      const numHeight = Number(formData.heightCm);
      if (!formData.heightCm) {
        errs.heightCm = 'Please enter your height in cm.';
      } else if (isNaN(numHeight) || numHeight < 100 || numHeight > 250) {
        errs.heightCm = 'Height must be between 100 cm and 250 cm.';
      }

      const numWeight = Number(formData.currentWeight);
      if (!formData.currentWeight) {
        errs.currentWeight = 'Please enter your current weight in kg.';
      } else if (isNaN(numWeight) || numWeight <= 0) {
        errs.currentWeight = 'Weight must be a positive number.';
      }

      if (!formData.deliveryArea.trim()) {
        errs.deliveryArea = 'Please enter your delivery area or neighborhood.';
      }
    }

    if (stepNumber === 2) {
      if (!Array.isArray(formData.nutritionGoals) || formData.nutritionGoals.length === 0) {
        errs.nutritionGoals = 'Please select at least one personal nutrition goal.';
      }
      const activitiesList = Array.isArray(formData.physicalActivities) ? formData.physicalActivities : [];
      if (activitiesList.length === 0) {
        errs.physicalActivities = 'Please select at least one activity or state your current routine.';
      }
    }

    if (stepNumber === 3) {
      if (!formData.foodPreference) {
        errs.foodPreference = 'Please select your preferred diet.';
      }
      if (formData.hasAllergies === 'Yes' && !formData.allergiesDetail.trim()) {
        errs.allergiesDetail = 'Please tell us about your food allergies.';
      }
    }

    return errs;
  };

  // Step Navigation handlers with directional animation
  const handleNext = () => {
    const stepErrors = validateStep(currentStep);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }
    setErrors({});
    setSlideDirection('next');
    setCurrentStep(prev => Math.min(prev + 1, 3));
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  const handlePrevious = () => {
    setErrors({});
    setSlideDirection('prev');
    setCurrentStep(prev => Math.max(prev - 1, 1));
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Final Form Submission (Submits directly from Step 3)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const stepErrors = validateStep(3);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    const rawAge =
      formData.age !== '' && formData.age !== null && formData.age !== undefined
        ? Number(formData.age)
        : deriveAge(formData.dateOfBirth);
    const derivedAge =
      rawAge !== '' && rawAge !== null && !Number.isNaN(Number(rawAge))
        ? Number(rawAge)
        : undefined;

    const resolvedMetabolicSex =
      formData.gender === 'Male' || formData.gender === 'Female'
        ? formData.gender
        : (formData.metabolicSex || 'Female');

    const payload = {
      fullName: formData.fullName.trim(),
      email: formData.email.trim() || undefined,
      phone: formData.phone.trim(),
      dateOfBirth: formData.dateOfBirth || undefined,
      age: derivedAge,
      gender: formData.gender,
      metabolicSex: resolvedMetabolicSex,
      heightCm: Number(formData.heightCm),
      currentWeight: Number(formData.currentWeight),
      deliveryArea: formData.deliveryArea.trim() || undefined,
      city: formData.city.trim() || undefined,
      nutritionGoals: formData.nutritionGoals,
      fitnessGoal: formData.fitnessGoal,
      activityLevel: formData.activityLevel,
      activityTimeRange: formData.activityTimeRange || undefined,
      workoutFrequency: formData.workoutFrequency || undefined,
      physicalActivities: formData.physicalActivities,
      physicalActivitiesOther: formData.physicalActivitiesOther || undefined,
      foodPreference: formData.foodPreference,
      hasAllergies: formData.hasAllergies,
      allergiesDetail: formData.allergiesDetail || undefined,
      specialMealPreferences: formData.specialMealPreferences,
      hasMedicalConditions: formData.hasMedicalConditions,
      medicalConditionsDetail: formData.medicalConditionsDetail || undefined,
      prescribedDiet: formData.prescribedDiet,
      pregnantOrBreastfeeding: formData.pregnantOrBreastfeeding || undefined,
      additionalHealthNotes: formData.additionalHealthNotes || undefined,
      consent: true,
    };

    try {
      const data = await submitCustomerRequirement(payload, getOrCreateIdempotencyKey());
      const submissionId = data.submissionId;
      const claimToken = data.claimToken || null;
      const submittedWhatsappConsent = formData.whatsappConsent === true;
      let whatsappConsentRecorded = false;

      if (submittedWhatsappConsent) {
        try {
          await submitWhatsAppConsent(submissionId, {
            whatsappConsentAccepted: true,
            consentSource: 'WEB_POST_INTEREST_FORM',
            claimToken,
          });
          whatsappConsentRecorded = true;
        } catch (_) {
          whatsappConsentRecorded = false;
        }
      }

      skipDraftPersistRef.current = true;
      idempotencyKeyRef.current = null;

      try {
        sessionStorage.setItem('gpc_submission_id', submissionId);
        if (claimToken) {
          sessionStorage.setItem('gpc_claim_token', claimToken);
        }
        sessionStorage.setItem('gpc_requirement', JSON.stringify(data.requirement));
        sessionStorage.setItem('gpc_nutrition_estimate', JSON.stringify(data.nutritionEstimate));
        sessionStorage.setItem('gpc_form_data', JSON.stringify({
          fullName: formData.fullName,
          phone: formData.phone,
          deliveryArea: formData.deliveryArea,
          city: formData.city,
          nutritionGoals: formData.nutritionGoals,
          whatsappConsent: submittedWhatsappConsent,
          whatsappConsentRecorded,
        }));
        sessionStorage.setItem('goodplate_form_submitted', 'true');
        sessionStorage.removeItem('goodplate_form_draft');
        sessionStorage.removeItem('goodplate_form_step');
      } catch (_) {}

      setFormData(INITIAL_FORM_DATA);
      setCurrentStep(1);
      setErrors({});
      setIsSubmitting(false);
      navigate('/nutrition-profile', {
        state: {
          submission: {
            ...data.requirement,
            submissionId,
            claimToken,
            nutritionEstimate: data.nutritionEstimate,
            duplicate: Boolean(data.duplicate),
            whatsappConsent: submittedWhatsappConsent,
            whatsappConsentRecorded,
          },
        },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400 && err.details?.fieldErrors) {
          const rawFieldErrors = err.details.fieldErrors;
          const mappedFieldErrors = {
            ...rawFieldErrors,
            ...(rawFieldErrors.currentWeightKg && !rawFieldErrors.currentWeight
              ? { currentWeight: rawFieldErrors.currentWeightKg }
              : {}),
            ...(rawFieldErrors.dietaryPreference && !rawFieldErrors.foodPreference
              ? { foodPreference: rawFieldErrors.dietaryPreference }
              : {}),
          };
          const summary = Object.values(rawFieldErrors)
            .flat()
            .filter(Boolean)
            .join(' • ');
          setErrors({
            ...mappedFieldErrors,
            form: summary || err.message || 'Please correct the highlighted requirement fields.',
          });
          window.scrollTo({ top: 120, behavior: 'smooth' });
        } else if (err.status === 409) {
          setErrors({ form: 'This submission was already processed or conflicts with an earlier request. Please refresh and try again.' });
        } else if (err.status === 413) {
          setErrors({ form: 'Your submission is too large. Please shorten your notes and try again.' });
        } else if (err.status === 429) {
          setErrors({ form: 'Too many submissions. Please wait a moment and try again.' });
        } else {
          setErrors({ form: err.message || 'Submission failed. Please try again.' });
        }
      } else {
        setErrors({ form: 'Could not reach the server. Please check your connection and try again.' });
      }
      setIsSubmitting(false);
    }
  };

  // Welcoming Step Headers Metadata
  const stepsMetadata = [
    { number: 1, title: "Let's Begin", subtitle: "Getting to know you & physical baseline" },
    { number: 2, title: "Your Everyday Routine", subtitle: "How you move and spend your day" },
    { number: 3, title: "Your Food Story", subtitle: "Flavours, meal preferences & plate balance" },
  ];

  return (
    <div className="min-h-screen form-plaster-texture text-[#18181B] py-10 sm:py-16 relative overflow-hidden">
      
      {/* Subtle Ambient Mesh Glows */}
      <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-[#FFB800]/5 blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-20 left-0 w-96 h-96 rounded-full bg-[#F4A261]/10 blur-3xl pointer-events-none -z-10" />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 relative">

        {/* Top Back to Home Link */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <Link 
            to="/" 
            className="inline-flex items-center gap-2 text-xs font-bold text-zinc-600 hover:text-[#C96A32] transition-colors group btn-press"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>Return to Homepage</span>
          </Link>
          <span className="text-[11px] font-bold text-zinc-600 bg-white border border-[#E8D6BD] px-3.5 py-1 rounded-full shadow-xs">
            {stepsMetadata[currentStep - 1]?.title}
          </span>
        </div>

        {/* Page Title & Intro */}
        <div className="text-center space-y-3 mb-8 animate-page-enter">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E8D6BD] text-xs font-bold text-[#18181B] shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-[#C96A32]" />
            <span className="tracking-wide">GOOD PLATE CO. Personal Nutrition Assessment</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#18181B] font-display tracking-tight leading-tight">
            Tell Us About Your Routine
          </h1>
          <p className="text-sm sm:text-base text-zinc-600 max-w-xl mx-auto leading-relaxed">
            Understand your body before you transform your routine. Share your baseline measurements and eating preferences to calculate your personalized profile.
          </p>
        </div>

        {/* Step Progress Indicator (Clean 3-Step Journey) */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] p-4 sm:p-6 shadow-soft mb-8">
          <div className="grid grid-cols-3 gap-3 text-center">
            {stepsMetadata.map((step) => {
              const isActive = currentStep === step.number;
              const isCompleted = currentStep > step.number;
              return (
                <div key={step.number} className="space-y-2 flex flex-col items-center">
                  <div 
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl flex items-center justify-center text-xs font-bold transition-all duration-300 ${
                      isCompleted 
                        ? 'bg-emerald-500 text-white shadow-sm ring-2 ring-emerald-200'
                        : isActive
                        ? 'bg-[#F4A261] text-[#18181B] ring-4 ring-[#F4A261]/25 shadow-md scale-105'
                        : 'bg-zinc-100 text-zinc-400'
                    }`}
                  >
                    {isCompleted ? <Check className="w-5 h-5 stroke-[2.5]" /> : step.number}
                  </div>
                  <div>
                    <span className={`text-[11px] font-bold block leading-tight transition-colors duration-200 ${isActive ? 'text-[#C96A32]' : isCompleted ? 'text-zinc-800' : 'text-zinc-400'}`}>
                      {step.title}
                    </span>
                    <span className="hidden md:block text-[10px] text-zinc-400 mt-0.5">
                      {step.subtitle}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Linear Progress Bar with Smooth Motion */}
          <div className="w-full bg-zinc-100 h-2 rounded-full mt-5 overflow-hidden relative">
            <div 
              className="bg-gradient-to-r from-[#FCE8D5] via-[#F4A261] to-[#C96A32] h-full transition-all duration-500 ease-out"
              style={{ width: `${(currentStep / 3) * 100}%` }}
            />
          </div>
        </div>

        {/* Main Form Container Card */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-luxury p-6 sm:p-10 relative overflow-hidden">

          <form autoComplete="off" onSubmit={currentStep === 3 ? handleSubmit : (e) => { e.preventDefault(); handleNext(); }}>

            {/* Container with directional step transition */}
            <div key={currentStep} className={slideDirection === 'next' ? 'animate-step-next' : 'animate-step-prev'}>

              {/* =========================================================================
                  STEP 1: LET'S BEGIN
                  ========================================================================= */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="border-b border-[#E8D6BD]/70 pb-4">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#C96A32] uppercase tracking-wider mb-1">
                      <User className="w-4 h-4" />
                      <span>Let's Begin • Getting to Know You</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-[#18181B] font-display">
                      Getting to Know You
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                      Your contact details and physical baseline used to calculate your resting energy, body baseline, and daily nutritional balance.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Full Name */}
                    <div className="sm:col-span-2">
                      <label htmlFor="assessment-full-name" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        Full Name <span className="text-[#C96A32]">*</span>
                      </label>
                      <input
                        id="assessment-full-name"
                        name="fullName"
                        type="text"
                        value={formData.fullName}
                        onChange={(e) => handleChange('fullName', e.target.value)}
                        placeholder="e.g. Priya Sharma"
                        className={`w-full px-4 py-3.5 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                          errors.fullName ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                        }`}
                      />
                      {errors.fullName && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.fullName}</p>}
                    </div>

                    {/* Email */}
                    <div>
                      <label htmlFor="assessment-email" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        Email Address <span className="text-[#C96A32]">*</span>
                      </label>
                      <input
                        id="assessment-email"
                        name="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => handleChange('email', e.target.value)}
                        placeholder="priya@example.com"
                        className={`w-full px-4 py-3.5 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                          errors.email ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                        }`}
                      />
                      {errors.email && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.email}</p>}
                    </div>

                    {/* Mobile Number */}
                    <div>
                      <label htmlFor="assessment-phone" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        Mobile Number <span className="text-[#C96A32]">*</span>
                      </label>
                      <input
                        id="assessment-phone"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => handleChange('phone', e.target.value)}
                        placeholder="e.g. 9876543210"
                        className={`w-full px-4 py-3.5 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                          errors.phone ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                        }`}
                      />
                      {errors.phone && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.phone}</p>}
                    </div>

                    {/* Date of Birth (No age restriction, future dates prevented) */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="assessment-dob" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider">
                          When is your birthday? <span className="text-[#C96A32]">*</span>
                        </label>
                        {formData.age !== '' && (
                          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                            Age: {formData.age} yrs
                          </span>
                        )}
                      </div>
                      <input
                        id="assessment-dob"
                        name="dateOfBirth"
                        type="date"
                        max={new Date().toISOString().split('T')[0]}
                        value={formData.dateOfBirth}
                        onChange={(e) => {
                          const val = e.target.value;
                          const derived = deriveAge(val);
                          setFormData(prev => ({ ...prev, dateOfBirth: val, age: derived }));
                          if (errors.dateOfBirth) {
                            setErrors(prev => {
                              const next = { ...prev };
                              delete next.dateOfBirth;
                              return next;
                            });
                          }
                        }}
                        className={`w-full px-4 py-3.5 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                          errors.dateOfBirth ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                        }`}
                      />
                      {errors.dateOfBirth && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.dateOfBirth}</p>}
                    </div>

                    {/* Gender Selection */}
                    <div>
                      <label htmlFor="assessment-gender" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        Gender Identity <span className="text-[#C96A32]">*</span>
                      </label>
                      <select
                        id="assessment-gender"
                        name="gender"
                        value={formData.gender}
                        onChange={(e) => {
                          const val = e.target.value;
                          handleChange('gender', val);
                          if (val === 'Male' || val === 'Female') {
                            handleChange('metabolicSex', val);
                          }
                        }}
                        className="w-full px-4 py-3.5 rounded-2xl border border-[#E8D6BD] text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition"
                      >
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Non-Binary">Non-Binary</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>

                    {/* Optional Physiological Input for Mifflin-St Jeor Calculation if Non-Binary / Prefer not to say */}
                    {(formData.gender === 'Non-Binary' || formData.gender === 'Prefer not to say') && (
                      <div className="sm:col-span-2 p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs space-y-2 animate-fadeIn">
                        <label className="block font-bold text-amber-900 uppercase tracking-wider text-[11px]">
                          Physiological Formula Reference for BMR Estimation
                        </label>
                        <p className="text-zinc-600 text-[11px] leading-relaxed">
                          Mifflin-St Jeor metabolic calculations use sex-specific biological coefficients (+5 for male baseline or -161 for female baseline). Please choose which calculation reference you prefer:
                        </p>
                        <div className="flex gap-4 pt-1">
                          <label className="flex items-center gap-2 cursor-pointer font-semibold text-zinc-800">
                            <input
                              type="radio"
                              name="metabolicSex"
                              value="Female"
                              checked={formData.metabolicSex === 'Female'}
                              onChange={() => handleChange('metabolicSex', 'Female')}
                              className="text-[#C96A32] focus:ring-[#F4A261]"
                            />
                            <span>Female Equation Baseline</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer font-semibold text-zinc-800">
                            <input
                              type="radio"
                              name="metabolicSex"
                              value="Male"
                              checked={formData.metabolicSex === 'Male'}
                              onChange={() => handleChange('metabolicSex', 'Male')}
                              className="text-[#C96A32] focus:ring-[#F4A261]"
                            />
                            <span>Male Equation Baseline</span>
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Height (cm) */}
                    <div>
                      <label htmlFor="assessment-height" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        Height (cm) <span className="text-[#C96A32]">*</span>
                      </label>
                      <input
                        id="assessment-height"
                        name="heightCm"
                        type="number"
                        min="50"
                        max="250"
                        value={formData.heightCm}
                        onChange={(e) => handleChange('heightCm', e.target.value)}
                        placeholder="e.g. 168"
                        className={`w-full px-4 py-3.5 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                          errors.heightCm ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                        }`}
                      />
                      {errors.heightCm && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.heightCm}</p>}
                    </div>

                    {/* Current Weight (kg) */}
                    <div>
                      <label htmlFor="assessment-weight" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        Current Weight (kg) <span className="text-[#C96A32]">*</span>
                      </label>
                      <input
                        id="assessment-weight"
                        name="currentWeight"
                        type="number"
                        min="20"
                        max="300"
                        step="0.5"
                        value={formData.currentWeight}
                        onChange={(e) => handleChange('currentWeight', e.target.value)}
                        placeholder="e.g. 64"
                        className={`w-full px-4 py-3.5 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                          errors.currentWeight ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                        }`}
                      />
                      {errors.currentWeight && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.currentWeight}</p>}
                    </div>

                    {/* Delivery Locality */}
                    <div>
                      <label htmlFor="assessment-delivery-area" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        Delivery Area / Locality <span className="text-[#C96A32]">*</span>
                      </label>
                      <input
                        id="assessment-delivery-area"
                        name="deliveryArea"
                        type="text"
                        value={formData.deliveryArea}
                        onChange={(e) => handleChange('deliveryArea', e.target.value)}
                        placeholder="e.g. Indiranagar, HSR Layout, Whitefield"
                        className={`w-full px-4 py-3.5 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                          errors.deliveryArea ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                        }`}
                      />
                      {errors.deliveryArea && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.deliveryArea}</p>}
                    </div>

                    {/* City */}
                    <div>
                      <label htmlFor="assessment-city" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                        City
                      </label>
                      <input
                        id="assessment-city"
                        name="city"
                        type="text"
                        value={formData.city}
                        onChange={(e) => handleChange('city', e.target.value)}
                        className="w-full px-4 py-3.5 rounded-2xl border border-[#E8D6BD] text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition"
                      />
                    </div>

                  </div>
                </div>
              )}


              {/* =========================================================================
                  STEP 2: YOUR EVERYDAY ROUTINE (RESTORED FROM BACKUP + CONVERSATIONAL OPTIONS)
                  ========================================================================= */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="border-b border-[#E8D6BD]/70 pb-4">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#C96A32] uppercase tracking-wider mb-1">
                      <Activity className="w-4 h-4" />
                      <span>Your Everyday Routine • Movement & Lifestyle</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-[#18181B] font-display">
                      Your Everyday Routine
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                      Understanding how you move, exercise, and spend your workday helps tailor appropriate portions and caloric distribution.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    
                    {/* Your Personal Nutrition Goals (Multi-Select Checkboxes) */}
                    <div className="sm:col-span-2 space-y-3 p-5 sm:p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C96A32] uppercase tracking-wider">
                            <Heart className="w-3.5 h-3.5 fill-[#FCE8D5] text-[#C96A32]" />
                            <span>Your Personal Nutrition Goals</span>
                          </div>
                          <span className="text-[11px] font-semibold text-[#C96A32] bg-[#FFF5EB] border border-[#F4A261]/40 px-2.5 py-0.5 rounded-full">
                            Select all that apply
                          </span>
                        </div>
                        <h3 className="text-xl sm:text-2xl font-extrabold text-[#18181B] font-display leading-snug">
                          What Would You Like Your Food Choices to Help You With?
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed max-w-2xl">
                          Everyone has different health and nutrition goals. Tell us what you would like to focus on so we can make your nutrition experience more personal.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {[
                          'Reaching My Weight Goals',
                          'Getting Better Nutrition',
                          'Improving Digestion',
                          'Supporting My Fitness Goals',
                          'Developing Healthier Food Habits',
                          'Maintaining a Balanced Lifestyle'
                        ].map((goal) => {
                          const isSelected = Array.isArray(formData.nutritionGoals) && formData.nutritionGoals.includes(goal);
                          return (
                            <label
                              key={goal}
                              className={`p-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 btn-press ${
                                isSelected
                                  ? 'bg-[#FCE8D5]/80 border-[#F4A261] text-[#18181B] shadow-sm ring-1 ring-[#F4A261]'
                                  : 'bg-[#FFF9F0]/30 text-zinc-700 border-[#E8D6BD] hover:bg-white hover:border-[#F4A261]/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleNutritionGoal(goal)}
                                className="sr-only"
                              />
                              <span className="text-xs sm:text-sm font-bold leading-snug">{goal}</span>
                              <span
                                aria-hidden="true"
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected ? 'bg-[#F4A261] text-[#18181B]' : 'border border-[#E8D6BD] bg-white'
                                }`}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {errors.nutritionGoals && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.nutritionGoals}</p>}
                    </div>

                    {/* Activity Level — Everyday Movement with Time Ranges */}
                    <div className="flex flex-col justify-between">
                      <label htmlFor="assessment-activity-level" className="block text-xs font-bold text-zinc-700 tracking-wide mb-1.5">
                        How active are you during a usual day?
                      </label>
                      <select
                        id="assessment-activity-level"
                        name="activityLevel"
                        value={formData.activityLevel}
                        onChange={(e) => handleChange('activityLevel', e.target.value)}
                        className="w-full px-4 py-3.5 rounded-2xl border border-[#E8D6BD] text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition"
                      >
                        {ACTIVITY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Workout Frequency — Exercise Routine */}
                    <div className="flex flex-col justify-between">
                      <label htmlFor="assessment-workout-frequency" className="block text-xs font-bold text-zinc-700 tracking-wide mb-1.5">
                        How often do you make time for exercise?
                      </label>
                      <select
                        id="assessment-workout-frequency"
                        name="workoutFrequency"
                        value={formData.workoutFrequency}
                        onChange={(e) => handleChange('workoutFrequency', e.target.value)}
                        className="w-full px-4 py-3.5 rounded-2xl border border-[#E8D6BD] text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition"
                      >
                        <option value="No Exercise">I don't exercise regularly.</option>
                        <option value="Once in a while">Once in a while.</option>
                        <option value="1–2 Days/Week">1–2 days a week.</option>
                        <option value="3–4 Days/Week">3–4 days a week.</option>
                        <option value="5–6 Days/Week">5 or more days a week.</option>
                      </select>
                    </div>

                    {/* What Physical Activities Do You Usually Do? */}
                    <div className="sm:col-span-2 space-y-3 p-5 sm:p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-base sm:text-lg font-bold text-[#18181B] font-display">
                            What Physical Activities Do You Usually Do?
                          </label>
                          <span className="text-[11px] font-semibold text-[#C96A32] bg-[#FFF5EB] border border-[#F4A261]/40 px-2.5 py-0.5 rounded-full">
                            Select all that apply
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed max-w-2xl">
                          Tell us about the activities you engage in during a typical week so we can better understand your movement and lifestyle.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {[
                          'Walking',
                          'Gym or strength training',
                          'Yoga or stretching',
                          'Running, jogging or cycling',
                          'Sports or recreational activities',
                          'Dance, Zumba or fitness classes',
                          'Mostly sitting with little physical activity',
                          'Other physical activities',
                          "I currently don't follow any regular physical activity"
                        ].map((activity) => {
                          const currentList = Array.isArray(formData.physicalActivities) ? formData.physicalActivities : [];
                          const isSelected = currentList.includes(activity);
                          return (
                            <button
                              key={activity}
                              type="button"
                              onClick={() => togglePhysicalActivity(activity)}
                              className={`p-3.5 rounded-2xl border text-left transition-all duration-200 btn-press flex items-center justify-between gap-3 ${
                                isSelected
                                  ? 'bg-[#FCE8D5]/80 border-[#F4A261] text-[#18181B] shadow-sm ring-1 ring-[#F4A261]'
                                  : 'bg-[#FFF9F0]/30 text-zinc-700 border-[#E8D6BD] hover:bg-white hover:border-[#F4A261]/50'
                              }`}
                            >
                              <span className="text-xs sm:text-sm font-semibold leading-snug">{activity}</span>
                              <div
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected ? 'bg-[#F4A261] text-[#18181B]' : 'border border-[#E8D6BD] bg-white'
                                }`}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Optional text input when 'Other physical activities' is selected */}
                      {Array.isArray(formData.physicalActivities) && formData.physicalActivities.includes('Other physical activities') && (
                        <div className="pt-2 animate-fadeIn">
                          <label htmlFor="assessment-physical-activities-other" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                            Please specify other physical activities (Optional)
                          </label>
                          <input
                            id="assessment-physical-activities-other"
                            name="physicalActivitiesOther"
                            type="text"
                            value={formData.physicalActivitiesOther || ''}
                            onChange={(e) => handleChange('physicalActivitiesOther', e.target.value)}
                            placeholder="e.g. Swimming, Martial arts, Trekking, Pilates..."
                            className="w-full px-4 py-3 rounded-2xl border border-[#E8D6BD] text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition"
                          />
                        </div>
                      )}

                      {errors.physicalActivities && (
                        <p className="text-xs text-red-600 mt-1 font-semibold">{errors.physicalActivities}</p>
                      )}
                    </div>

                  </div>
                </div>
              )}


              {/* =========================================================================
                  STEP 3: YOUR FOOD STORY (PALATE, PREFERENCES & BALANCED ROTATION)
                  ========================================================================= */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="border-b border-[#E8D6BD]/70 pb-4">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#C96A32] uppercase tracking-wider mb-1">
                      <Utensils className="w-4 h-4" />
                      <span>Your Food Story • Flavours & Meal Preferences</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-[#18181B] font-display">
                      Your Food Story
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                      Tell us what you love on your plate, how you enjoy your flavours, and your dietary preferences.
                    </p>
                  </div>

                  {/* Dietary Foundation: Vegetarian vs Non-Vegetarian */}
                  <div className="space-y-3">
                    <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider">
                      Dietary Foundation <span className="text-[#C96A32]">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => handleChange('foodPreference', 'Vegetarian')}
                        className={`p-5 rounded-3xl border-2 text-left transition-all btn-press ${
                          formData.foodPreference === 'Vegetarian'
                            ? 'border-emerald-600 bg-emerald-50/70 text-[#18181B] shadow-md ring-2 ring-emerald-200'
                            : 'border-[#E8D6BD] bg-white text-zinc-700 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-base font-display">Vegetarian</span>
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                            formData.foodPreference === 'Vegetarian' ? 'bg-emerald-600 text-white' : 'bg-zinc-100 text-zinc-400'
                          }`}>
                            ✓
                          </div>
                        </div>
                        <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
                          100% wholesome vegetarian recipes, lentils, fresh paneer, seasonal vegetables, and rich plant nutrition.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleChange('foodPreference', 'Non-Vegetarian')}
                        className={`p-5 rounded-3xl border-2 text-left transition-all btn-press ${
                          formData.foodPreference === 'Non-Vegetarian'
                            ? 'border-[#F4A261] bg-[#FCE8D5]/60 text-[#18181B] shadow-md ring-2 ring-[#F4A261]/40'
                            : 'border-[#E8D6BD] bg-white text-zinc-700 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-base font-display">Non-Vegetarian</span>
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                            formData.foodPreference === 'Non-Vegetarian' ? 'bg-[#F4A261] text-[#18181B]' : 'bg-zinc-100 text-zinc-400'
                          }`}>
                            ✓
                          </div>
                        </div>
                        <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
                          A balanced rotation featuring 4 non-vegetarian days and 3 vegetarian days for variety, nourishment, and flavour.
                        </p>
                      </button>
                    </div>

                    {/* Exact Weekly Meal Distribution Note & Visual Chips (Wed, Fri, Sat, Sun Non-Veg; Mon, Tue, Thu Veg) */}
                    <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-2.5">
                      <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-[#C96A32]">
                        <Info className="w-4 h-4 shrink-0" />
                        <span>Weekly Meal Distribution</span>
                      </div>
                      <p className="text-xs text-zinc-700 leading-relaxed font-medium">
                        {formData.foodPreference === 'Non-Vegetarian' 
                          ? 'Enjoy a thoughtful weekly mix of 4 non-vegetarian days (Wednesday, Friday, Saturday, Sunday) and 3 vegetarian days (Monday, Tuesday, Thursday), bringing variety to your plate throughout the week.'
                          : 'Your entire weekly meal plan will be vegetarian, with thoughtfully prepared vegetarian meals throughout the week.'
                        }
                      </p>

                      {/* Compact Visual Schedule Display */}
                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 pt-1 text-center">
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => {
                          const isNonVeg = formData.foodPreference === 'Non-Vegetarian' && (idx === 2 || idx === 4 || idx === 5 || idx === 6);
                          return (
                            <div 
                              key={day} 
                              className={`px-0.5 py-1.5 sm:p-1.5 rounded-xl border text-[10px] sm:text-[11px] font-bold ${
                                isNonVeg 
                                  ? 'bg-[#FCE8D5] border-[#F4A261]/60 text-[#C96A32]' 
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              }`}
                            >
                              <div className="text-[9px] sm:text-[10px] text-zinc-500 font-semibold">{day}</div>
                              <div className="font-extrabold mt-0.5 leading-tight">{isNonVeg ? 'Non-Veg' : 'Veg'}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {errors.foodPreference && <p className="text-xs text-red-600 mt-1 font-semibold">{errors.foodPreference}</p>}
                  </div>

                  {/* Food Allergies: Yes / No Toggle + Conditional Textarea */}
                  <div className="space-y-3 pt-1">
                    <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider">
                      Do you have any food allergies? <span className="text-[#C96A32]">*</span>
                    </label>
                    <div className="flex gap-4">
                      {['No', 'Yes'].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleChange('hasAllergies', opt)}
                          className={`px-8 py-3 rounded-2xl border text-xs font-bold transition-all btn-press ${
                            formData.hasAllergies === opt
                              ? 'border-[#F4A261] bg-[#FCE8D5] text-[#18181B] ring-1 ring-[#F4A261]'
                              : 'border-[#E8D6BD] bg-white text-zinc-700 hover:bg-zinc-50'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {formData.hasAllergies === 'Yes' && (
                      <div className="pt-2 animate-fadeIn space-y-1">
                        <label htmlFor="assessment-allergies-detail" className="block text-xs font-bold text-zinc-700 uppercase tracking-wider">
                          Please tell us about your food allergies <span className="text-[#C96A32]">*</span>
                        </label>
                        <textarea
                          id="assessment-allergies-detail"
                          name="allergiesDetail"
                          rows={2}
                          value={formData.allergiesDetail}
                          onChange={(e) => handleChange('allergiesDetail', e.target.value)}
                          placeholder="e.g. Peanuts, shellfish, tree nuts, specific mustard varieties, etc."
                          className={`w-full px-4 py-3 rounded-2xl border text-sm font-medium bg-[#FFF9F0]/30 focus:outline-none focus:ring-2 focus:ring-[#F4A261] focus:bg-white transition ${
                            errors.allergiesDetail ? 'border-red-500 bg-red-50/30' : 'border-[#E8D6BD]'
                          }`}
                        />
                        {errors.allergiesDetail && <p className="text-xs text-red-600 font-semibold">{errors.allergiesDetail}</p>}
                      </div>
                    )}
                  </div>

                  {/* Task 7: WHAT MAKES A MEAL SPECIAL FOR YOU? (Interactive Experience) */}
                  <div className="space-y-2 pt-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider">
                        What Makes a Meal Special for You?
                      </label>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        Everyone has their own idea of a perfect plate. Tell us what you enjoy, and let us understand your food preferences a little better.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                      {[
                        'Comforting & familiar flavours',
                        'Light & refreshing meals',
                        'Traditional Indian favourites',
                        'A little spice & bold flavours',
                        'Exploring regional cuisines',
                        'Trying something new'
                      ].map((item) => {
                        const isSelected = formData.specialMealPreferences?.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => toggleSpecialPreference(item)}
                            className={`p-3.5 rounded-2xl text-left border transition-all btn-press ${
                              isSelected 
                                ? 'bg-[#FCE8D5] border-[#F4A261] text-[#18181B] shadow-sm ring-1 ring-[#F4A261]' 
                                : 'bg-white text-zinc-700 border-[#E8D6BD] hover:bg-zinc-50'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold">{item}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#C96A32] shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Responsible Suitability Note */}
                  <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/90 text-xs text-zinc-600 flex items-start gap-3">
                    <Info className="w-5 h-5 text-zinc-500 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Responsible Suitability Note:</strong> GOOD PLATE CO. is a personalised lifestyle nutrition program focused on wholesome everyday wellness. It is not intended to diagnose, treat, cure, or replace clinical medical advice or specialised medical diets.
                    </p>
                  </div>

                  {/* Optional WhatsApp Communication Consent */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft">
                    <label htmlFor="assessment-whatsapp-consent" className="flex items-start sm:items-center gap-3.5 cursor-pointer group">
                      <input
                        id="assessment-whatsapp-consent"
                        name="whatsappConsent"
                        type="checkbox"
                        checked={formData.whatsappConsent}
                        onChange={(e) => handleChange('whatsappConsent', e.target.checked)}
                        className="mt-0.5 sm:mt-0 w-4 h-4 rounded accent-[#F4A261] text-[#C96A32] focus:ring-2 focus:ring-[#F4A261] border-[#E8D6BD] cursor-pointer transition-colors shrink-0"
                      />
                      <div className="text-xs sm:text-sm text-zinc-700 leading-relaxed select-none">
                        <span className="font-semibold text-[#18181B] group-hover:text-[#C96A32] transition-colors block">
                          I agree to let GOOD PLATE contact me via WhatsApp, phone, or email to discuss my nutrition profile and mindful eating options.
                        </span>
                        <span className="text-[11px] text-zinc-500 block mt-0.5">
                          Optional. You can continue with your assessment either way.
                        </span>
                      </div>
                    </label>
                  </div>

                </div>
              )}

            </div>

            {errors.form && (
              <div className="mt-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {errors.form}
              </div>
            )}

            {/* Navigation Buttons (Back, Next, Submit directly from Step 3) */}
            <div className="border-t border-[#E8D6BD]/70 pt-6 mt-8 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 sm:gap-4">
              {currentStep > 1 ? (
                <button
                  type="button"
                  onClick={handlePrevious}
                  className="w-full sm:w-auto px-7 py-3.5 rounded-2xl border border-[#E8D6BD] bg-white text-zinc-700 hover:bg-zinc-50 text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs btn-press"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{currentStep === 2 ? "Back: Let's Begin" : "Back: Everyday Routine"}</span>
                </button>
              ) : (
                <Link
                  to="/"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-2xl border border-[#E8D6BD] bg-white text-zinc-700 hover:bg-zinc-50 text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs btn-press"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Homepage</span>
                </Link>
              )}

              {currentStep === 1 && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-sm font-bold shadow-brand hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer group btn-press"
                >
                  <span>Next: Your Everyday Routine</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
              )}

              {currentStep === 2 && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-sm font-bold shadow-brand hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer group btn-press"
                >
                  <span>Next: Your Food Story</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
              )}

              {currentStep === 3 && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-sm font-bold shadow-brand hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 group btn-press"
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 animate-spin" />
                      Analyzing Your Profile...
                    </span>
                  ) : (
                    <>
                      <span>Analyze & View Nutrition Profile</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              )}
            </div>

          </form>

        </div>

      </div>
    </div>
  );
}
