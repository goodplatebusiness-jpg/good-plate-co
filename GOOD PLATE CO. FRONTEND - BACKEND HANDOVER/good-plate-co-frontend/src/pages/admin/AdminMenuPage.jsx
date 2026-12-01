import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Edit2 } from 'lucide-react';

export default function AdminMenuPage() {
  const { menu, updateMenuItem } = useApp();

  const [editMenuModal, setEditMenuModal] = useState(false);
  const [selectedDayMenu, setSelectedDayMenu] = useState(null);
  const [selectedSlotKey, setSelectedSlotKey] = useState('lunch');
  const [editedDishName, setEditedDishName] = useState('');
  const [editedKcal, setEditedKcal] = useState(0);
  const [editedProtein, setEditedProtein] = useState(0);

  const handleOpenEditMenu = (dayObj, slotKey) => {
    setSelectedDayMenu(dayObj);
    setSelectedSlotKey(slotKey);
    const dish = dayObj.meals?.[slotKey] || dayObj[slotKey] || {};
    setEditedDishName(dish.name || '');
    setEditedKcal(dish.nutrition?.calories || dish.kcal || 500);
    setEditedProtein(parseInt(dish.nutrition?.protein) || dish.protein || 20);
    setEditMenuModal(true);
  };

  const handleSaveMenuDish = (e) => {
    e.preventDefault();
    if (!selectedDayMenu) return;
    updateMenuItem(selectedDayMenu.day, selectedSlotKey, {
      name: editedDishName,
      kcal: Number(editedKcal),
      protein: Number(editedProtein)
    });
    setEditMenuModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#18181B]">30-Day Menu Master</h1>
          <p className="text-xs text-zinc-600">Master database of recipes, nutrition, and daily cycles from the PDF menu.</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-5 space-y-4">
        <div className="divide-y divide-zinc-100 max-h-[650px] overflow-y-auto">
          {(menu || []).slice(0, 15).map((d) => (
            <div key={d.day} className="py-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-[#D90416] font-bold">
                    Day {d.day}
                  </span>
                  <strong className="text-sm text-[#18181B]">{d.dayName || `Day ${d.day}`} • {d.theme || 'Homestyle Special'}</strong>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-zinc-500 uppercase block">Lunch</span>
                    <strong className="text-xs text-[#18181B] block">{d.meals?.lunch?.name || d.lunch?.name || 'Rajasthani Gatta Curry'}</strong>
                    <span className="text-[10px] text-zinc-500">
                      {d.meals?.lunch?.nutrition?.calories || d.lunch?.kcal || 520} kcal • {d.meals?.lunch?.nutrition?.protein || `${d.lunch?.protein || 18}g`} protein
                    </span>
                  </div>
                  <button
                    onClick={() => handleOpenEditMenu(d, 'lunch')}
                    className="p-1.5 rounded-lg hover:bg-white text-zinc-500 hover:text-[#D90416]"
                    title="Edit dish"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-zinc-500 uppercase block">Dinner</span>
                    <strong className="text-xs text-[#18181B] block">{d.meals?.dinner?.name || d.dinner?.name || 'Palak Paneer + Jeera Rice'}</strong>
                    <span className="text-[10px] text-zinc-500">
                      {d.meals?.dinner?.nutrition?.calories || d.dinner?.kcal || 480} kcal • {d.meals?.dinner?.nutrition?.protein || `${d.dinner?.protein || 20}g`} protein
                    </span>
                  </div>
                  <button
                    onClick={() => handleOpenEditMenu(d, 'dinner')}
                    className="p-1.5 rounded-lg hover:bg-white text-zinc-500 hover:text-[#D90416]"
                    title="Edit dish"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Edit Menu Modal */}
      {editMenuModal && selectedDayMenu && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSaveMenuDish} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-[#E8D6BD]">
            <h3 className="text-lg font-bold text-[#18181B]">
              Edit Day {selectedDayMenu.day} {selectedSlotKey.toUpperCase()}
            </h3>

            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Dish Name</label>
              <input
                type="text"
                value={editedDishName}
                onChange={e => setEditedDishName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Calories (kcal)</label>
                <input
                  type="number"
                  value={editedKcal}
                  onChange={e => setEditedKcal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Protein (g)</label>
                <input
                  type="number"
                  value={editedProtein}
                  onChange={e => setEditedProtein(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditMenuModal(false)}
                className="px-4 py-2 rounded-xl border text-xs font-bold text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#D90416] text-white text-xs font-bold hover:bg-[#B00312] transition shadow-brand"
              >
                Update Dish
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
