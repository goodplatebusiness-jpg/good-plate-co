import React, { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { 
  Sparkles, ShieldCheck, Heart, ArrowLeft, ArrowRight, Check, 
  Calendar, Clock, CheckCircle2, AlertCircle, Utensils, 
  MessageSquare, Tag, Zap, Star, Info, HelpCircle
} from 'lucide-react';

export default function SubscriptionPlansPage() {
  const location = useLocation();

  // Load customer submission context if available
  const customer = (() => {
    if (location.state?.submission) return location.state.submission;
    try {
      const stored = localStorage.getItem('gpc_current_submission');
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    return {
      fullName: 'Valued Guest',
      foodPreference: 'Vegetarian',
      deliveryArea: 'Bengaluru',
      fitnessGoal: 'General Wellness',
      id: 'GPC-INQ'
    };
  })();

  // State: Diet preference (Vegetarian or Non-Vegetarian)
  const [diet, setDiet] = useState(
    customer.foodPreference === 'Non-Vegetarian' ? 'Non-Vegetarian' : 'Vegetarian'
  );

  // State: Duration selection ('5days', '1month', '3months')
  const [selectedDuration, setSelectedDuration] = useState('3months');

  // Confirmation state after customer confirms plan preference
  const [isConfirmed, setIsConfirmed] = useState(false);

  // Price definitions (strictly according to specification)
  const pricingTable = {
    Vegetarian: {
      '5days': { original: 3800, discount: 0, final: 3800, label: '5 Days Trial', days: 5 },
      '1month': { original: 25000, discount: 0, final: 25000, label: '1 Month', days: 30 },
      '3months': { original: 75000, discount: 5000, final: 70000, label: '3 Months', days: 90 },
    },
    'Non-Vegetarian': {
      '5days': { original: 4800, discount: 0, final: 4800, label: '5 Days Trial', days: 5 },
      '1month': { original: 30000, discount: 0, final: 30000, label: '1 Month', days: 30 },
      '3months': { original: 90000, discount: 5000, final: 85000, label: '3 Months', days: 90 },
    }
  };

  const activePricing = pricingTable[diet][selectedDuration];

  // Meal distribution schedules for display
  const fiveDaySchedule = [
    { day: 'Monday', type: diet === 'Vegetarian' ? 'Vegetarian' : 'Non-Vegetarian' },
    { day: 'Tuesday', type: 'Vegetarian' },
    { day: 'Wednesday', type: diet === 'Vegetarian' ? 'Vegetarian' : 'Non-Vegetarian' },
    { day: 'Thursday', type: diet === 'Vegetarian' ? 'Vegetarian' : 'Non-Vegetarian' },
    { day: 'Friday', type: 'Vegetarian' },
  ];

  const weeklySchedule = [
    { day: 'Mon', fullDay: 'Monday', type: 'Vegetarian' },
    { day: 'Tue', fullDay: 'Tuesday', type: 'Vegetarian' },
    { day: 'Wed', fullDay: 'Wednesday', type: diet === 'Vegetarian' ? 'Vegetarian' : 'Non-Vegetarian' },
    { day: 'Thu', fullDay: 'Thursday', type: 'Vegetarian' },
    { day: 'Fri', fullDay: 'Friday', type: diet === 'Vegetarian' ? 'Vegetarian' : 'Non-Vegetarian' },
    { day: 'Sat', fullDay: 'Saturday', type: diet === 'Vegetarian' ? 'Vegetarian' : 'Non-Vegetarian' },
    { day: 'Sun', fullDay: 'Sunday', type: diet === 'Vegetarian' ? 'Vegetarian' : 'Non-Vegetarian' },
  ];

  // Handle plan confirmation click
  const handleConfirmPlan = () => {
    const planRecord = {
      diet,
      duration: selectedDuration,
      durationLabel: activePricing.label,
      originalPrice: activePricing.original,
      discount: activePricing.discount,
      finalPrice: activePricing.final,
      confirmedAt: new Date().toISOString()
    };

    try {
      const stored = localStorage.getItem('gpc_current_submission');
      if (stored) {
        const parsed = JSON.parse(stored);
        parsed.selectedPlan = planRecord;
        localStorage.setItem('gpc_current_submission', JSON.stringify(parsed));
      }
    } catch (e) {
      console.warn('Could not update localStorage', e);
    }

    setIsConfirmed(true);
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  const formatRupee = (num) => `₹${num.toLocaleString('en-IN')}`;

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-12 sm:py-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

        {/* Back Link */}
        <div className="flex items-center justify-between">
          <Link 
            to="/interest" 
            className="inline-flex items-center gap-2 text-xs font-bold text-zinc-600 hover:text-[#D90416] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Update Details in Interest Form</span>
          </Link>

          {customer.id && (
            <span className="text-[11px] font-bold text-zinc-500 bg-white border border-[#E8D6BD] px-3 py-1 rounded-full">
              Inquiry: {customer.id}
            </span>
          )}
        </div>

        {/* Page Header */}
        <div className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
            <Sparkles className="w-4 h-4 text-[#FFB800]" />
            <span>Transparent Subscription Tiers</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#18181B] font-display tracking-tight leading-tight">
            Choose Your Good Plate Routine
          </h1>

          <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
            Wholesome, home-style meals prepared fresh with zero chemicals and delivered directly to your doorstep. Select your preferred diet format and duration below.
          </p>
        </div>

        {/* DIET TOGGLE: Vegetarian vs Non-Vegetarian */}
        <div className="flex justify-center">
          <div className="bg-white p-1.5 rounded-2xl border-2 border-[#E8D6BD] shadow-soft flex items-center gap-2 max-w-md w-full">
            <button
              onClick={() => { setDiet('Vegetarian'); setIsConfirmed(false); }}
              className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                diet === 'Vegetarian'
                  ? 'bg-[#25D366] text-white shadow-brand'
                  : 'text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white/90" />
              <span>Vegetarian Plans</span>
            </button>

            <button
              onClick={() => { setDiet('Non-Vegetarian'); setIsConfirmed(false); }}
              className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                diet === 'Non-Vegetarian'
                  ? 'bg-[#D90416] text-white shadow-brand'
                  : 'text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white/90" />
              <span>Non-Vegetarian Plans</span>
            </button>
          </div>
        </div>

        {/* Informative Diet Badge */}
        <div className="text-center">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 bg-white px-4 py-2 rounded-full border border-[#E8D6BD]">
            <Utensils className="w-3.5 h-3.5 text-[#D90416]" />
            <span>
              Currently viewing: <strong className="text-[#18181B]">{diet} Subscription Options</strong>
            </span>
          </span>
        </div>

        {/* 3 DURATION PRICING CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch">
          
          {/* Card 1: 5 Days Trial */}
          <div 
            onClick={() => { setSelectedDuration('5days'); setIsConfirmed(false); }}
            className={`rounded-3xl p-7 transition-all flex flex-col justify-between cursor-pointer relative ${
              selectedDuration === '5days'
                ? 'bg-white border-2 border-[#D90416] shadow-xl ring-2 ring-[#D90416]/10'
                : 'bg-white/90 border border-[#E8D6BD] shadow-soft hover:border-zinc-400'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
                  Introductory
                </span>
                <span className="text-[11px] font-semibold text-zinc-600 bg-zinc-100 px-2.5 py-0.5 rounded-full">
                  5 Days
                </span>
              </div>

              <div>
                <h3 className="text-2xl font-bold text-[#18181B] font-display">
                  5 Days Trial
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Ideal for testing our kitchen quality, doorstep punctuality, and portion balance.
                </p>
              </div>

              <div className="pt-2 border-t border-zinc-100">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-[#18181B] font-display">
                    {formatRupee(pricingTable[diet]['5days'].final)}
                  </span>
                  <span className="text-xs text-zinc-500">/ 5 days</span>
                </div>
              </div>

              {/* Meal Distribution Preview */}
              <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-1.5 text-xs">
                <strong className="text-[#18181B] block font-bold text-[11px] uppercase tracking-wider">
                  Trial Meal Split:
                </strong>
                {diet === 'Vegetarian' ? (
                  <p className="text-emerald-800 font-semibold">
                    ✓ 5 Days 100% Vegetarian Homestyle Meals
                  </p>
                ) : (
                  <p className="text-[#D90416] font-semibold">
                    ✓ 3 Days Non-Vegetarian + 2 Days Vegetarian
                  </p>
                )}
              </div>
            </div>

            <div className="pt-6">
              <button
                type="button"
                className={`w-full py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
                  selectedDuration === '5days'
                    ? 'bg-[#18181B] text-white shadow-sm'
                    : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                }`}
              >
                {selectedDuration === '5days' ? '✓ Selected Plan' : 'Select This Plan'}
              </button>
            </div>
          </div>


          {/* Card 2: 1 Month Plan */}
          <div 
            onClick={() => { setSelectedDuration('1month'); setIsConfirmed(false); }}
            className={`rounded-3xl p-7 transition-all flex flex-col justify-between cursor-pointer relative ${
              selectedDuration === '1month'
                ? 'bg-white border-2 border-[#D90416] shadow-xl ring-2 ring-[#D90416]/10'
                : 'bg-white/90 border border-[#E8D6BD] shadow-soft hover:border-zinc-400'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
                  Full Routine
                </span>
                <span className="text-[11px] font-semibold text-zinc-600 bg-zinc-100 px-2.5 py-0.5 rounded-full">
                  30 Days
                </span>
              </div>

              <div>
                <h3 className="text-2xl font-bold text-[#18181B] font-display">
                  1 Month Plan
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Establish a disciplined, stress-free everyday meal schedule for an entire month.
                </p>
              </div>

              <div className="pt-2 border-t border-zinc-100">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-[#18181B] font-display">
                    {formatRupee(pricingTable[diet]['1month'].final)}
                  </span>
                  <span className="text-xs text-zinc-500">/ month</span>
                </div>
              </div>

              {/* Meal Distribution Preview */}
              <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-1.5 text-xs">
                <strong className="text-[#18181B] block font-bold text-[11px] uppercase tracking-wider">
                  Weekly Meal Split:
                </strong>
                {diet === 'Vegetarian' ? (
                  <p className="text-emerald-800 font-semibold">
                    ✓ All 7 Days Wholesome Vegetarian Menu
                  </p>
                ) : (
                  <p className="text-[#D90416] font-semibold">
                    ✓ 4 Days Non-Veg + 3 Days Veg in each 7-day week
                  </p>
                )}
              </div>
            </div>

            <div className="pt-6">
              <button
                type="button"
                className={`w-full py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
                  selectedDuration === '1month'
                    ? 'bg-[#18181B] text-white shadow-sm'
                    : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                }`}
              >
                {selectedDuration === '1month' ? '✓ Selected Plan' : 'Select This Plan'}
              </button>
            </div>
          </div>


          {/* Card 3: 3 Months Plan (HIGHLIGHTED & FLAT ₹5,000 DISCOUNT APPLIED) */}
          <div 
            onClick={() => { setSelectedDuration('3months'); setIsConfirmed(false); }}
            className={`rounded-3xl p-7 transition-all flex flex-col justify-between cursor-pointer relative ${
              selectedDuration === '3months'
                ? 'bg-gradient-to-b from-amber-50/50 via-white to-white border-2 border-[#D90416] shadow-2xl ring-4 ring-[#D90416]/15'
                : 'bg-white border-2 border-[#FFB800]/50 shadow-brand hover:border-[#D90416]'
            }`}
          >
            {/* Top Recommended & Discount Badge */}
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-[#FFB800] via-[#FF6B00] to-[#D90416] text-white text-[10px] font-extrabold uppercase tracking-wider shadow-sm flex items-center gap-1.5 whitespace-nowrap">
              <Star className="w-3 h-3 fill-white" />
              <span>Recommended • Long-Term Savings</span>
            </div>

            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider">
                  Quarterly Value
                </span>
                <span className="text-[11px] font-bold text-[#D90416] bg-red-100 px-2.5 py-0.5 rounded-full">
                  Save ₹5,000
                </span>
              </div>

              <div>
                <h3 className="text-2xl font-bold text-[#18181B] font-display">
                  3 Months Plan
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Long-term dietary transformation with prioritized chef menu requests and locked-in savings.
                </p>
              </div>

              <div className="pt-2 border-t border-zinc-100">
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <span>Original Price:</span>
                  <span className="line-through font-semibold">
                    {formatRupee(pricingTable[diet]['3months'].original)}
                  </span>
                  <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                    -₹5,000 Off
                  </span>
                </div>

                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl sm:text-4xl font-extrabold text-[#D90416] font-display">
                    {formatRupee(pricingTable[diet]['3months'].final)}
                  </span>
                  <span className="text-xs text-zinc-500">/ 3 months</span>
                </div>
              </div>

              {/* Meal Distribution Preview */}
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5 text-xs">
                <strong className="text-amber-900 block font-bold text-[11px] uppercase tracking-wider">
                  Weekly Meal Split:
                </strong>
                {diet === 'Vegetarian' ? (
                  <p className="text-emerald-800 font-semibold">
                    ✓ All 7 Days Wholesome Vegetarian Menu
                  </p>
                ) : (
                  <p className="text-[#D90416] font-semibold">
                    ✓ 4 Days Non-Veg + 3 Days Veg in each 7-day week
                  </p>
                )}
              </div>
            </div>

            <div className="pt-6">
              <button
                type="button"
                className="w-full py-3.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 bg-[#D90416] hover:bg-[#B00312] text-white shadow-brand cursor-pointer"
              >
                {selectedDuration === '3months' ? '✓ Selected Plan (₹5,000 Discount)' : 'Select 3-Month Savings'}
              </button>
            </div>
          </div>

        </div>


        {/* VISUAL MEAL DISTRIBUTION BREAKDOWN SECTION */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] p-6 sm:p-8 shadow-soft space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8D6BD]/70 pb-5">
            <div>
              <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider block">
                Visual Meal Distribution
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-[#18181B] font-display mt-0.5">
                {selectedDuration === '5days' ? '5-Day Trial Schedule' : 'Weekly 7-Day Cycle Schedule'}
              </h3>
              <p className="text-xs text-zinc-600 mt-1">
                {diet === 'Vegetarian' 
                  ? 'All scheduled meals are 100% vegetarian, prepared in homestyle balance.'
                  : selectedDuration === '5days'
                  ? 'Strict 3 Non-Vegetarian days and 2 Vegetarian days distribution across the 5-day trial.'
                  : 'Strict 4 Non-Vegetarian days and 3 Vegetarian days in each 7-day week.'}
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-[#25D366]" />
                Vegetarian
              </span>
              {diet === 'Non-Vegetarian' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-red-50 text-[#D90416] border border-red-200">
                  <span className="w-2 h-2 rounded-full bg-[#D90416]" />
                  Non-Vegetarian
                </span>
              )}
            </div>
          </div>

          {/* Day-by-Day Visual Strip */}
          {selectedDuration === '5days' ? (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {fiveDaySchedule.map((item, idx) => (
                <div 
                  key={idx}
                  className={`p-4 rounded-2xl border text-center space-y-2 transition-all ${
                    item.type === 'Non-Vegetarian'
                      ? 'bg-red-50/60 border-red-200 text-red-900'
                      : 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span className="text-xs font-bold text-zinc-500 uppercase block">
                    Day 0{idx + 1}
                  </span>
                  <strong className="text-sm font-extrabold text-[#18181B] block">
                    {item.day}
                  </strong>
                  <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    item.type === 'Non-Vegetarian'
                      ? 'bg-[#D90416] text-white'
                      : 'bg-[#25D366] text-white'
                  }`}>
                    {item.type}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
              {weeklySchedule.map((item, idx) => (
                <div 
                  key={idx}
                  className={`p-3.5 rounded-2xl border text-center space-y-1.5 transition-all ${
                    item.type === 'Non-Vegetarian'
                      ? 'bg-red-50/60 border-red-200 text-red-900'
                      : 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span className="text-[10px] font-bold text-zinc-400 uppercase block">
                    {item.day}
                  </span>
                  <strong className="text-xs font-bold text-[#18181B] block truncate">
                    {item.fullDay}
                  </strong>
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    item.type === 'Non-Vegetarian'
                      ? 'bg-[#D90416] text-white'
                      : 'bg-[#25D366] text-white'
                  }`}>
                    {item.type === 'Non-Vegetarian' ? 'Non-Veg' : 'Veg'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Distribution Summary Note */}
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 text-xs text-zinc-600 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Info className="w-4 h-4 text-zinc-500" />
              <span>
                {diet === 'Vegetarian' 
                  ? 'Pure vegetarian meals cooked with cold-pressed oils, lentils, paneer, and fresh greens.' 
                  : selectedDuration === '5days'
                  ? 'Total for 5-Day Trial: Exactly 3 Non-Veg meals & 2 Veg meals.'
                  : 'Total per week: Exactly 4 Non-Veg meals & 3 Veg meals (4:3 ratio maintained consistently).'}
              </span>
            </span>
          </div>
        </div>


        {/* FINAL PLAN SUMMARY SECTION */}
        <div id="plan-summary" className="bg-white rounded-3xl border-2 border-[#D90416]/30 shadow-brand p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8D6BD]/70 pb-5">
            <div>
              <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider block">
                Subscription Selection Summary
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#18181B] font-display mt-0.5">
                Your Custom Plan Overview
              </h3>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-xs text-zinc-400 block">Plan Format:</span>
              <span className="text-base font-bold text-[#18181B]">
                {diet} • {activePricing.label}
              </span>
            </div>
          </div>

          {/* Key Summary Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
              <span className="text-zinc-500 block text-[11px]">Subscriber Name:</span>
              <strong className="text-sm text-[#18181B] block mt-1 font-bold">
                {customer.fullName || 'Valued Member'}
              </strong>
              <span className="text-[11px] text-zinc-500 mt-0.5 block">
                {customer.deliveryArea ? `${customer.deliveryArea}` : 'Delivery to be confirmed'}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
              <span className="text-zinc-500 block text-[11px]">Diet & Meal Split:</span>
              <strong className="text-sm text-[#18181B] block mt-1 font-bold">
                {diet}
              </strong>
              <span className="text-[11px] text-[#D90416] font-semibold mt-0.5 block">
                {diet === 'Vegetarian' 
                  ? '100% Vegetarian' 
                  : selectedDuration === '5days'
                  ? '3 Non-Veg / 2 Veg'
                  : '4 Non-Veg / 3 Veg per week'}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
              <span className="text-zinc-500 block text-[11px]">Pricing Breakdown:</span>
              <div className="mt-1 space-y-0.5">
                {activePricing.discount > 0 ? (
                  <>
                    <span className="line-through text-zinc-400 block">
                      Original: {formatRupee(activePricing.original)}
                    </span>
                    <span className="text-emerald-700 font-bold block">
                      Discount: -{formatRupee(activePricing.discount)} (Savings)
                    </span>
                  </>
                ) : (
                  <span className="text-zinc-600 block">Standard Rate</span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-red-50/50 border border-red-200">
              <span className="text-[#D90416] block text-[11px] font-bold uppercase tracking-wider">
                Payable Subscription Total:
              </span>
              <strong className="text-2xl font-extrabold text-[#D90416] block font-display mt-0.5">
                {formatRupee(activePricing.final)}
              </strong>
              <span className="text-[10px] text-zinc-500 block">
                Includes doorstep delivery & eco packaging
              </span>
            </div>
          </div>

          {/* Important Dietary Notes Carried Over */}
          {(customer.dislikedFoods || customer.medicalConditionsDetail || customer.additionalHealthNotes) && (
            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs space-y-1">
              <strong className="text-zinc-700 block font-bold uppercase tracking-wider text-[10px]">
                Noted Dietary Nuances:
              </strong>
              <p className="text-zinc-600">
                {customer.dislikedFoods && `Dislikes: ${customer.dislikedFoods}. `}
                {customer.medicalConditionsDetail && `Medical Note: ${customer.medicalConditionsDetail}. `}
                {customer.additionalHealthNotes && `Instructions: ${customer.additionalHealthNotes}.`}
              </p>
            </div>
          )}

          {/* Early Stage Notice - Transparent & Honest */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900 flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <strong>Early-Stage Subscription Enquiry:</strong>
              <p>
                This selection registers your preferred subscription tier with our kitchen team. <strong>No payment is charged online.</strong> Our founding coordinator will reach out directly to confirm your start date, delivery address nuances, and arrange trial delivery.
              </p>
            </div>
          </div>

          {/* Final Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
            {isConfirmed ? (
              <div className="w-full p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-xs text-emerald-900 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-[#25D366] shrink-0" />
                  <span>
                    Plan preference registered successfully! Our team will contact {customer.fullName} shortly.
                  </span>
                </div>
                <Link
                  to="/"
                  className="px-4 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition whitespace-nowrap"
                >
                  Return to Home
                </Link>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleConfirmPlan}
                  className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-[#D90416] hover:bg-[#B00312] text-white text-sm font-bold shadow-brand hover:shadow-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Confirm Plan Preference</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <a
                  href={`https://wa.me/919876543210?text=Hello%20The%20Good%20Plate%20Club%2C%20I%20am%20interested%20in%20the%20${encodeURIComponent(diet)}%20${encodeURIComponent(activePricing.label)}%20plan%20(${encodeURIComponent(formatRupee(activePricing.final))}).%20My%20Inquiry%20ID%20is%20${encodeURIComponent(customer.id || 'GPC')}.`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition-all"
                >
                  <MessageSquare className="w-4 h-4 text-[#25D366]" />
                  <span>Confirm on WhatsApp Concierge</span>
                </a>
              </>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}
