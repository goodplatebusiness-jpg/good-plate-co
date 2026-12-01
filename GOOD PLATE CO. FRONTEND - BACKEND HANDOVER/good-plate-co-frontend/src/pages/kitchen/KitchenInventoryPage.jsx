import React from 'react';
import { useApp } from '../../context/AppContext';

export default function KitchenInventoryPage() {
  const { inventory, adjustStock, checklist, toggleChecklistItem } = useApp();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#18181B]">Ingredients Required & Pantry</h1>
        <p className="text-xs text-zinc-600">Raw materials bill-of-materials and live inventory stock status.</p>
      </div>

      {/* Inventory table */}
      <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
        <div className="p-5 border-b border-zinc-100 flex items-center justify-between">
          <h3 className="font-bold text-base text-[#18181B]">Pantry & Cold Storage Items</h3>
          <span className="text-xs text-zinc-500">Click + / - to adjust current stock levels</span>
        </div>

        <div className="divide-y divide-zinc-100">
          {(inventory || []).map((item) => (
            <div key={item.id} className="p-4 flex items-center justify-between gap-4 text-xs">
              <div>
                <strong className="text-sm text-[#18181B] block">{item.name}</strong>
                <span className="text-zinc-500">Category: {item.category} • Required for today: {item.dailyRequired || '15'} {item.unit}</span>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-sm font-bold text-[#18181B] block">{item.closingStock} {item.unit}</span>
                  <span className={`text-[10px] font-bold ${
                    item.closingStock <= item.minThreshold ? 'text-red-600' : 'text-emerald-700'
                  }`}>
                    {item.closingStock <= item.minThreshold ? 'Low Stock' : 'Adequate'}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => adjustStock(item.id, -1)}
                    className="w-7 h-7 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center font-bold"
                  >
                    -
                  </button>
                  <button
                    onClick={() => adjustStock(item.id, 1)}
                    className="w-7 h-7 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hygiene & SOP Checklist */}
      <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
        <h3 className="font-bold text-base text-[#18181B]">Daily Food Safety & Hygiene Checklist</h3>
        
        <div className="space-y-2">
          {(checklist || []).map((item) => (
            <div 
              key={item.id} 
              onClick={() => toggleChecklistItem(item.id)}
              className="p-3 rounded-xl border border-zinc-200 flex items-center justify-between cursor-pointer hover:bg-[#FFF9F0] transition"
            >
              <div className="flex items-center gap-3">
                <div className={`w-5 h-5 rounded-md flex items-center justify-center text-xs ${
                  item.done ? 'bg-[#25D366] text-white' : 'border border-zinc-300'
                }`}>
                  {item.done && '✓'}
                </div>
                <span className={`text-xs font-medium ${item.done ? 'text-zinc-500 line-through' : 'text-zinc-800'}`}>
                  {item.task}
                </span>
              </div>

              <span className="text-[11px] text-zinc-400">
                {item.done ? `Checked by ${item.checkedBy}` : 'Pending'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
