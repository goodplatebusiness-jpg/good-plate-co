import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Sparkles, Clock, ShieldCheck, PauseCircle, HelpCircle } from 'lucide-react';

export default function CustomerOverviewPage() {
  const { currentUser, subscription, todaysOrder, userAddresses, pausedMeals } = useApp();
  const navigate = useNavigate();

  const user = currentUser || {
    name: "Priya Sharma",
    email: "customer@thegoodplate.com"
  };

  const sub = subscription || {
    planName: "Ghar Ka Khana – Daily Thali",
    daysRemaining: 18,
    totalDays: 24,
    status: "Active"
  };

  const todayOrder = todaysOrder || {
    slotLabel: "Lunch Slot (12:30 PM - 1:30 PM)",
    dishName: "Rajasthani Gatta Curry + Phulkas",
    status: "Out for Delivery",
    estimatedDeliveryTime: "12:35 PM"
  };

  return (
    <div className="space-y-6">
      {/* Friendly Greeting Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider">Welcome Back</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#18181B]">
            Hello, {user.name ? user.name.split(' ')[0] : 'Priya'} 👋
          </h1>
          <p className="text-zinc-600 text-sm">
            Your healthy, chef-crafted meals are on schedule for today.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/customer/pause"
            className="px-4 py-2.5 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:border-[#D90416] hover:text-[#D90416] bg-white transition shadow-sm"
          >
            Pause My Meals
          </Link>
          <Link
            to="/customer/menu"
            className="px-4 py-2.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition"
          >
            View Today's Menu
          </Link>
        </div>
      </div>

      {/* Today's Meal Card */}
      <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#25D366] animate-pulse"></span>
            <h3 className="font-bold text-base text-[#18181B]">Today's Meal in Progress</h3>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
            {todayOrder.status}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="md:col-span-2 space-y-2">
            <span className="text-xs text-[#D90416] font-bold uppercase tracking-wider block">
              {todayOrder.slotLabel}
            </span>
            <h4 className="text-xl font-extrabold text-[#18181B]">
              {todayOrder.dishName}
            </h4>
            <p className="text-xs text-zinc-600">
              Served with 3 multigrain phulkas, fresh beetroot raita & crunchy kachumber. Packed hot in 100% compostable sugarcane bagasse.
            </p>
            <div className="flex items-center gap-4 pt-1 text-xs text-zinc-500">
              <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                <ShieldCheck className="w-4 h-4" /> 100% Pure Vegetarian
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Clock className="w-4 h-4 text-[#D90416]" /> Estimated: {todayOrder.estimatedDeliveryTime}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3 text-center sm:text-left">
            <span className="text-xs font-bold text-zinc-700 block">Delivery Details</span>
            <p className="text-xs text-zinc-600 truncate">
              📍 {userAddresses && userAddresses[0] ? userAddresses[0].line1 : 'Flat 402, Green Glen'}
            </p>
            <Link
              to="/customer/tracking"
              className="block text-center w-full py-2.5 rounded-xl bg-[#18181B] text-white text-xs font-bold hover:bg-zinc-800 transition"
            >
              Track My Delivery →
            </Link>
          </div>
        </div>
      </div>

      {/* Quick 3 Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link 
          to="/customer/subscription" 
          className="p-5 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft hover:border-[#D90416] transition group block"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-zinc-500 font-medium">My Active Plan</span>
            <Sparkles className="w-4 h-4 text-[#FFB800]" />
          </div>
          <div className="text-lg font-bold text-[#18181B] group-hover:text-[#D90416] transition">
            {sub.planName}
          </div>
          <div className="mt-1 text-xs text-zinc-600">
            <strong className="text-[#D90416]">{sub.daysRemaining} days</strong> remaining
          </div>
        </Link>

        <Link 
          to="/customer/pause" 
          className="p-5 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft hover:border-[#D90416] transition group block"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-zinc-500 font-medium">Upcoming Pauses</span>
            <PauseCircle className="w-4 h-4 text-[#D90416]" />
          </div>
          <div className="text-lg font-bold text-[#18181B]">
            {pausedMeals && pausedMeals.length > 0 ? `${pausedMeals.length} Day(s) Paused` : 'No Meals Paused'}
          </div>
          <div className="mt-1 text-xs text-zinc-600">
            Pause anytime before cutoff
          </div>
        </Link>

        <Link 
          to="/customer/support" 
          className="p-5 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft hover:border-[#D90416] transition group block"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-zinc-500 font-medium">Concierge Help</span>
            <HelpCircle className="w-4 h-4 text-[#25D366]" />
          </div>
          <div className="text-lg font-bold text-[#18181B]">
            WhatsApp Support
          </div>
          <div className="mt-1 text-xs text-zinc-600">
            Instant help: +91 98765 43210
          </div>
        </Link>
      </div>
    </div>
  );
}
