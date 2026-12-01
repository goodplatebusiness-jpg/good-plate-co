import React from 'react';
import { useApp } from '../../context/AppContext';

export default function KitchenStatusPage() {
  const { kitchenBatches, updateBatchStatus, orders, updateOrderStatus } = useApp();

  const batchStatuses = ['Planned', 'Preparing', 'Cooking', 'Portioned', 'Packed', 'Completed'];

  const handleAdvanceBatch = (batchId, currentStatus) => {
    const idx = batchStatuses.indexOf(currentStatus);
    if (idx !== -1 && idx < batchStatuses.length - 1) {
      const nextStatus = batchStatuses[idx + 1];
      updateBatchStatus(batchId, nextStatus);

      if (nextStatus === 'Packed') {
        orders.forEach(o => {
          if (o.status === 'Preparing' || o.status === 'Confirmed') {
            updateOrderStatus(o.id, 'Packed');
          }
        });
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#18181B]">Preparation Status</h1>
          <p className="text-xs text-zinc-600">Track and advance live cooking and packaging batches.</p>
        </div>
      </div>

      {/* Batch Cards */}
      <div className="space-y-4">
        {(kitchenBatches || []).map((batch) => (
          <div key={batch.id} className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider">{batch.slot} Batch</span>
                  <span className="text-xs text-zinc-400 font-mono">({batch.id})</span>
                </div>
                <h3 className="text-lg font-bold text-[#18181B] mt-0.5">{batch.name}</h3>
              </div>

              <div className="flex items-center gap-3">
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                  batch.status === 'Completed' || batch.status === 'Packed' 
                    ? 'bg-emerald-100 text-emerald-800' 
                    : batch.status === 'Cooking' 
                    ? 'bg-amber-100 text-amber-800' 
                    : 'bg-zinc-100 text-zinc-800'
                }`}>
                  Current Status: {batch.status}
                </span>

                {batch.status !== 'Completed' && (
                  <button
                    onClick={() => handleAdvanceBatch(batch.id, batch.status)}
                    className="px-4 py-2 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold shadow-brand transition"
                  >
                    Advance Status →
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <span className="text-zinc-500 block">Total Quantity</span>
                <strong className="text-sm text-[#18181B] block mt-0.5">{batch.quantity} Portions</strong>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <span className="text-zinc-500 block">Lead Chef</span>
                <strong className="text-sm text-[#18181B] block mt-0.5">{batch.cookLead || 'Chef Sanjeev'}</strong>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <span className="text-zinc-500 block">Packaging</span>
                <strong className="text-sm text-emerald-700 block mt-0.5">Sugarcane Bagasse</strong>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <span className="text-zinc-500 block">Target Dispatch</span>
                <strong className="text-sm text-[#18181B] block mt-0.5">{batch.dispatchTime || '11:45 AM'}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
