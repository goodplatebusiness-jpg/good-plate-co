import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  LayoutDashboard, Users, Calendar, ShoppingBag, Flame, Truck, 
  MessageSquare, ChefHat, LogOut, Search, Filter, Edit2, CheckCircle2, 
  AlertCircle, DollarSign, RefreshCw, Sparkles, Clock, Check, X
} from 'lucide-react';

export default function AdminDashboard() {
  const { 
    currentUser, logout, orders, updateOrderStatus, requests, updateRequestStatus,
    inventory, plans, updatePlan, menu, updateMenuItem, resetDemoData 
  } = useApp();
  const navigate = useNavigate();

  // Exactly the 8 sections requested:
  // overview, customers, subscriptions, menu, orders, kitchen, delivery, requests
  const [activeTab, setActiveTab] = useState('overview');

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [requestStatusFilter, setRequestStatusFilter] = useState('all');

  // Plan editing modal
  const [editPlanModal, setEditPlanModal] = useState(false);
  const [selectedPlanToEdit, setSelectedPlanToEdit] = useState(null);
  const [editedPrice, setEditedPrice] = useState(0);

  // Menu editing modal
  const [editMenuModal, setEditMenuModal] = useState(false);
  const [selectedDayMenu, setSelectedDayMenu] = useState(null);
  const [selectedSlotKey, setSelectedSlotKey] = useState('lunch');
  const [editedDishName, setEditedDishName] = useState('');
  const [editedKcal, setEditedKcal] = useState(0);
  const [editedProtein, setEditedProtein] = useState(0);

  // Request resolution modal
  const [resolveModal, setResolveModal] = useState(false);
  const [selectedReq, setSelectedReq] = useState(null);
  const [resolutionStatus, setResolutionStatus] = useState('Resolved');
  const [adminResolutionNote, setAdminResolutionNote] = useState('');

  const adminUser = currentUser || {
    name: "Yogita Patil",
    title: "Founder & Operations Director",
    email: "admin@thegoodplate.com"
  };

  // Mock customers list for customers tab
  const mockCustomers = [
    { id: "usr-cust-001", name: "Priya Sharma", email: "priya@gmail.com", phone: "+91 98765 43210", plan: "Monthly Ghar (26 Days)", zone: "Bellandur", status: "Active" },
    { id: "usr-cust-002", name: "Rahul Deshmukh", email: "rahul.d@yahoo.com", phone: "+91 98111 22334", plan: "Weekly Fresh (7 Days)", zone: "HSR Layout", status: "Active" },
    { id: "usr-cust-003", name: "Ananya Iyer", email: "ananya.iyer@gmail.com", phone: "+91 99000 11223", plan: "Executive Wellness (High Protein)", zone: "Whitefield", status: "Active" },
    { id: "usr-cust-004", name: "Kunal Mehra", email: "kunal.m@outlook.com", phone: "+91 98450 99887", plan: "Trial Dabba (3 Days)", zone: "Indiranagar", status: "Active" }
  ];

  // Filtered orders
  const filteredOrders = orders.filter(o => {
    const matchesSearch = (o.customerName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (o.id || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (o.dishName || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filtered requests
  const filteredRequests = requests.filter(r => {
    const matchesStatus = requestStatusFilter === 'all' || r.status === requestStatusFilter;
    const matchesSearch = (r.customerName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (r.subject || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (r.id || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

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

  const handleOpenEditMenu = (dayObj, slotKey) => {
    setSelectedDayMenu(dayObj);
    setSelectedSlotKey(slotKey);
    const dish = dayObj[slotKey] || {};
    setEditedDishName(dish.name || '');
    setEditedKcal(dish.kcal || 500);
    setEditedProtein(dish.protein || 20);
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

  const handleOpenResolveReq = (req) => {
    setSelectedReq(req);
    setResolutionStatus(req.status === 'Pending' ? 'In Progress' : 'Resolved');
    setAdminResolutionNote(req.adminNotes || '');
    setResolveModal(true);
  };

  const handleSaveReqResolution = (e) => {
    e.preventDefault();
    if (!selectedReq) return;
    updateRequestStatus(selectedReq.id, resolutionStatus, adminResolutionNote);
    setResolveModal(false);
  };

  // Nav Tabs
  const navTabs = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'customers', label: 'Customers', icon: Users, count: '4 Active' },
    { id: 'subscriptions', label: 'Subscriptions', icon: Calendar, count: `${plans.length} Plans` },
    { id: 'menu', label: 'Menu', icon: ChefHat, count: '30 Days' },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, count: orders.length },
    { id: 'kitchen', label: 'Kitchen', icon: Flame },
    { id: 'delivery', label: 'Delivery', icon: Truck },
    { id: 'requests', label: 'Requests', icon: MessageSquare, count: requests.filter(r=>r.status==='Pending').length }
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] flex flex-col md:flex-row">
      
      {/* =========================================================================
          ADMIN SIDEBAR
          ========================================================================= */}
      <aside className="w-full md:w-64 bg-[#18181B] text-white shrink-0 p-5 flex flex-col justify-between">
        <div className="space-y-6">
          
          {/* Brand */}
          <Link to="/" className="flex items-center gap-3 pb-4 border-b border-zinc-800">
            <img src="/logo.png" alt="GPC Logo" className="h-10 w-auto object-contain bg-white/10 rounded-lg p-1" />
            <div>
              <span className="font-extrabold text-sm text-white block font-display">THE GOOD PLATE</span>
              <span className="text-[10px] font-bold text-[#D90416] tracking-wider uppercase block">Admin Control</span>
            </div>
          </Link>

          {/* Admin Profile */}
          <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D90416] text-white flex items-center justify-center font-bold text-sm shrink-0">
              YP
            </div>
            <div className="truncate">
              <strong className="text-xs font-bold text-white block truncate">{adminUser.name}</strong>
              <span className="text-[10px] text-zinc-400 block truncate">{adminUser.title || 'Director'}</span>
              <span className="text-[9px] text-[#25D366] font-bold block mt-0.5">● Administrator</span>
            </div>
          </div>

          {/* Navigation Items (The 8 requested) */}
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
                  {tab.count && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-zinc-800 text-zinc-400'
                    }`}>
                      {tab.count}
                    </span>
                  )}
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
          MAIN CONTENT AREA
          ========================================================================= */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
        
        {/* =======================================================================
            TAB 1: OVERVIEW
            ======================================================================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[#18181B]">Operations Overview</h1>
                <p className="text-xs text-zinc-600">High-level summary of active subscriptions, meals, and facility status.</p>
              </div>

              <button
                onClick={() => { resetDemoData(); alert("Demo dataset restored to initial state."); }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-300 text-zinc-700 text-xs font-semibold hover:bg-white transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset Demo Data</span>
              </button>
            </div>

            {/* 4 Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-medium block">Active Subscribers</span>
                <strong className="text-3xl font-extrabold text-[#18181B] block mt-1">452</strong>
                <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">↑ 18 this week</span>
              </div>

              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-medium block">Today's Meals</span>
                <strong className="text-3xl font-extrabold text-[#D90416] block mt-1">142</strong>
                <span className="text-[11px] text-zinc-600 mt-1 block">112 Lunch • 30 Dinner</span>
              </div>

              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-medium block">Monthly Revenue</span>
                <strong className="text-3xl font-extrabold text-[#FFB800] block mt-1">₹6,84,500</strong>
                <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">94.2% renewal rate</span>
              </div>

              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-xs text-zinc-500 font-medium block">Kitchen Operations</span>
                <strong className="text-3xl font-extrabold text-[#25D366] block mt-1">100% SOP</strong>
                <span className="text-[11px] text-zinc-600 mt-1 block">Bagasse trays active</span>
              </div>
            </div>

            {/* Quick Actions & Recent Orders */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="lg:col-span-2 bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                  <h3 className="font-bold text-base text-[#18181B]">Recent Live Orders</h3>
                  <button onClick={() => setActiveTab('orders')} className="text-xs text-[#D90416] font-bold hover:underline">
                    View All Orders →
                  </button>
                </div>

                <div className="space-y-2">
                  {orders.slice(0, 4).map((ord) => (
                    <div key={ord.id} className="p-3 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center justify-between text-xs">
                      <div>
                        <strong className="text-[#18181B] block">{ord.customerName}</strong>
                        <span className="text-zinc-600">{ord.dishName || 'Veg Thali'} • {ord.slotLabel}</span>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full font-bold ${
                        ord.status === 'Delivered' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {ord.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Operations Health */}
              <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
                <h3 className="font-bold text-base text-[#18181B]">Facility Health</h3>

                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <span className="text-zinc-500 block">Central Kitchen 01</span>
                    <strong className="text-[#18181B] block mt-0.5">Whitefield, Bengaluru</strong>
                    <span className="text-[10px] text-emerald-700 font-bold block mt-1">● Line 1 & 2 Operational</span>
                  </div>

                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <span className="text-zinc-500 block">Packaging Protocol</span>
                    <strong className="text-emerald-700 block mt-0.5">100% Sugarcane Bagasse</strong>
                    <span className="text-[10px] text-zinc-500 block mt-1">Zero plastic used today</span>
                  </div>

                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <span className="text-zinc-500 block">Customer Support Queue</span>
                    <strong className="text-[#D90416] block mt-0.5">{requests.filter(r=>r.status==='Pending').length} Pending Requests</strong>
                    <button onClick={() => setActiveTab('requests')} className="text-[10px] text-[#D90416] font-bold hover:underline block mt-1">
                      Open Request Queue →
                    </button>
                  </div>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* =======================================================================
            TAB 2: CUSTOMERS
            ======================================================================= */}
        {activeTab === 'customers' && (
          <div className="space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[#18181B]">Customer Directory</h1>
                <p className="text-xs text-zinc-600">Manage subscriber profiles, plans, delivery zones, and contact details.</p>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search customer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-4 py-2 rounded-xl border border-[#E8D6BD] text-xs bg-white w-64"
                />
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
              <div className="divide-y divide-zinc-100">
                {mockCustomers.map((cust) => (
                  <div key={cust.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F0]/40 transition text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <strong className="text-sm font-bold text-[#18181B]">{cust.name}</strong>
                        <span className="font-mono text-zinc-400">({cust.id})</span>
                      </div>
                      <p className="text-zinc-600">Email: {cust.email} • Phone: {cust.phone}</p>
                      <span className="text-zinc-500 block">Delivery Zone: <strong>{cust.zone}</strong></span>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <span className="font-bold text-[#D90416] block">{cust.plan}</span>
                        <span className="text-emerald-700 font-semibold">{cust.status}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* =======================================================================
            TAB 3: SUBSCRIPTIONS
            ======================================================================= */}
        {activeTab === 'subscriptions' && (
          <div className="space-y-6">
            
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-extrabold text-[#18181B]">Subscription Plans</h1>
                <p className="text-xs text-zinc-600">Configure plan pricing, meal durations, and subscriber offerings.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {plans.map((plan) => (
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

          </div>
        )}

        {/* =======================================================================
            TAB 4: MENU MASTER
            ======================================================================= */}
        {activeTab === 'menu' && (
          <div className="space-y-6">
            
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-extrabold text-[#18181B]">30-Day Menu Master</h1>
                <p className="text-xs text-zinc-600">Master database of recipes, nutrition, and daily cycles from the PDF menu.</p>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-5 space-y-4">
              <div className="divide-y divide-zinc-100 max-h-[600px] overflow-y-auto">
                {menu.slice(0, 15).map((d) => (
                  <div key={d.day} className="py-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-[#D90416] font-bold">
                          Day {d.day}
                        </span>
                        <strong className="text-sm text-[#18181B]">{d.dayName} • {d.theme}</strong>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="p-3 rounded-xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-zinc-500 uppercase block">Lunch</span>
                          <strong className="text-xs text-[#18181B] block">{d.lunch?.name}</strong>
                          <span className="text-[10px] text-zinc-500">{d.lunch?.kcal} kcal • {d.lunch?.protein}g protein</span>
                        </div>
                        <button
                          onClick={() => handleOpenEditMenu(d, 'lunch')}
                          className="p-1.5 rounded-lg hover:bg-white text-zinc-500 hover:text-[#D90416]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="p-3 rounded-xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-zinc-500 uppercase block">Dinner</span>
                          <strong className="text-xs text-[#18181B] block">{d.dinner?.name}</strong>
                          <span className="text-[10px] text-zinc-500">{d.dinner?.kcal} kcal • {d.dinner?.protein}g protein</span>
                        </div>
                        <button
                          onClick={() => handleOpenEditMenu(d, 'dinner')}
                          className="p-1.5 rounded-lg hover:bg-white text-zinc-500 hover:text-[#D90416]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* =======================================================================
            TAB 5: ORDERS
            ======================================================================= */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[#18181B]">Master Orders</h1>
                <p className="text-xs text-zinc-600">Live order queue with real-time status management.</p>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-2">
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#E8D6BD] text-xs bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Preparing">Preparing</option>
                  <option value="Packed">Packed</option>
                  <option value="Out for Delivery">Out for Delivery</option>
                  <option value="Delivered">Delivered</option>
                </select>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
              <div className="divide-y divide-zinc-100">
                {filteredOrders.map((ord) => (
                  <div key={ord.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F0]/40 transition text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <strong className="text-sm font-bold text-[#18181B]">{ord.customerName}</strong>
                        <span className="font-mono text-zinc-400">({ord.id})</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700">
                          {ord.slotLabel}
                        </span>
                      </div>
                      <p className="text-zinc-600 font-medium">{ord.dishName || 'Standard Meal'}</p>
                      <span className="text-zinc-500">📍 {ord.deliveryAddress || 'Bengaluru'}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <select
                        value={ord.status}
                        onChange={(e) => updateOrderStatus(ord.id, e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-[#E8D6BD] text-xs font-bold bg-white"
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Preparing">Preparing</option>
                        <option value="Packed">Packed</option>
                        <option value="Out for Delivery">Out for Delivery</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* =======================================================================
            TAB 6: KITCHEN OPERATIONS
            ======================================================================= */}
        {activeTab === 'kitchen' && (
          <div className="space-y-6">
            
            <div>
              <h1 className="text-2xl font-extrabold text-[#18181B]">Kitchen Operations</h1>
              <p className="text-xs text-zinc-600">Facility status, portion production counts, and raw material health.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-zinc-500 block">Today's Batch Load</span>
                <strong className="text-2xl font-extrabold text-[#18181B] block mt-1">142 Portions</strong>
                <span className="text-zinc-500 mt-1 block">100% Bagasse packaged</span>
              </div>
              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-zinc-500 block">Pantry Inventory Items</span>
                <strong className="text-2xl font-extrabold text-[#25D366] block mt-1">{inventory.length} SKUs</strong>
                <span className="text-zinc-500 mt-1 block">All stocks adequate</span>
              </div>
              <div className="p-5 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
                <span className="text-zinc-500 block">Hygiene Checklist</span>
                <strong className="text-2xl font-extrabold text-[#FFB800] block mt-1">100% Verified</strong>
                <span className="text-zinc-500 mt-1 block">Sanitized before morning line</span>
              </div>
            </div>

            <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
              <Link to="/kitchen" className="text-sm font-bold text-[#D90416] hover:underline flex items-center gap-1">
                Open Dedicated Kitchen Dashboard →
              </Link>
            </div>

          </div>
        )}

        {/* =======================================================================
            TAB 7: DELIVERY FLEET
            ======================================================================= */}
        {activeTab === 'delivery' && (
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
                  <p>Completed Drops Today: <strong>{orders.filter(o => o.status === 'Delivered').length}</strong></p>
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

            <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft">
              <Link to="/delivery" className="text-sm font-bold text-[#D90416] hover:underline flex items-center gap-1">
                Open Dedicated Delivery Partner Dashboard →
              </Link>
            </div>

          </div>
        )}

        {/* =======================================================================
            TAB 8: REQUESTS & SUPPORT
            ======================================================================= */}
        {activeTab === 'requests' && (
          <div className="space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[#18181B]">Customer Service Requests</h1>
                <p className="text-xs text-zinc-600">Review pause requests, dietary change notes, and general inquiries.</p>
              </div>

              <select
                value={requestStatusFilter}
                onChange={(e) => setRequestStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E8D6BD] text-xs bg-white"
              >
                <option value="all">All Requests</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
              <div className="divide-y divide-zinc-100">
                {filteredRequests.map((req) => (
                  <div key={req.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F0]/40 transition text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <strong className="text-sm font-bold text-[#18181B]">{req.subject || req.category}</strong>
                        <span className="font-mono text-zinc-400">({req.id})</span>
                        <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 font-medium">
                          {req.category}
                        </span>
                      </div>
                      <p className="text-zinc-600">{req.description}</p>
                      <span className="text-zinc-400 block">From: <strong>{req.customerName}</strong> • Date: {req.dateRaised}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className={`px-3 py-1 rounded-full font-bold ${
                        req.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {req.status}
                      </span>

                      <button
                        onClick={() => handleOpenResolveReq(req)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#18181B] hover:bg-zinc-800 text-white font-bold transition"
                      >
                        Resolve / Update
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

      </main>

      {/* Plan Edit Modal */}
      {editPlanModal && selectedPlanToEdit && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-2xl p-6 max-w-sm w-full space-y-4">
            <h3 className="text-lg font-bold text-[#18181B]">Update Price: {selectedPlanToEdit.name}</h3>
            
            <form onSubmit={handleSavePlanPrice} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">New Total Price (₹)</label>
                <input
                  type="number"
                  value={editedPrice}
                  onChange={e => setEditedPrice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditPlanModal(false)}
                  className="px-4 py-2 rounded-xl border text-zinc-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#D90416] text-white font-bold"
                >
                  Save Price
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Menu Dish Edit Modal */}
      {editMenuModal && selectedDayMenu && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-[#18181B]">
              Edit Day {selectedDayMenu.day} ({selectedSlotKey.toUpperCase()})
            </h3>
            
            <form onSubmit={handleSaveMenuDish} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Dish Name</label>
                <input
                  type="text"
                  value={editedDishName}
                  onChange={e => setEditedDishName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Calories (kcal)</label>
                  <input
                    type="number"
                    value={editedKcal}
                    onChange={e => setEditedKcal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Protein (g)</label>
                  <input
                    type="number"
                    value={editedProtein}
                    onChange={e => setEditedProtein(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditMenuModal(false)}
                  className="px-4 py-2 rounded-xl border text-zinc-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#D90416] text-white font-bold"
                >
                  Save Dish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Request Modal */}
      {resolveModal && selectedReq && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-[#18181B]">Update Service Request</h3>
            <p className="text-xs text-zinc-600">{selectedReq.subject} ({selectedReq.customerName})</p>
            
            <form onSubmit={handleSaveReqResolution} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Status</label>
                <select
                  value={resolutionStatus}
                  onChange={e => setResolutionStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 bg-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Admin Notes</label>
                <textarea
                  rows="3"
                  value={adminResolutionNote}
                  onChange={e => setAdminResolutionNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300"
                  placeholder="Notes for customer record..."
                ></textarea>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResolveModal(false)}
                  className="px-4 py-2 rounded-xl border text-zinc-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#18181B] text-white font-bold"
                >
                  Save Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
