import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Truck, ArrowRight } from 'lucide-react';

export default function AdminDeliveryPage() {
  const { orders } = useApp();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#18181B]">Delivery Fleet</h1>
        <p className="text-xs text-zinc-600">Delivery riders, vehicle tracking, and drop completion metrics.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#25D366] text-black font-bold flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <strong className="text-sm text-[#18181B] block">Ramesh Kumar (EV-4421)</strong>
              <span className="text-xs text-zinc-500">Zone 4: Bellandur - HSR - Sarjapur</span>
            </div>
          </div>
          <div className="text-xs text-zinc-600 space-y-1">
            <p>Status: <strong className="text-[#25D366]">Active on Delivery Route</strong></p>
            <p>Completed Drops Today: <strong>{(orders || []).filter(o => o.status === 'Delivered').length}</strong></p>
          </div>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFB800] text-black font-bold flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <strong className="text-sm text-[#18181B] block">Suresh Gowda (EV-8890)</strong>
              <span className="text-xs text-zinc-500">Zone 2: Whitefield - ITPL</span>
            </div>
          </div>
          <div className="text-xs text-zinc-600 space-y-1">
            <p>Status: <strong className="text-zinc-600">Standby for Dinner Shift</strong></p>
            <p>Next Scheduled Drop: <strong>7:30 PM</strong></p>
          </div>
        </div>
      </div>

      <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft flex items-center justify-between">
        <div>
          <h3 className="font-bold text-base text-[#18181B]">Dedicated Rider Portal</h3>
          <p className="text-xs text-zinc-600">Switch to the delivery rider mobile app view for parcel updates.</p>
        </div>
        <Link 
          to="/delivery/dashboard" 
          className="px-4 py-2.5 rounded-xl bg-[#18181B] text-white text-xs font-bold shadow-soft hover:bg-zinc-800 transition inline-flex items-center gap-1.5"
        >
          <span>Open Rider App</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
