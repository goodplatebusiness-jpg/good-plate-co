import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  Flame, CheckCircle2, AlertCircle, Clock, ShieldCheck, 
  ChefHat, LogOut, Package, ClipboardList, Layers, ArrowRight,
  Plus, Minus, Check, Users
} from 'lucide-react';

export default function KitchenDashboard() {
  const { 
    currentUser, logout, kitchenBatches, updateBatchStatus, 
    checklist, toggleChecklistItem, inventory, adjustStock, orders, updateOrderStatus 
  } = useApp();
  const navigate = useNavigate();

  // Exact 4 sections requested:
  // orders, meals, status, ingredients
  const [activeTab, setActiveTab] = useState('orders');

  const chef = currentUser || {
    name: "Chef Sanjeev Nair",
    title: "Executive Head Chef",
    facility: "Central Kitchen 01 (Whitefield)"
  };

  const activeOrders = orders ? orders.filter(o => o.status !== 'Cancelled') : [];
  const lunchOrders = activeOrders.filter(o => !o.slotLabel || o.slotLabel.toLowerCase().includes('lunch'));
  const dinnerOrders = activeOrders.filter(o => o.slotLabel && o.slotLabel.toLowerCase().includes('dinner'));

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

  const navTabs = [
    { id: 'orders', label: "Today's Orders", icon: Users, count: activeOrders.length },
    { id: 'meals', label: "Meals to Prepare", icon: Flame, count: "142 Portions" },
    { id: 'status', label: "Preparation Status", icon: Layers, count: `${kitchenBatches.length} Batches` },
    { id: 'ingredients', label: "Ingredients Required", icon: Package, count: `${inventory.length} Items` }
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] flex flex-col md:flex-row">
      
      {/* =========================================================================
          KITCHEN SIDEBAR
          ========================================================================= */}
      <aside className="w-full md:w-64 bg-[#18181B] text-white shrink-0 p-5 flex flex-col justify-between">
        <div className="space-y-6">
          
          {/* Brand */}
          <Link to="/" className="flex items-center gap-3 pb-4 border-b border-zinc-800">
            <img src="/logo.png" alt="GPC Logo" className="h-10 w-auto object-contain bg-white/10 rounded-lg p-1" />
            <div>
              <span className="font-extrabold text-sm text-white block font-display">THE GOOD PLATE</span>
              <span className="text-[10px] font-bold text-[#FFB800] tracking-wider uppercase block">Kitchen Operations</span>
            </div>
          </Link>

          {/* Chef Badge */}
          <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFB800] text-black flex items-center justify-center font-bold text-sm shrink-0">
              <ChefHat className="w-5 h-5" />
            </div>
            <div className="truncate">
              <span className="text-xs font-bold text-white block truncate">{chef.name}</span>
              <span className="text-[10px] text-zinc-400 block truncate">{chef.title || 'Head Chef'}</span>
              <span className="text-[9px] text-[#25D366] font-bold block mt-0.5">● Kitchen Line Active</span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="space-y-1.5">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    isActive 
                      ? 'bg-[#D90416] text-white shadow-brand' 
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-zinc-800 text-zinc-400'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </nav>

        </div>

        {/* Footer actions */}
        <div className="pt-6 border-t border-zinc-800 space-y-2">
          <Link
            to="/"
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-zinc-400 hover:text-white rounded-lg transition"
          >
            <span>← Back to Website</span>
          </Link>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-400 hover:bg-zinc-900 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* =========================================================================
          MAIN KITCHEN VIEW
          ========================================================================= */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
        
        {/* =======================================================================
            TAB 1: TODAY'S ORDERS
            ======================================================================= */}
        {activeTab === 'orders' && (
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
        )}

        {/* =======================================================================
            TAB 2: MEALS TO PREPARE
            ======================================================================= */}
        {activeTab === 'meals' && (
          <div className="space-y-6">
            
            <div>
              <h1 className="text-2xl font-extrabold text-[#18181B]">Meals to Prepare</h1>
              <p className="text-xs text-zinc-600">Consolidated portion quantities to cook for today's lunch and dinner drops.</p>
            </div>

            {/* Meal summary cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-semibold block">Lunch Thalis</span>
                <strong className="text-3xl font-extrabold text-[#D90416] block mt-1">112</strong>
                <span className="text-xs text-zinc-600 mt-1 block">Drop: 12:30 PM Sharp</span>
              </div>

              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-semibold block">Dinner Portions</span>
                <strong className="text-3xl font-extrabold text-amber-600 block mt-1">88</strong>
                <span className="text-xs text-zinc-600 mt-1 block">Drop: 8:00 PM Sharp</span>
              </div>

              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-semibold block">Breakfast Wraps</span>
                <strong className="text-3xl font-extrabold text-emerald-600 block mt-1">48</strong>
                <span className="text-xs text-zinc-600 mt-1 block">Morning 8:00 AM</span>
              </div>

              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-semibold block">Evening Snacks</span>
                <strong className="text-3xl font-extrabold text-purple-600 block mt-1">38</strong>
                <span className="text-xs text-zinc-600 mt-1 block">Evening 5:00 PM</span>
              </div>
            </div>

            {/* Detailed Dish-Wise Cook Sheet */}
            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
              <h3 className="font-bold text-base text-[#18181B]">Dish-Wise Cook Sheet (Today: Punjabi Protein Power)</h3>
              
              <div className="space-y-3">
                {[
                  { dish: 'Amritsari Punjabi Chole (Slow Cooked)', portions: 112, pot: 'Kettle 01 (Steam Jacketed)', leadTime: '60 mins', temp: '95°C' },
                  { dish: 'Handmade Multigrain Phulkas', portions: 336, pot: 'Flatbed Gas Griddle', leadTime: '45 mins', temp: 'Direct Flame' },
                  { dish: 'Ruby Beetroot & Mint Curd Raita', portions: 112, pot: 'Cold Prep Station', leadTime: '20 mins', temp: '4°C Chilled' },
                  { dish: 'Fresh Crunchy Kachumber Salad', portions: 112, pot: 'Salad Prep Room', leadTime: '25 mins', temp: 'Fresh Toss' },
                  { dish: 'Palak Paneer + Jeera Rice (Dinner)', portions: 88, pot: 'Kettle 02', leadTime: '50 mins', temp: '90°C' }
                ].map((item, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <strong className="text-sm font-bold text-[#18181B] block">{item.dish}</strong>
                      <span className="text-xs text-zinc-500">Equipment: {item.pot} • Target Temp: {item.temp}</span>
                    </div>
                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <span className="text-lg font-extrabold text-[#D90416] block">{item.portions}</span>
                        <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Units Needed</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* =======================================================================
            TAB 3: PREPARATION STATUS
            ======================================================================= */}
        {activeTab === 'status' && (
          <div className="space-y-6">
            
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-extrabold text-[#18181B]">Preparation Status</h1>
                <p className="text-xs text-zinc-600">Track and advance live cooking and packaging batches.</p>
              </div>
            </div>

            {/* Batch Cards */}
            <div className="space-y-4">
              {kitchenBatches.map((batch) => (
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
        )}

        {/* =======================================================================
            TAB 4: INGREDIENTS REQUIRED
            ======================================================================= */}
        {activeTab === 'ingredients' && (
          <div className="space-y-6">
            
            <div>
              <h1 className="text-2xl font-extrabold text-[#18181B]">Ingredients Required</h1>
              <p className="text-xs text-zinc-600">Raw materials bill-of-materials and live inventory stock status.</p>
            </div>

            {/* Inventory table */}
            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
              <div className="p-5 border-b border-zinc-100 flex items-center justify-between">
                <h3 className="font-bold text-base text-[#18181B]">Pantry & Cold Storage Items</h3>
                <span className="text-xs text-zinc-500">Click + / - to adjust current stock levels</span>
              </div>

              <div className="divide-y divide-zinc-100">
                {inventory.map((item) => (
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
                {checklist.map((item) => (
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
        )}

      </main>

    </div>
  );
}
