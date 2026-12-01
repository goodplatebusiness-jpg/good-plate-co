import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ShieldCheck, Flame, Dumbbell, Wheat, Droplets } from 'lucide-react';

export default function CustomerMenuPage() {
  const { menu } = useApp();
  const [selectedDay, setSelectedDay] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState('lunch');

  const currentDayData = menu && menu.find(m => m.day === selectedDay) ? menu.find(m => m.day === selectedDay) : (menu && menu[0] ? menu[0] : null);
  const dish = currentDayData?.meals?.[selectedSlot];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18181B]">30-Day Pure Vegetarian Menu</h2>
          <p className="text-xs text-zinc-600">Fresh, wholesome vegetarian dishes from our 30-day non-repeating cycle.</p>
        </div>

        {/* Slot Switcher */}
        <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-[#E8D6BD] shadow-sm self-start sm:self-auto">
          {['lunch', 'dinner', 'breakfast'].map((slot) => (
            <button
              key={slot}
              onClick={() => setSelectedSlot(slot)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize transition ${
                selectedSlot === slot ? 'bg-[#D90416] text-white shadow-sm' : 'text-zinc-600 hover:text-black'
              }`}
            >
              {slot}
            </button>
          ))}
        </div>
      </div>

      {/* Day Selector Ribbon */}
      <div className="bg-white rounded-2xl p-3 border border-[#E8D6BD] shadow-sm flex items-center gap-2 overflow-x-auto">
        {(menu || []).map((d) => (
          <button
            key={d.day}
            onClick={() => setSelectedDay(d.day)}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              selectedDay === d.day
                ? 'bg-[#18181B] text-white shadow-sm'
                : 'bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            Day {d.day}
          </button>
        ))}
      </div>

      {/* Active Dish Detail Card */}
      {dish ? (
        <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-4">
            <div>
              <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider block">
                Day {selectedDay} • {selectedSlot.toUpperCase()} SPECIAL
              </span>
              <h3 className="text-2xl font-extrabold text-[#18181B] mt-1">
                {dish.name}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" /> 100% Pure Vegetarian
              </span>
            </div>
          </div>

          <p className="text-sm text-zinc-700 leading-relaxed">
            {dish.description}
          </p>

          {/* Nutrition Cards */}
          <div>
            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Nutrition & Macros (Per Serving)</h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
                <span className="text-xs text-amber-900 font-semibold flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-600" /> Calories
                </span>
                <strong className="text-lg text-amber-950 block mt-1">{dish.nutrition?.calories || 480} kcal</strong>
              </div>

              <div className="p-3.5 rounded-2xl bg-red-50/70 border border-red-200">
                <span className="text-xs text-red-900 font-semibold flex items-center gap-1">
                  <Dumbbell className="w-3.5 h-3.5 text-[#D90416]" /> Protein
                </span>
                <strong className="text-lg text-red-950 block mt-1">{dish.nutrition?.protein || '18g'}</strong>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                <span className="text-xs text-emerald-900 font-semibold flex items-center gap-1">
                  <Wheat className="w-3.5 h-3.5 text-emerald-600" /> Carbs
                </span>
                <strong className="text-lg text-emerald-950 block mt-1">{dish.nutrition?.carbs || '54g'}</strong>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200">
                <span className="text-xs text-blue-900 font-semibold flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-blue-600" /> Fats
                </span>
                <strong className="text-lg text-blue-950 block mt-1">{dish.nutrition?.fats || '14g'}</strong>
              </div>
            </div>
          </div>

          {/* Key Ingredients */}
          {dish.ingredients && (
            <div className="pt-2">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">Key Ingredients</h4>
              <div className="flex flex-wrap gap-2">
                {dish.ingredients.map((ing, idx) => (
                  <span key={idx} className="px-3 py-1 rounded-xl bg-[#FFF9F0] border border-[#E8D6BD] text-xs font-medium text-zinc-700">
                    {ing}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-8 text-center bg-white rounded-3xl border border-[#E8D6BD]">
          <p className="text-sm text-zinc-500">Meal details loading...</p>
        </div>
      )}
    </div>
  );
}
