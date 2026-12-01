import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Check, Sparkles, ArrowRight, ShieldCheck, Heart, Leaf, Clock } from 'lucide-react';

export default function PlansPage() {
  const { plans, updateSubscriptionDraft } = useApp();
  const navigate = useNavigate();

  const handleSelectPlan = (planId) => {
    updateSubscriptionDraft({ planId });
    navigate(`/subscribe/meals?plan=${planId}`);
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-12">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E8D6BD] text-xs font-semibold text-[#18181B]">
            <span className="text-[#D90416] font-bold">Step 1 of 5</span>
            <span className="text-zinc-300">•</span>
            <span>Choose Your Subscription Tier</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#18181B] font-display">
            Our Subscription Plans
          </h1>
          <p className="text-zinc-600 text-base leading-relaxed">
            Transparent pricing, 100% vegetarian nutrition, and zero commitment traps. Pause anytime before cut-off without losing your meal credits.
          </p>
        </div>

        {/* Plan Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
          {plans.map((plan) => {
            const isPopular = plan.id === 'weekly-fresh';
            const isBestValue = plan.id === 'monthly-ghar';

            return (
              <div 
                key={plan.id}
                className={`flex flex-col rounded-3xl transition-all duration-300 relative ${
                  isPopular 
                    ? 'bg-white border-2 border-[#D90416] shadow-xl lg:-translate-y-2' 
                    : 'bg-white border border-[#E8D6BD] shadow-soft hover:shadow-md'
                }`}
              >
                {/* Top Badge */}
                {plan.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider shadow-sm ${
                      isPopular ? 'bg-[#D90416] text-white' : 'bg-[#FFB800] text-black font-bold'
                    }`}>
                      {plan.badge}
                    </span>
                  </div>
                )}

                <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-6">
                  
                  {/* Plan Header */}
                  <div className="space-y-2 pt-2">
                    <h2 className="text-xl font-bold text-[#18181B]">{plan.name}</h2>
                    <p className="text-xs text-zinc-600 min-h-[32px]">{plan.tagline || plan.description}</p>
                  </div>

                  {/* Price Block */}
                  <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80">
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-[#18181B]">₹{plan.price}</span>
                      <span className="text-xs text-zinc-500 font-medium">/ {plan.durationDays} Days</span>
                    </div>
                    <div className="mt-1 text-xs text-[#D90416] font-bold">
                      Just ₹{plan.perMealPrice || Math.round(plan.price / plan.durationDays)} per meal
                    </div>
                  </div>

                  {/* Features list */}
                  <div className="space-y-2.5 text-xs text-zinc-700 flex-1">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#25D366] shrink-0" />
                      <span><strong>{plan.durationDays} Days</strong> daily meal drops</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#25D366] shrink-0" />
                      <span>Non-repeating 30-day recipe cycle</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#25D366] shrink-0" />
                      <span>100% Bagasse eco packaging</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#25D366] shrink-0" />
                      <span>1-Tap WhatsApp / App Pause</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#25D366] shrink-0" />
                      <span>Free home or office delivery</span>
                    </div>
                  </div>

                  {/* Action Button */}
                  <button
                    onClick={() => handleSelectPlan(plan.id)}
                    className={`w-full py-3.5 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2 ${
                      isPopular
                        ? 'bg-[#D90416] hover:bg-[#B00312] text-white shadow-brand hover:shadow-lg'
                        : 'bg-[#18181B] hover:bg-zinc-800 text-white'
                    }`}
                  >
                    <span>Select {plan.name}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                </div>
              </div>
            );
          })}
        </div>

        {/* Benefits bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4">
          <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-2">
            <Clock className="w-8 h-8 text-[#D90416] mx-auto" />
            <h3 className="font-bold text-sm text-[#18181B]">Flexible Pause Policy</h3>
            <p className="text-xs text-zinc-600">Pause anytime before 8:00 PM cutoff. Rollover unused meals seamlessly.</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-2">
            <Leaf className="w-8 h-8 text-[#25D366] mx-auto" />
            <h3 className="font-bold text-sm text-[#18181B]">Zero Plastic Bagasse Trays</h3>
            <p className="text-xs text-zinc-600">Microwave safe, chemical free, naturally biodegradable in 60 days.</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-[#FFB800] mx-auto" />
            <h3 className="font-bold text-sm text-[#18181B]">100% Pure Vegetarian</h3>
            <p className="text-xs text-zinc-600">Cooked in cold-pressed oils in our certified central vegetarian kitchen.</p>
          </div>
        </div>

      </div>
    </div>
  );
}
