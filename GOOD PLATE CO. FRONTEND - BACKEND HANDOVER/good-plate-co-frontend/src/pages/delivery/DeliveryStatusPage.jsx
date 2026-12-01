import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Truck, CheckCircle2, Clock, Check, AlertCircle } from 'lucide-react';

export default function DeliveryStatusPage() {
  const { orders, updateOrderStatus } = useApp();
  const [feedback, setFeedback] = useState(null);

  const assignedOrders = orders || [];
  const activeOrders = assignedOrders.filter(o => o.status !== 'Delivered' && o.status !== 'Failed Delivery');

  const handleUpdate = (orderId, newStatus) => {
    updateOrderStatus(orderId, newStatus);
    setFeedback(`Order ${orderId} status updated to "${newStatus}"!`);
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#18181B]">Update Live Delivery Status</h2>
        <p className="text-xs text-zinc-600">Quickly toggle order progression between In Kitchen, Picked Up / Out for Delivery, and Delivered.</p>
      </div>

      {feedback && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#25D366] shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="space-y-4">
        {activeOrders.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-2">
            <h3 className="font-bold text-base text-[#18181B]">No pending drops to update</h3>
            <p className="text-xs text-zinc-500">All assigned parcels for today have been completed or marked.</p>
          </div>
        ) : (
          activeOrders.map((ord) => (
            <div key={ord.id} className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-base font-bold text-[#18181B]">{ord.customerName}</strong>
                    <span className="text-xs font-mono text-zinc-400">({ord.id})</span>
                  </div>
                  <span className="text-xs text-[#D90416] font-semibold">{ord.slotLabel || 'Lunch Drop'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-500">Current Status:</span>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-800">
                    {ord.status}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleUpdate(ord.id, 'Packed')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    ord.status === 'Packed' ? 'bg-[#18181B] text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  Packed at Kitchen
                </button>

                <button
                  onClick={() => handleUpdate(ord.id, 'Out for Delivery')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    ord.status === 'Out for Delivery' ? 'bg-amber-500 text-white shadow-sm' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  Out for Delivery
                </button>

                <button
                  onClick={() => handleUpdate(ord.id, 'Delivered')}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#25D366] hover:bg-emerald-600 text-white transition shadow-sm ml-auto"
                >
                  Mark Delivered ✓
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
