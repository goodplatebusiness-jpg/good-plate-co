import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Edit2 } from 'lucide-react';

export default function AdminSubscriptionsPage() {
  const { plans, updatePlan } = useApp();

  const [editPlanModal, setEditPlanModal] = useState(false);
  const [selectedPlanToEdit, setSelectedPlanToEdit] = useState(null);
  const [editedPrice, setEditedPrice] = useState(0);

  const handleOpenEditPlan = (plan) => {
    setSelectedPlanToEdit(plan);
    setEditedPrice(plan.price);
    setEditPlanModal(true);
  };

  const handleSavePlanPrice = (e) => {
    e.preventDefault();
    if (!selectedPlanToEdit) return;
    updatePlan(selectedPlanToEdit.id, { price: Number(editedPrice) });
    setEditPlanModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#18181B]">Subscription Plans</h1>
          <p className="text-xs text-zinc-600">Configure plan pricing, meal durations, and subscriber offerings.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {(plans || []).map((plan) => (
          <div key={plan.id} className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#18181B]">{plan.name}</h3>
                <span className="text-xs text-zinc-500">{plan.durationDays} Days Duration</span>
              </div>
              <span className="text-2xl font-extrabold text-[#D90416]">₹{plan.price}</span>
            </div>

            <p className="text-xs text-zinc-600">{plan.description}</p>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-semibold text-zinc-500">
                ₹{plan.perMealPrice || Math.round(plan.price / plan.durationDays)} per meal
              </span>
              <button
                onClick={() => handleOpenEditPlan(plan)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-300 hover:border-[#D90416] text-xs font-bold transition"
              >
                <Edit2 className="w-3.5 h-3.5 text-[#D90416]" />
                <span>Edit Price</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Plan Modal */}
      {editPlanModal && selectedPlanToEdit && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSavePlanPrice} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-[#E8D6BD]">
            <h3 className="text-lg font-bold text-[#18181B]">Edit Plan Price: {selectedPlanToEdit.name}</h3>
            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Total Plan Price (₹)</label>
              <input
                type="number"
                value={editedPrice}
                onChange={e => setEditedPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-sm font-bold"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditPlanModal(false)}
                className="px-4 py-2 rounded-xl border text-xs font-bold text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#D90416] text-white text-xs font-bold hover:bg-[#B00312] transition shadow-brand"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
