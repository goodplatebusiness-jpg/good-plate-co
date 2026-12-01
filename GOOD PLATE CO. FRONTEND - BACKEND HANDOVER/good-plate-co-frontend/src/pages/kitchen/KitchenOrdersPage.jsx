import React from 'react';
import { useApp } from '../../context/AppContext';

export default function KitchenOrdersPage() {
  const { orders, updateOrderStatus } = useApp();

  const activeOrders = orders ? orders.filter(o => o.status !== 'Cancelled') : [];
  const lunchOrders = activeOrders.filter(o => !o.slotLabel || o.slotLabel.toLowerCase().includes('lunch'));
  const dinnerOrders = activeOrders.filter(o => o.slotLabel && o.slotLabel.toLowerCase().includes('dinner'));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#18181B]">Today's Orders</h1>
          <p className="text-xs text-zinc-600">Active subscriber meal orders queued for kitchen preparation today.</p>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E8D6BD]">
            Lunch: <strong className="text-[#D90416]">{lunchOrders.length}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E8D6BD]">
            Dinner: <strong className="text-amber-600">{dinnerOrders.length}</strong>
          </span>
        </div>
      </div>

      {/* Orders List */}
      <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
        <div className="divide-y divide-zinc-100">
          {activeOrders.map((ord) => (
            <div key={ord.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F0]/40 transition">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <strong className="text-sm font-bold text-[#18181B]">{ord.customerName}</strong>
                  <span className="text-[11px] font-mono text-zinc-400">({ord.id})</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {ord.slotLabel || 'Lunch Drop'}
                  </span>
                </div>
                <p className="text-xs text-zinc-700 font-medium">{ord.dishName || 'Standard Veg Thali'}</p>
                <div className="flex items-center gap-3 text-xs text-zinc-500">
                  <span>📍 {ord.deliveryAddress || 'Bellandur, Bengaluru'}</span>
                  {ord.dietaryNotes && (
                    <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-semibold">
                      Note: {ord.dietaryNotes}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                  ord.status === 'Delivered' 
                    ? 'bg-emerald-100 text-emerald-800' 
                    : ord.status === 'Out for Delivery' || ord.status === 'Packed'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-red-100 text-[#D90416]'
                }`}>
                  {ord.status}
                </span>

                {ord.status !== 'Packed' && ord.status !== 'Delivered' && ord.status !== 'Out for Delivery' && (
                  <button
                    onClick={() => updateOrderStatus(ord.id, 'Packed')}
                    className="px-3.5 py-1.5 rounded-xl bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-bold transition"
                  >
                    Mark Packed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
