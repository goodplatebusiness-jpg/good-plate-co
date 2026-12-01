import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Truck, CheckCircle2, Clock, LogOut, History, Activity } from 'lucide-react';

export default function DeliveryLayout() {
  const { currentUser, logout, orders } = useApp();
  const navigate = useNavigate();

  const rider = currentUser || {
    name: "Ramesh Kumar",
    vehicleNumber: "KA-01-EQ-4421 (EV)",
    assignedZone: "Zone 4: Bellandur - HSR - Sarjapur Road"
  };

  const assignedOrders = orders || [];
  const pendingDeliveries = assignedOrders.filter(o => o.status !== 'Delivered' && o.status !== 'Failed Delivery');
  const completedDeliveries = assignedOrders.filter(o => o.status === 'Delivered');

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] pb-16">
      
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#18181B] text-white px-4 py-3 border-b border-zinc-800 shadow-sm">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#25D366] text-black flex items-center justify-center font-bold">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-white block">{rider.name}</span>
              <span className="text-[10px] text-[#25D366] font-semibold block">{rider.assignedZone}</span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold bg-zinc-800 text-zinc-300 px-2.5 py-1 rounded-lg">
              {rider.vehicleNumber?.split(' ')[0] || 'EV RIDER'}
            </span>
            <button
              onClick={() => { logout(); navigate('/login'); }}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        
        {/* Metric Bar */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-4 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft">
            <span className="text-xs text-zinc-500 font-medium block">Total Assigned</span>
            <strong className="text-2xl font-extrabold text-[#18181B] block mt-0.5">{assignedOrders.length}</strong>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft">
            <span className="text-xs text-zinc-500 font-medium block">Pending Drops</span>
            <strong className="text-2xl font-extrabold text-[#D90416] block mt-0.5">{pendingDeliveries.length}</strong>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft">
            <span className="text-xs text-zinc-500 font-medium block">Completed Drops</span>
            <strong className="text-2xl font-extrabold text-[#25D366] block mt-0.5">{completedDeliveries.length}</strong>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 bg-white p-1 rounded-2xl border border-[#E8D6BD] shadow-sm">
          <NavLink
            to="/delivery/dashboard"
            end
            className={({ isActive }) => `flex-1 py-2.5 rounded-xl text-xs font-bold text-center transition ${
              isActive ? 'bg-[#D90416] text-white shadow-brand' : 'text-zinc-600 hover:text-black'
            }`}
          >
            Today's Deliveries ({pendingDeliveries.length} Pending)
          </NavLink>
          <NavLink
            to="/delivery/status"
            className={({ isActive }) => `flex-1 py-2.5 rounded-xl text-xs font-bold text-center transition ${
              isActive ? 'bg-[#D90416] text-white shadow-brand' : 'text-zinc-600 hover:text-black'
            }`}
          >
            Update Status
          </NavLink>
          <NavLink
            to="/delivery/history"
            className={({ isActive }) => `flex-1 py-2.5 rounded-xl text-xs font-bold text-center transition ${
              isActive ? 'bg-[#18181B] text-white shadow-sm' : 'text-zinc-600 hover:text-black'
            }`}
          >
            Delivery History ({completedDeliveries.length})
          </NavLink>
        </div>

        {/* Render child pages */}
        <Outlet />

      </div>
    </div>
  );
}
