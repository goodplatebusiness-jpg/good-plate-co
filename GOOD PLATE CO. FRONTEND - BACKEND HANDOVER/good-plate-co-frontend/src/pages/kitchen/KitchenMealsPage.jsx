import React from 'react';

export default function KitchenMealsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#18181B]">Meals to Prepare</h1>
        <p className="text-xs text-zinc-600">Consolidated portion quantities to cook for today's lunch and dinner drops.</p>
      </div>

      {/* Meal summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-semibold block">Lunch Thalis</span>
          <strong className="text-3xl font-extrabold text-[#D90416] block mt-1">112</strong>
          <span className="text-xs text-zinc-600 mt-1 block">Drop: 12:30 PM Sharp</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-semibold block">Dinner Portions</span>
          <strong className="text-3xl font-extrabold text-amber-600 block mt-1">88</strong>
          <span className="text-xs text-zinc-600 mt-1 block">Drop: 8:00 PM Sharp</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-semibold block">Breakfast Wraps</span>
          <strong className="text-3xl font-extrabold text-emerald-600 block mt-1">48</strong>
          <span className="text-xs text-zinc-600 mt-1 block">Morning 8:00 AM</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-semibold block">Evening Snacks</span>
          <strong className="text-3xl font-extrabold text-purple-600 block mt-1">38</strong>
          <span className="text-xs text-zinc-600 mt-1 block">Evening 5:00 PM</span>
        </div>
      </div>

      {/* Detailed Dish-Wise Cook Sheet */}
      <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
        <h3 className="font-bold text-base text-[#18181B]">Dish-Wise Cook Sheet (Today: Rajasthani Royalty Cycle)</h3>
        
        <div className="space-y-3">
          {[
            { dish: 'Amritsari Punjabi Chole (Slow Cooked)', portions: 112, pot: 'Kettle 01 (Steam Jacketed)', leadTime: '60 mins', temp: '95°C' },
            { dish: 'Handmade Multigrain Phulkas', portions: 336, pot: 'Flatbed Gas Griddle', leadTime: '45 mins', temp: 'Direct Flame' },
            { dish: 'Ruby Beetroot & Mint Curd Raita', portions: 112, pot: 'Cold Prep Station', leadTime: '20 mins', temp: '4°C Chilled' },
            { dish: 'Fresh Crunchy Kachumber Salad', portions: 112, pot: 'Salad Prep Room', leadTime: '25 mins', temp: 'Fresh Toss' },
            { dish: 'Palak Paneer + Jeera Rice (Dinner)', portions: 88, pot: 'Kettle 02', leadTime: '50 mins', temp: '90°C' }
          ].map((item, idx) => (
            <div key={idx} className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <strong className="text-sm font-bold text-[#18181B] block">{item.dish}</strong>
                <span className="text-xs text-zinc-500">Equipment: {item.pot} • Target Temp: {item.temp}</span>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div>
                  <span className="text-lg font-extrabold text-[#D90416] block">{item.portions}</span>
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Units Needed</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
