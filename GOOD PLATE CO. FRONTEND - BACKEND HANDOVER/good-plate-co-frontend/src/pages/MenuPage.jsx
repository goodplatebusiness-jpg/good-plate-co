import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  Leaf, ChevronLeft, ChevronRight, ShieldCheck, Flame, 
  ArrowRight, Sparkles, Clock, Check
} from 'lucide-react';

export default function MenuPage() {
  const { menu } = useApp();
  const navigate = useNavigate();

  const [selectedDay, setSelectedDay] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState('lunch');

  const currentDayMenu = menu.find(d => d.day === selectedDay) || menu[0];
  const activeMeal = currentDayMenu ? currentDayMenu[selectedSlot] : null;

  const mealPhotos = {
    lunch: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80",
    dinner: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80",
    breakfast: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=80",
    snack: "https://images.unsplash.com/photo-1599488615731-7e5c2823ff28?auto=format&fit=crop&w=800&q=80"
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-10">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E8D6BD] text-xs font-semibold text-[#18181B]">
            <span className="w-2 h-2 rounded-full bg-[#25D366]"></span>
            <span>100% Pure Vegetarian Dedicated Kitchen</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#18181B] font-display">
            30-Day Non-Repeating Menu
          </h1>
          <p className="text-zinc-600 text-base leading-relaxed">
            Every single day of the month features a unique, chef-curated wholesome recipe. Cooked in cold-pressed oils, packed hot in compostable sugarcane bagasse trays.
          </p>
        </div>

        {/* Meal Slot Filter Tabs */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E8D6BD] shadow-sm">
            {[
              { id: 'lunch', label: 'Lunch Special' },
              { id: 'dinner', label: 'Dinner Special' },
              { id: 'breakfast', label: 'Breakfast' },
              { id: 'snack', label: 'Evening Snack' }
            ].map(slot => (
              <button
                key={slot.id}
                onClick={() => setSelectedSlot(slot.id)}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition ${
                  selectedSlot === slot.id
                    ? 'bg-[#D90416] text-white shadow-brand'
                    : 'text-zinc-600 hover:text-black'
                }`}
              >
                {slot.label}
              </button>
            ))}
          </div>
        </div>

        {/* 30-Day Carousel Bar */}
        <div className="bg-white rounded-3xl p-4 border border-[#E8D6BD] shadow-sm flex items-center justify-between gap-3">
          <button
            onClick={() => setSelectedDay(prev => Math.max(1, prev - 1))}
            disabled={selectedDay === 1}
            className="p-2.5 rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
            aria-label="Previous Day"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 overflow-x-auto py-1 px-2 no-scrollbar">
            {menu.map((d) => (
              <button
                key={d.day}
                onClick={() => setSelectedDay(d.day)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  selectedDay === d.day
                    ? 'bg-[#18181B] text-white shadow-md scale-105'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
                }`}
              >
                Day {d.day} • {d.dayName}
              </button>
            ))}
          </div>

          <button
            onClick={() => setSelectedDay(prev => Math.min(menu.length, prev + 1))}
            disabled={selectedDay === menu.length}
            className="p-2.5 rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
            aria-label="Next Day"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Featured Meal Card */}
        {activeMeal ? (
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center">
            
            <div className="lg:col-span-5 h-80 lg:h-full relative overflow-hidden bg-zinc-100">
              <img 
                src={mealPhotos[selectedSlot] || mealPhotos.lunch} 
                alt={activeMeal.name} 
                className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
              />
              <div className="absolute top-4 left-4 bg-white/95 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-bold text-[#D90416] border border-red-100 shadow-sm flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#25D366]"></span>
                <span>Pure Vegetarian</span>
              </div>
            </div>

            <div className="lg:col-span-7 p-6 sm:p-10 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-red-100 text-[#D90416] text-xs font-bold uppercase tracking-wider">
                  Day {currentDayMenu.day} • {currentDayMenu.dayName}
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                  Theme: {currentDayMenu.theme}
                </span>
                <span className="px-3 py-1 rounded-full bg-zinc-100 text-zinc-700 text-xs font-semibold uppercase">
                  Slot: {selectedSlot}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#18181B] leading-snug">
                {activeMeal.name}
              </h2>

              <p className="text-zinc-600 text-sm leading-relaxed">
                {activeMeal.description}
              </p>

              {activeMeal.accompaniments && (
                <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-xs text-zinc-700">
                  <strong className="text-[#18181B]">Included Sides: </strong>
                  {activeMeal.accompaniments}
                </div>
              )}

              {/* Nutrition Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                  <span className="text-lg font-bold text-[#D90416] block">{activeMeal.kcal}</span>
                  <span className="text-[11px] text-zinc-500">Calories (kcal)</span>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                  <span className="text-lg font-bold text-[#25D366] block">{activeMeal.protein}g</span>
                  <span className="text-[11px] text-zinc-500">Plant Protein</span>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                  <span className="text-lg font-bold text-[#FFB800] block">{activeMeal.carbs}g</span>
                  <span className="text-[11px] text-zinc-500">Complex Carbs</span>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                  <span className="text-lg font-bold text-zinc-700 block">{activeMeal.fats}g</span>
                  <span className="text-[11px] text-zinc-500">Healthy Fats</span>
                </div>
              </div>

              {activeMeal.chefNote && (
                <p className="text-xs text-zinc-500 italic">
                  💡 Chef's Note: {activeMeal.chefNote}
                </p>
              )}

              <div className="pt-4 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-100">
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Leaf className="w-4 h-4 text-emerald-600" />
                  <span>100% Sugarcane Bagasse Pack • Microwave Safe</span>
                </div>

                <Link
                  to="/plans"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold shadow-brand transition active:scale-[0.98]"
                >
                  <Sparkles className="w-4 h-4 text-[#FFB800]" />
                  <span>Subscribe to Taste This</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

            </div>

          </div>
        ) : (
          <div className="text-center py-16 bg-white rounded-3xl border border-[#E8D6BD]">
            <p className="text-zinc-500 text-sm">Please select a meal slot above to inspect dish details.</p>
          </div>
        )}

        {/* Bottom Banner */}
        <div className="p-8 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-4">
          <h3 className="text-xl font-bold text-[#18181B]">Never Get Bored of Your Daily Meals</h3>
          <p className="text-zinc-600 text-xs max-w-xl mx-auto">
            Choose a plan that fits your schedule — 3-day trial, weekly fresh, or monthly ghar subscriptions with 1-tap pause anytime.
          </p>
          <Link
            to="/plans"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#18181B] text-white text-xs font-bold hover:bg-zinc-800 transition"
          >
            <span>Explore Subscription Plans</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

      </div>
    </div>
  );
}
