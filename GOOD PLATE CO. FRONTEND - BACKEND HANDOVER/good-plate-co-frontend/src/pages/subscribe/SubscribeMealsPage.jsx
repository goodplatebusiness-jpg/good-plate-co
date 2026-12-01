import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import SubscriptionWizardNav from '../../components/SubscriptionWizardNav';
import { ArrowLeft, ArrowRight, Check, Sun, Moon, Coffee, Cookie, Sparkles } from 'lucide-react';

export default function SubscribeMealsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { plans, subscriptionDraft, updateSubscriptionDraft } = useApp();

  const planIdFromUrl = searchParams.get('plan') || subscriptionDraft.planId || 'weekly-fresh';
  const currentPlan = plans.find(p => p.id === planIdFromUrl) || plans[1] || plans[0];

  const [selectedSlots, setSelectedSlots] = useState(subscriptionDraft.selectedSlots || currentPlan.defaultMealSlots || ['lunch']);
  const [spiceLevel, setSpiceLevel] = useState(subscriptionDraft.spiceLevel || 'Medium');
  const [allergyNotes, setAllergyNotes] = useState(subscriptionDraft.allergyNotes || '');

  // Keep draft plan in sync if URL specifies
  useEffect(() => {
    if (planIdFromUrl !== subscriptionDraft.planId) {
      updateSubscriptionDraft({ planId: planIdFromUrl });
    }
  }, [planIdFromUrl]);

  const toggleSlot = (slot) => {
    if (selectedSlots.includes(slot)) {
      if (selectedSlots.length > 1) {
        setSelectedSlots(selectedSlots.filter(s => s !== slot));
      }
    } else {
      setSelectedSlots([...selectedSlots, slot]);
    }
  };

  const handleContinue = (e) => {
    e.preventDefault();
    updateSubscriptionDraft({
      planId: currentPlan.id,
      selectedSlots,
      spiceLevel,
      allergyNotes
    });
    navigate('/subscribe/address');
  };

  const mealOptions = [
    {
      id: 'lunch',
      name: 'Lunch Special',
      time: '11:30 AM - 1:00 PM',
      icon: Sun,
      desc: 'Authentic Indian Thali: Sabzi, slow-simmered dal, 3 phulkas, fresh raita & kachumber.'
    },
    {
      id: 'dinner',
      name: 'Dinner Special',
      time: '7:00 PM - 8:30 PM',
      icon: Moon,
      desc: 'Comforting, balanced evening meals: Rich curries, steamed rice / rotis, protein dal.'
    },
    {
      id: 'breakfast',
      name: 'Breakfast',
      time: '7:00 AM - 8:30 AM',
      icon: Coffee,
      desc: 'Warm multigrain parathas, Gujarati theplas, fluffy idlis & digestive condiments.'
    },
    {
      id: 'snack',
      name: 'Evening Snack',
      time: '4:00 PM - 5:00 PM',
      icon: Cookie,
      desc: 'Lemon makhana bhel, sprouted sundal, cut seasonal fruit bowl.'
    }
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        
        {/* Wizard Progress */}
        <SubscriptionWizardNav currentStep={2} />

        <div className="text-center space-y-2">
          <span className="text-xs font-bold text-[#D90416] tracking-wider uppercase">
            Step 2: Meal Preferences
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#18181B]">
            Select Daily Meals & Dietary Notes
          </h1>
          <p className="text-xs text-zinc-600">
            Selected Plan: <strong>{currentPlan.name}</strong> ({currentPlan.durationDays} Days). Pick which meals you would like delivered.
          </p>
        </div>

        <form onSubmit={handleContinue} className="space-y-6">
          
          {/* Meal Slots Selection */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-soft space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#18181B]">Daily Meal Slots</h2>
              <span className="text-xs text-zinc-500">Pick 1 or multiple slots</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {mealOptions.map((opt) => {
                const Icon = opt.icon;
                const isSelected = selectedSlots.includes(opt.id);

                return (
                  <div
                    key={opt.id}
                    onClick={() => toggleSlot(opt.id)}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                      isSelected
                        ? 'bg-red-50/50 border-2 border-[#D90416] shadow-sm'
                        : 'bg-[#FFF9F0]/60 border-[#E8D6BD] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                          isSelected ? 'bg-[#D90416] text-white' : 'bg-zinc-200 text-zinc-700'
                        }`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <strong className="text-xs font-bold text-[#18181B] block">{opt.name}</strong>
                          <span className="text-[10px] text-zinc-500 font-mono">{opt.time}</span>
                        </div>
                      </div>

                      <div className={`w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold ${
                        isSelected ? 'bg-[#D90416] text-white' : 'border border-zinc-300'
                      }`}>
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>

                    <p className="text-[11px] text-zinc-600 leading-snug">
                      {opt.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Spice & Dietary Customization */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-soft space-y-5">
            <h2 className="text-base font-bold text-[#18181B]">Taste & Dietary Personalization</h2>

            <div className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-2">Spice Level Preference</label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: 'Mild', desc: 'Kid-friendly, gentle aroma' },
                    { label: 'Medium', desc: 'Balanced traditional taste' },
                    { label: 'Spicy', desc: 'Authentic Indian heat' }
                  ].map(s => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => setSpiceLevel(s.label)}
                      className={`p-3 rounded-xl border text-center transition ${
                        spiceLevel === s.label
                          ? 'bg-[#18181B] text-white border-[#18181B] font-bold shadow-sm'
                          : 'bg-[#FFF9F0] border-[#E8D6BD] text-zinc-800 hover:bg-white'
                      }`}
                    >
                      <strong className="block text-xs">{s.label}</strong>
                      <span className={`text-[10px] block mt-0.5 ${spiceLevel === s.label ? 'text-zinc-300' : 'text-zinc-500'}`}>
                        {s.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">
                  Food Allergies or Special Notes (Optional)
                </label>
                <input
                  type="text"
                  value={allergyNotes}
                  onChange={e => setAllergyNotes(e.target.value)}
                  placeholder="e.g., low salt, peanut caution, low onion-garlic"
                  className="w-full px-4 py-3 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                />
              </div>
            </div>
          </div>

          {/* Step Actions */}
          <div className="flex items-center justify-between pt-2">
            <Link
              to="/plans"
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:bg-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Plans</span>
            </Link>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold shadow-brand transition active:scale-[0.98]"
            >
              <span>Continue to Address</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
