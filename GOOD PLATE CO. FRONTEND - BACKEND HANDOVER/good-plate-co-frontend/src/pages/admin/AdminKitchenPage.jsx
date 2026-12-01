import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Flame, CheckCircle2, ShieldCheck, ArrowRight } from 'lucide-react';

export default function AdminKitchenPage() {
  const { inventory, kitchenBatches } = useApp();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#18181B]">Kitchen Operations</h1>
        <p className="text-xs text-zinc-600">Facility status, portion production counts, and raw material health.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-zinc-500 block">Today's Batch Load</span>
          <strong className="text-2xl font-extrabold text-[#18181B] block mt-1">142 Portions</strong>
          <span className="text-zinc-500 mt-1 block">100% Bagasse packaged</span>
        </div>
        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-zinc-500 block">Pantry Inventory Items</span>
          <strong className="text-2xl font-extrabold text-[#25D366] block mt-1">{inventory?.length || 8} SKUs</strong>
          <span className="text-zinc-500 mt-1 block">All stocks adequate</span>
        </div>
        <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
          <span className="text-zinc-500 block">Hygiene Checklist</span>
          <strong className="text-2xl font-extrabold text-[#FFB800] block mt-1">100% Verified</strong>
          <span className="text-zinc-500 mt-1 block">Sanitized before morning line</span>
        </div>
      </div>

      <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft flex items-center justify-between">
        <div>
          <h3 className="font-bold text-base text-[#18181B]">Dedicated Kitchen Portal</h3>
          <p className="text-xs text-zinc-600">Switch to the real-time kitchen line display for cooks and expeditors.</p>
        </div>
        <Link 
          to="/kitchen/dashboard" 
          className="px-4 py-2.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition inline-flex items-center gap-1.5"
        >
          <span>Open Kitchen Line</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
