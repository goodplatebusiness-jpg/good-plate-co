import React, { useEffect, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { 
  CheckCircle2, Sparkles, Heart, ArrowLeft, ArrowRight, Home, 
  MessageSquare, ShieldCheck, Activity, Phone, Clock, Compass, AlertCircle
} from 'lucide-react';
import { ApiError, fetchCustomerRequirement } from '../utils/apiClient';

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

export default function ConfirmationPage() {
  const location = useLocation();

  const routerCustomer = location.state?.customer || null;
  const submissionId = (() => {
    const fromState = routerCustomer?.submissionId || routerCustomer?.id;
    if (fromState) return fromState;
    try {
      return sessionStorage.getItem('gpc_submission_id') || null;
    } catch (_) {
      return null;
    }
  })();

  const claimToken = (() => {
    if (routerCustomer?.claimToken) return routerCustomer.claimToken;
    try {
      return sessionStorage.getItem('gpc_claim_token') || null;
    } catch (_) {
      return null;
    }
  })();

  const cachedFormData = readSessionJson('gpc_form_data');

  const [requirement, setRequirement] = useState(() => {
    if (routerCustomer) return routerCustomer;
    return readSessionJson('gpc_requirement');
  });
  const [hasVerifiedWhatsAppConsent, setHasVerifiedWhatsAppConsent] = useState(false);
  const [isLoading, setIsLoading] = useState(Boolean(submissionId));
  const [errorState, setErrorState] = useState(() => {
    if (!submissionId) {
      return {
        type: 'MISSING_ID',
        title: 'Assessment Reference Missing',
        message: 'We could not find an active assessment reference. Please complete the assessment form first.',
      };
    }
    return null;
  });
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!submissionId) {
      setIsLoading(false);
      setRequirement(null);
      setErrorState({
        type: 'MISSING_ID',
        title: 'Assessment Reference Missing',
        message: 'We could not find an active assessment reference. Please complete the assessment form first.',
      });
      return;
    }

    let cancelled = false;

    const loadConfirmation = async () => {
      setIsLoading(true);
      setErrorState(null);

      try {
        const data = await fetchCustomerRequirement(submissionId, claimToken);
        if (cancelled) return;

        const nextReq = data?.requirement || null;
        const verifiedConsent = Boolean(
          data?.whatsappConsentAccepted === true ||
            data?.whatsappConsent?.status === 'GRANTED' ||
            data?.whatsAppConsent?.status === 'GRANTED' ||
            nextReq?.whatsappConsentAccepted === true ||
            nextReq?.whatsappConsent?.status === 'GRANTED' ||
            nextReq?.whatsAppConsent?.status === 'GRANTED'
        );
        setRequirement(nextReq);
        setHasVerifiedWhatsAppConsent(verifiedConsent);
        setIsLoading(false);

        try {
          sessionStorage.setItem('gpc_submission_id', submissionId);
          if (nextReq) sessionStorage.setItem('gpc_requirement', JSON.stringify(nextReq));
        } catch (_) {}
      } catch (err) {
        if (cancelled) return;
        setRequirement(null);
        if (err instanceof ApiError && err.status > 0) {
          if (err.status === 401 || err.status === 403) {
            setErrorState({
              type: 'AUTH_ERROR',
              title: 'Session Expired or Unauthorized',
              message: err.message || 'Your assessment session has expired or could not be verified. Please start a new assessment.',
            });
          } else if (err.status === 404) {
            setErrorState({
              type: 'NOT_FOUND',
              title: 'Assessment Not Found',
              message: 'We could not find this confirmation record. Please start a new assessment.',
            });
          } else if (err.status === 429) {
            setErrorState({
              type: 'RATE_LIMIT',
              title: 'Too Many Requests',
              message: 'Please wait a moment and try loading your confirmation details again.',
            });
          } else {
            setErrorState({
              type: 'SERVER_ERROR',
              title: 'Unable to Load Confirmation',
              message: err.message || 'We could not retrieve your confirmation details from the server. Please try again.',
            });
          }
        } else {
          setErrorState({
            type: 'NETWORK_ERROR',
            title: 'Backend Unavailable',
            message: 'Could not reach the server to load your confirmation details. Please check your connection and try again.',
          });
        }
        setIsLoading(false);
      }
    };

    loadConfirmation();
    return () => {
      cancelled = true;
    };
  }, [submissionId, claimToken, retryTick]);

  const customer = requirement
    ? {
        ...(cachedFormData || {}),
        ...requirement,
        id: requirement.id || submissionId,
        fitnessGoal: FITNESS_GOAL_LABELS[requirement.fitnessGoal] || requirement.fitnessGoal,
        nutritionGoals:
          Array.isArray(requirement.nutritionGoals) && requirement.nutritionGoals.length > 0
            ? requirement.nutritionGoals
            : (cachedFormData?.nutritionGoals || []),
      }
    : null;

  if (isLoading && !customer) {
    return (
      <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-16 sm:py-24 flex items-center justify-center relative overflow-hidden">
        <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 relative">
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-luxury p-8 sm:p-12 text-center space-y-4">
            <Sparkles className="w-10 h-10 text-[#C96A32] mx-auto animate-spin" />
            <h2 className="text-xl font-bold font-display">Loading Confirmation Details...</h2>
            <p className="text-xs sm:text-sm text-zinc-600">
              Retrieving your submitted assessment record securely.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (errorState || !customer) {
    const canRetry = errorState?.type === 'NETWORK_ERROR' || errorState?.type === 'SERVER_ERROR' || errorState?.type === 'RATE_LIMIT';
    return (
      <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-16 sm:py-24 flex items-center justify-center relative overflow-hidden">
        <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 relative">
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-luxury p-8 sm:p-12 text-center space-y-5">
            <AlertCircle className="w-10 h-10 text-[#C96A32] mx-auto" />
            <h2 className="text-2xl font-bold font-display">
              {errorState?.title || 'Confirmation Unavailable'}
            </h2>
            <p className="text-xs sm:text-sm max-w-md mx-auto text-zinc-600 leading-relaxed">
              {errorState?.message || 'We could not load your confirmation details. Please complete your assessment again.'}
            </p>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              {canRetry && (
                <button
                  type="button"
                  onClick={() => setRetryTick((t) => t + 1)}
                  className="px-6 py-3 rounded-2xl border border-[#E8D6BD] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  Try Again
                </button>
              )}
              <Link
                to="/assessment"
                className="px-6 py-3 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-xs font-bold shadow-brand transition"
              >
                Start New Assessment
              </Link>
              <Link
                to="/"
                className="px-6 py-3 rounded-2xl border border-[#E8D6BD] bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-bold shadow-xs transition"
              >
                Return to Homepage
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-16 sm:py-24 flex items-center justify-center relative overflow-hidden">
      
      {/* Decorative Subtle Ambient Glows */}
      <div className="absolute top-1/4 -right-24 w-96 h-96 rounded-full bg-[#FFB800]/10 blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-1/4 -left-24 w-96 h-96 rounded-full bg-[#F4A261]/10 blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/2 left-1/3 w-80 h-80 rounded-full bg-emerald-500/5 blur-3xl pointer-events-none -z-10" />

      <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 relative">
        
        {/* Main Confirmation Card */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-luxury p-8 sm:p-12 text-center space-y-8 relative overflow-hidden">
          
          {/* Top Brand Ornament */}
          <div className="flex justify-center">
            <div className="relative">
              <div className="w-20 h-20 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-soft">
                <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
              </div>
              <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#FFB800] text-black flex items-center justify-center text-xs font-bold shadow-sm">
                ✦
              </span>
            </div>
          </div>

          {/* Exact Headings & Supporting Message */}
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#18181B] font-display tracking-tight leading-tight">
              Welcome to the <span className="sm:whitespace-nowrap">GOOD PLATE CO.</span> Journey.
            </h1>

            <p className="text-base text-zinc-700 leading-relaxed max-w-lg mx-auto font-normal">
              {hasVerifiedWhatsAppConsent
                ? 'Thank you for taking the first step. We have noted your interest in GOOD PLATE CO. Our team will contact you through WhatsApp to discuss your nutrition profile, understand your requirements, and guide you through the next steps.'
                : 'Thank you for taking the first step. We have noted your interest in GOOD PLATE CO. Our team will review your nutrition profile and follow up through the appropriate channels.'}
            </p>
          </div>

          {/* Customer Summary Confirmation Box */}
          <div className="p-6 sm:p-7 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-left text-xs sm:text-sm space-y-4">
            <div className="flex items-center justify-between border-b border-[#E8D6BD]/60 pb-3">
              <span className="font-extrabold text-zinc-800 uppercase tracking-wider text-xs">
                Recorded Assessment Summary
              </span>
              <span className="text-emerald-800 font-bold flex items-center gap-1.5 bg-emerald-100/80 px-3 py-1 rounded-full border border-emerald-300 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                Profile Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <span className="text-zinc-600 block text-xs font-bold uppercase tracking-wider">Customer Name:</span>
                <strong className="text-base text-[#18181B] font-bold block mt-0.5 font-display">{customer.fullName}</strong>
              </div>

              <div>
                <span className="text-zinc-600 block text-xs font-bold uppercase tracking-wider">Contact Channel:</span>
                <strong className="text-sm text-[#18181B] block mt-0.5 font-bold">
                  {hasVerifiedWhatsAppConsent
                    ? (customer.phone ? `WhatsApp (${customer.phone})` : 'WhatsApp Outreach')
                    : 'Team Follow-up'}
                </strong>
              </div>

              <div>
                <span className="text-zinc-600 block text-xs font-bold uppercase tracking-wider">Nutrition Goals:</span>
                {Array.isArray(customer.nutritionGoals) && customer.nutritionGoals.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {customer.nutritionGoals.map((goal) => (
                      <span
                        key={goal}
                        className="inline-block px-2.5 py-1 rounded-full bg-[#FCE8D5] text-[#C96A32] border border-[#F4A261]/40 font-bold text-[11px]"
                      >
                        {goal}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="inline-block mt-1 px-3 py-1 rounded-full bg-[#FCE8D5] text-[#C96A32] border border-[#F4A261]/40 font-bold text-xs">
                    {customer.nourishmentGoal || customer.fitnessGoal || 'General Wellness'}
                  </span>
                )}
              </div>

              <div>
                <span className="text-zinc-600 block text-xs font-bold uppercase tracking-wider">Delivery Locality:</span>
                <span className="text-sm text-zinc-800 font-semibold block mt-1">
                  {customer.deliveryArea ? `${customer.deliveryArea}, ${customer.city || 'Bengaluru'}` : (customer.city || 'Bengaluru')}
                </span>
              </div>
            </div>
          </div>

          {/* What Happens Next Roadmap — High Contrast & Clear Typography */}
          <div className="space-y-3.5 text-left">
            <h3 className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider">
              What to Expect Next:
            </h3>

            <div className="space-y-3">
              <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#E8D6BD]/80 shadow-xs flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-[#18181B] text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 font-display shadow-xs">
                  1
                </div>
                <div className="space-y-1">
                  <strong className="text-[#18181B] text-sm sm:text-base block font-display font-bold">
                    {hasVerifiedWhatsAppConsent ? 'Personal WhatsApp Outreach' : 'Personalised Follow-up'}
                  </strong>
                  <span className="text-sm text-zinc-800 leading-relaxed block font-medium">
                    {hasVerifiedWhatsAppConsent
                      ? 'Our wellness team will connect with you on WhatsApp to discuss your nutrition targets, food preferences, and answer your questions.'
                      : 'Our team will review your nutrition profile, understand your requirements, and guide you through the next steps.'}
                  </span>
                </div>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#E8D6BD]/80 shadow-xs flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-[#18181B] text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 font-display shadow-xs">
                  2
                </div>
                <div className="space-y-1">
                  <strong className="text-[#18181B] text-sm sm:text-base block font-display font-bold">Everyday Routine Alignment</strong>
                  <span className="text-sm text-zinc-800 leading-relaxed block font-medium">We guide you on structuring meal timings and food choices that honor your biological profile and workday schedule.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Final Brand Tagline */}
          <div className="bg-[#FFF5EB] py-5 px-6 sm:px-8 rounded-2xl border border-[#F4A261]/40 shadow-xs space-y-1">
            <p className="text-lg sm:text-2xl font-bold text-[#18181B] font-display leading-snug tracking-tight">
              More Than Food, It&apos;s a Feeling.
            </p>
            <p className="text-lg sm:text-2xl font-bold text-[#C96A32] font-display italic leading-snug tracking-tight">
              More Than Nutrition, It&apos;s a Way of Life.
            </p>
          </div>

          {/* Action Buttons with Back to Profile & Return to Homepage */}
          <div className="pt-2 flex flex-col-reverse sm:flex-row items-center justify-center gap-3.5">
            <Link
              to="/nutrition-profile"
              state={{ submission: customer }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl border border-[#E8D6BD] bg-white text-zinc-700 hover:bg-zinc-50 text-sm font-bold transition-all shadow-xs btn-press"
            >
              <ArrowLeft className="w-4 h-4 text-[#C96A32]" />
              <span>Back to Nutrition Profile</span>
            </Link>

            <Link
              to="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-sm font-bold shadow-brand transition-all cursor-pointer group btn-press"
            >
              <Home className="w-4 h-4" />
              <span>Return to Homepage</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

        </div>

      </div>
    </div>
  );
}
