import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Calendar, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';

export default function CustomerPausePage() {
  const { pausedMeals, togglePauseMeal, cutoffSettings } = useApp();
  const [feedback, setFeedback] = useState(null);

  const cutoffs = cutoffSettings || {
    lunchCutoffTime: "9:00 AM",
    dinnerCutoffTime: "3:00 PM"
  };

  const scheduleDays = [
    { dateStr: '2026-11-28', dayName: 'Today (Saturday)', lunchDish: 'Rajasthani Gatta Curry + Phulkas' },
    { dateStr: '2026-11-29', dayName: 'Tomorrow (Sunday)', lunchDish: 'Palak Paneer + Jeera Rice' },
    { dateStr: '2026-11-30', dayName: 'Monday', lunchDish: 'Punjabi Chole + Phulkas' },
    { dateStr: '2026-12-01', dayName: 'Tuesday', lunchDish: 'Kashmiri Dum Aloo + Yellow Dal' },
    { dateStr: '2026-12-02', dayName: 'Wednesday', lunchDish: 'Paneer Makhani + Multigrain Roti' },
    { dateStr: '2026-12-03', dayName: 'Thursday', lunchDish: 'Dal Tadka + Aloo Jeera + Rice' },
    { dateStr: '2026-12-04', dayName: 'Friday', lunchDish: 'Mughlai Paneer + Phulkas' }
  ];

  const handleToggle = (dateStr) => {
    togglePauseMeal(dateStr);
    const isNowPaused = !pausedMeals.includes(dateStr);
    setFeedback(`Meal for ${dateStr} has been ${isNowPaused ? 'paused and rolled over' : 'rescheduled for delivery'}!`);
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#18181B]">Pause My Meals</h2>
        <p className="text-xs text-zinc-600">
          Travelling or dining out? Pause upcoming meals before the daily cutoff time.
        </p>
      </div>

      {feedback && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#25D366] shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Policy Reminder Card */}
      <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
        <strong className="block font-bold">✨ Friendly Pause & Rollover Policy:</strong>
        <p>
          Pause anytime before <strong>{cutoffs.lunchCutoffTime}</strong> for Lunch, and <strong>{cutoffs.dinnerCutoffTime}</strong> for Dinner.
          Every paused meal automatically rolls over and extends your subscription end date!
        </p>
      </div>

      {/* Upcoming 7-day schedule with simple 1-click toggles */}
      <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
        <h3 className="font-bold text-base text-[#18181B]">Next 7 Days Schedule</h3>
        
        <div className="space-y-2.5">
          {scheduleDays.map((item) => {
            const isPaused = pausedMeals && pausedMeals.includes(item.dateStr);

            return (
              <div 
                key={item.dateStr}
                className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isPaused 
                    ? 'bg-red-50/60 border-red-200' 
                    : 'bg-[#FFF9F0]/60 border-[#E8D6BD]'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <strong className="text-sm text-[#18181B]">{item.dayName}</strong>
                    <span className="text-xs text-zinc-500">({item.dateStr})</span>
                  </div>
                  <p className="text-xs text-zinc-600">{item.lunchDish}</p>
                </div>

                <div className="flex items-center gap-3">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    isPaused ? 'bg-red-200 text-red-900' : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {isPaused ? 'Paused' : 'Scheduled'}
                  </span>

                  <button
                    onClick={() => handleToggle(item.dateStr)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm ${
                      isPaused
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-white hover:bg-red-50 text-red-600 border border-red-200'
                    }`}
                  >
                    {isPaused ? 'Resume Meal' : 'Pause This Day'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
