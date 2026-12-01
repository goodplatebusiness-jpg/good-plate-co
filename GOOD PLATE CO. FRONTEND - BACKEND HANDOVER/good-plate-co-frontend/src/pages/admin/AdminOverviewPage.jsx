import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { RefreshCw, Users, Flame, DollarSign, ShieldCheck } from 'lucide-react';

export default function AdminOverviewPage() {
  const { orders, requests, resetDemoData } = useApp();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#18181B]">Operations Overview</h1>
          <p className="text-xs text-zinc-600">High-level summary of active subscriptions, meals, and facility status.</p>
        </div>

        <button
          onClick={() => { resetDemoData(); alert("Demo dataset restored to initial state."); }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-300 text-zinc-700 text-xs font-semibold hover:bg-white transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reset Demo Data</span>
        </button>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-medium block">Active Subscribers</span>
          <strong className="text-3xl font-extrabold text-[#18181B] block mt-1">452</strong>
          <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">↑ 18 this week</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-medium block">Today's Meals</span>
          <strong className="text-3xl font-extrabold text-[#D90416] block mt-1">142</strong>
          <span className="text-[11px] text-zinc-600 mt-1 block">112 Lunch • 30 Dinner</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-medium block">Monthly Revenue</span>
          <strong className="text-3xl font-extrabold text-[#FFB800] block mt-1">₹6,84,500</strong>
          <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">94.2% renewal rate</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-xs text-zinc-500 font-medium block">Kitchen Operations</span>
          <strong className="text-3xl font-extrabold text-[#25D366] block mt-1">100% SOP</strong>
          <span className="text-[11px] text-zinc-600 mt-1 block">Bagasse trays active</span>
        </div>
      </div>

      {/* Quick Actions & Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-2 bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <h3 className="font-bold text-base text-[#18181B]">Recent Live Orders</h3>
            <Link to="/admin/orders" className="text-xs text-[#D90416] font-bold hover:underline">
              View All Orders →
            </Link>
          </div>

          <div className="space-y-2">
            {(orders || []).slice(0, 4).map((ord) => (
              <div key={ord.id} className="p-3 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center justify-between text-xs">
                <div>
                  <strong className="text-[#18181B] block">{ord.customerName}</strong>
                  <span className="text-zinc-600">{ord.dishName || 'Veg Thali'} • {ord.slotLabel}</span>
                </div>
                <span className={`px-2.5 py-1 rounded-full font-bold ${
                  ord.status === 'Delivered' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {ord.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Operations Health */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
          <h3 className="font-bold text-base text-[#18181B]">Facility Health</h3>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500 block">Central Kitchen 01</span>
              <strong className="text-[#18181B] block mt-0.5">Whitefield, Bengaluru</strong>
              <span className="text-[10px] text-emerald-700 font-bold block mt-1">● Line 1 & 2 Operational</span>
            </div>

            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500 block">Packaging Protocol</span>
              <strong className="text-emerald-700 block mt-0.5">100% Sugarcane Bagasse</strong>
              <span className="text-[10px] text-zinc-500 block mt-1">Zero plastic used today</span>
            </div>

            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500 block">Customer Support Queue</span>
              <strong className="text-[#D90416] block mt-0.5">{(requests || []).filter(r => r.status === 'Pending').length} Pending Requests</strong>
              <Link to="/admin/requests" className="text-[10px] text-[#D90416] font-bold hover:underline block mt-1">
                Open Request Queue →
              </Link>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
