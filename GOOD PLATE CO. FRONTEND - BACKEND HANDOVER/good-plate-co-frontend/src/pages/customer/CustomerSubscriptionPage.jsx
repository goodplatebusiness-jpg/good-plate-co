import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Sparkles, Calendar, PauseCircle, HelpCircle, ShieldCheck } from 'lucide-react';

export default function CustomerSubscriptionPage() {
  const { subscription } = useApp();

  const sub = subscription || {
    planName: "Ghar Ka Khana – Daily Thali",
    daysRemaining: 18,
    totalDays: 24,
    startDate: "2026-11-15",
    endDate: "2026-12-15",
    status: "Active"
  };

  const progressPercent = Math.round(((sub.totalDays - sub.daysRemaining) / sub.totalDays) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18181B]">My Subscription</h2>
          <p className="text-xs text-zinc-600">Manage your active plan, view meals remaining, or switch plans.</p>
        </div>
        <Link
          to="/plans"
          className="px-4 py-2.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition inline-flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>Renew or Upgrade Plan</span>
        </Link>
      </div>

      {/* Plan Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border-2 border-[#D90416] shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
          <div>
            <span className="px-3 py-1 rounded-full bg-red-100 text-[#D90416] text-xs font-bold uppercase tracking-wider">
              {sub.status} Subscription
            </span>
            <h3 className="text-2xl font-extrabold text-[#18181B] mt-2">
              {sub.planName}
            </h3>
          </div>

          <div className="text-right">
            <span className="text-3xl font-extrabold text-[#18181B]">{sub.daysRemaining}</span>
            <span className="text-xs text-zinc-500 block">Days Remaining / {sub.totalDays} Total</span>
          </div>
        </div>

        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-zinc-600">Plan Progress</span>
            <span className="text-[#D90416]">{progressPercent}% Completed</span>
          </div>
          <div className="w-full h-3 rounded-full bg-zinc-100 overflow-hidden">
            <div 
              className="h-full bg-[#D90416] rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>
        </div>

        {/* Grid details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
            <span className="text-xs text-zinc-500 font-medium block">Daily Meal Slots</span>
            <strong className="text-sm text-[#18181B] block mt-0.5">Lunch & Dinner</strong>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
            <span className="text-xs text-zinc-500 font-medium block">Current Period</span>
            <strong className="text-sm text-[#18181B] block mt-0.5">{sub.startDate} to {sub.endDate}</strong>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
            <span className="text-xs text-zinc-500 font-medium block">Packaging Protocol</span>
            <strong className="text-sm text-emerald-700 block mt-0.5">100% Bagasse (Zero Plastic)</strong>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            to="/customer/pause"
            className="px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800 transition flex items-center gap-1.5"
          >
            <PauseCircle className="w-4 h-4 text-[#D90416]" />
            <span>Pause My Meals</span>
          </Link>
          <Link
            to="/customer/menu"
            className="px-4 py-2.5 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:border-[#D90416] transition flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4 text-amber-600" />
            <span>View 30-Day Menu</span>
          </Link>
          <Link
            to="/customer/support"
            className="px-4 py-2.5 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:border-[#D90416] transition flex items-center gap-1.5"
          >
            <HelpCircle className="w-4 h-4 text-emerald-600" />
            <span>Change Delivery Slot</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
