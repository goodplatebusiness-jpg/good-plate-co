import React from 'react';
import { useApp } from '../../context/AppContext';
import { CheckCircle2, MapPin, Calendar, Clock } from 'lucide-react';

export default function DeliveryHistoryPage() {
  const { orders } = useApp();

  const assignedOrders = orders || [];
  const completedDeliveries = assignedOrders.filter(o => o.status === 'Delivered');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#18181B]">Completed Drops History</h2>
        <span className="text-xs text-zinc-500">Verified deliveries for this route</span>
      </div>

      {completedDeliveries.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-2">
          <p className="text-xs text-zinc-500">No deliveries marked completed yet today.</p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden divide-y divide-zinc-100">
          {completedDeliveries.map((ord) => (
            <div key={ord.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
                  <strong className="text-sm font-bold text-[#18181B]">{ord.customerName}</strong>
                  <span className="text-xs font-mono text-zinc-400">({ord.id})</span>
                </div>
                <p className="text-xs text-zinc-600 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>{ord.deliveryAddress || 'Bellandur, Bengaluru'}</span>
                </p>
                <div className="text-[11px] text-zinc-500 pt-0.5">
                  Meal: {ord.dishName || 'Rajasthani Gatta Curry + Phulkas'} • {ord.slotLabel || 'Lunch Drop'}
                </div>
              </div>

              <div className="text-right">
                <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full inline-block">
                  Delivered Successfully
                </span>
                <span className="text-[11px] text-zinc-400 block mt-1">
                  Delivered at {ord.deliveryTimestamp || '12:35 PM'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
