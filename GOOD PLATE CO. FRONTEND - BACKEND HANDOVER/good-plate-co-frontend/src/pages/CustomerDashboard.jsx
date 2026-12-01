import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  Home, Calendar, PauseCircle, Truck, User, HelpCircle, 
  LogOut, Sparkles, Clock, CheckCircle2, ChevronRight, 
  PhoneCall, MessageSquare, MapPin, Heart, Star, Check, Plus, Edit2, ShieldCheck, ArrowRight
} from 'lucide-react';

export default function CustomerDashboard() {
  const { 
    currentUser, logout, orders, requests, createRequest, 
    feedbacks, submitFeedback, menu, cutoffSettings 
  } = useApp();
  const navigate = useNavigate();

  // 7 Clean Sections Requested by User:
  // overview, subscription, menu, tracking, pause, profile, support
  const [activeTab, setActiveTab] = useState('overview');

  // Customer Profile
  const user = currentUser || {
    id: "usr-cust-001",
    name: "Priya Sharma",
    email: "customer@thegoodplate.com",
    phone: "+91 98765 43210",
    role: "customer",
    addresses: [
      { id: "addr-1", label: "Home (Default)", line1: "Flat 402, Oakwood Heights, Bellandur", city: "Bengaluru", pincode: "560103", isDefault: true },
      { id: "addr-2", label: "Office", line1: "RMZ EcoWorld, Building 4B, Bellandur", city: "Bengaluru", pincode: "560103", isDefault: false }
    ],
    activeSubscription: {
      id: "sub-1001",
      planName: "Monthly Ghar (26 Days)",
      status: "Active",
      daysRemaining: 14,
      totalDays: 26,
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      mealsIncluded: ["lunch", "dinner"],
      dailySlots: ["Lunch (11:30 AM - 1:00 PM)", "Dinner (7:00 PM - 8:30 PM)"]
    }
  };

  const sub = user.activeSubscription || {
    planName: "No Active Subscription",
    status: "Inactive",
    daysRemaining: 0,
    totalDays: 0,
    mealsIncluded: []
  };

  // Orders
  const customerOrders = orders.filter(o => o.customerId === user.id || o.customerName === user.name);
  const todayOrder = customerOrders[0] || {
    id: "ORD-2026-8801",
    dishName: "Punjabi Chole with Soft Phulkas & Beet Raita",
    slotLabel: "Lunch (11:30 AM - 1:00 PM)",
    status: "Out for Delivery",
    estimatedDeliveryTime: "12:35 PM",
    deliveryPartnerName: "Ramesh Kumar",
    deliveryPartnerPhone: "+91 98765 11223"
  };

  // Customer Requests
  const customerRequests = requests.filter(r => r.customerId === user.id || r.customerName === user.name);

  // Paused Meals State
  const [pausedMeals, setPausedMeals] = useState(['2026-11-30']);

  const handleTogglePause = (dateStr) => {
    if (pausedMeals.includes(dateStr)) {
      setPausedMeals(pausedMeals.filter(d => d !== dateStr));
    } else {
      setPausedMeals([...pausedMeals, dateStr]);
    }
  };

  // Day selection for menu
  const [selectedMenuDay, setSelectedMenuDay] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState('lunch');
  const currentDayMenu = menu.find(d => d.day === selectedMenuDay) || menu[0];
  const activeMeal = currentDayMenu ? currentDayMenu[selectedSlot] : null;

  // Feedback form
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  // Support / Request form
  const [reqCategory, setReqCategory] = useState('General Query');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDescription, setReqDescription] = useState('');
  const [reqSuccessMsg, setReqSuccessMsg] = useState('');

  // Addresses
  const [userAddresses, setUserAddresses] = useState(user.addresses || [
    { id: "addr-1", label: "Home (Default)", line1: "Flat 402, Oakwood Heights, Bellandur", city: "Bengaluru", pincode: "560103", isDefault: true }
  ]);
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [newLabel, setNewLabel] = useState('Office');
  const [newLine, setNewLine] = useState('');
  const [newPin, setNewPin] = useState('560103');

  // Preferences
  const [spiceLevel, setSpiceLevel] = useState('Medium');
  const [dietaryNotes, setDietaryNotes] = useState('Low onion-garlic preferred when feasible');
  const [prefSaved, setPrefSaved] = useState(false);

  const handleAddAddress = (e) => {
    e.preventDefault();
    if (!newLine.trim()) return;
    const newAddr = {
      id: `addr-${Date.now()}`,
      label: newLabel,
      line1: newLine,
      city: "Bengaluru",
      pincode: newPin,
      isDefault: false
    };
    setUserAddresses([...userAddresses, newAddr]);
    setNewLine('');
    setShowAddAddress(false);
  };

  const handleCreateSupportTicket = (e) => {
    e.preventDefault();
    if (!reqSubject.trim() || !reqDescription.trim()) return;

    createRequest({
      category: reqCategory,
      subject: reqSubject,
      description: reqDescription,
      priority: 'Medium'
    });

    setReqSuccessMsg("Your request has been received. Our team will contact you shortly!");
    setReqSubject('');
    setReqDescription('');
    setTimeout(() => setReqSuccessMsg(''), 4000);
  };

  const handleSendFeedback = (e) => {
    e.preventDefault();
    submitFeedback({
      dishName: todayOrder.dishName || 'Today\'s Meal',
      foodRating: feedbackRating,
      comment: feedbackComment
    });
    setFeedbackSubmitted(true);
    setFeedbackComment('');
    setTimeout(() => setFeedbackSubmitted(false), 3000);
  };

  // Nav Items (Exact 7 sections requested)
  const navItems = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'subscription', label: 'My Subscription', icon: Sparkles },
    { id: 'menu', label: "Today's Menu", icon: Calendar },
    { id: 'tracking', label: 'Delivery Status', icon: Truck },
    { id: 'pause', label: 'Pause My Meals', icon: PauseCircle },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'support', label: 'Help & Support', icon: HelpCircle }
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] flex flex-col md:flex-row">
      
      {/* =========================================================================
          CLEAN SIDEBAR NAVIGATION
          ========================================================================= */}
      <aside className="w-full md:w-64 bg-white border-r border-[#E8D6BD] shrink-0 p-5 flex flex-col justify-between">
        <div className="space-y-6">
          
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center gap-3 pb-4 border-b border-[#E8D6BD]/60">
            <img src="/logo.png" alt="GPC Logo" className="h-10 w-auto object-contain" />
            <div>
              <span className="font-extrabold text-sm text-[#18181B] block font-display">THE GOOD PLATE</span>
              <span className="text-[10px] font-bold text-[#D90416] tracking-wider uppercase block">Customer Dashboard</span>
            </div>
          </Link>

          {/* User Welcome Card */}
          <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-100 text-[#D90416] font-bold text-sm flex items-center justify-center shrink-0">
              {user.name.split(' ').map(n => n[0]).join('')}
            </div>
            <div className="truncate">
              <span className="text-xs font-bold text-[#18181B] block truncate">{user.name}</span>
              <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#25D366]"></span> Active Member
              </span>
            </div>
          </div>

          {/* Nav Links */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-[#D90416] text-white shadow-brand'
                      : 'text-zinc-700 hover:bg-zinc-100 hover:text-black'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-zinc-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

        </div>

        {/* Bottom Actions */}
        <div className="pt-6 border-t border-[#E8D6BD]/60 space-y-2">
          <Link
            to="/"
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-zinc-600 hover:text-black rounded-lg transition"
          >
            <span>← Back to Website</span>
          </Link>

          <button
            onClick={() => { logout(); navigate('/'); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* =========================================================================
          MAIN CONTENT AREA
          ========================================================================= */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
        
        {/* =======================================================================
            SECTION 1: OVERVIEW
            ======================================================================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            
            {/* Friendly Greeting Banner */}
            <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider">Welcome Back</span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#18181B]">
                  Hello, {user.name.split(' ')[0]} 👋
                </h1>
                <p className="text-zinc-600 text-sm">
                  Your healthy, chef-crafted meals are on schedule for today.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveTab('pause')}
                  className="px-4 py-2.5 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:border-[#D90416] hover:text-[#D90416] bg-white transition shadow-sm"
                >
                  Pause My Meals
                </button>
                <button
                  onClick={() => setActiveTab('menu')}
                  className="px-4 py-2.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition"
                >
                  View Today's Menu
                </button>
              </div>
            </div>

            {/* Today's Meal Card */}
            <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#25D366] animate-pulse"></span>
                  <h3 className="font-bold text-base text-[#18181B]">Today's Meal in Progress</h3>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                  {todayOrder.status}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                <div className="md:col-span-2 space-y-2">
                  <span className="text-xs text-[#D90416] font-bold uppercase tracking-wider block">
                    {todayOrder.slotLabel}
                  </span>
                  <h4 className="text-xl font-extrabold text-[#18181B]">
                    {todayOrder.dishName}
                  </h4>
                  <p className="text-xs text-zinc-600">
                    Served with 3 multigrain phulkas, fresh beetroot raita & crunchy kachumber. Packed hot in 100% compostable sugarcane bagasse.
                  </p>
                  <div className="flex items-center gap-4 pt-1 text-xs text-zinc-500">
                    <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                      <ShieldCheck className="w-4 h-4" /> 100% Pure Vegetarian
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-4 h-4 text-[#D90416]" /> Estimated: {todayOrder.estimatedDeliveryTime}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3 text-center sm:text-left">
                  <span className="text-xs font-bold text-zinc-700 block">Delivery Details</span>
                  <p className="text-xs text-zinc-600 truncate">
                    📍 {userAddresses[0]?.line1}
                  </p>
                  <button
                    onClick={() => setActiveTab('tracking')}
                    className="w-full py-2.5 rounded-xl bg-[#18181B] text-white text-xs font-bold hover:bg-zinc-800 transition"
                  >
                    Track My Delivery →
                  </button>
                </div>
              </div>
            </div>

            {/* Quick 3 Status Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              
              <div 
                onClick={() => setActiveTab('subscription')} 
                className="p-5 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft cursor-pointer hover:border-[#D90416] transition group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-zinc-500 font-medium">My Active Plan</span>
                  <Sparkles className="w-4 h-4 text-[#FFB800]" />
                </div>
                <div className="text-lg font-bold text-[#18181B] group-hover:text-[#D90416] transition">
                  {sub.planName}
                </div>
                <div className="mt-1 text-xs text-zinc-600">
                  <strong className="text-[#D90416]">{sub.daysRemaining} days</strong> remaining
                </div>
              </div>

              <div 
                onClick={() => setActiveTab('pause')} 
                className="p-5 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft cursor-pointer hover:border-[#D90416] transition group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-zinc-500 font-medium">Upcoming Pauses</span>
                  <PauseCircle className="w-4 h-4 text-[#D90416]" />
                </div>
                <div className="text-lg font-bold text-[#18181B]">
                  {pausedMeals.length > 0 ? `${pausedMeals.length} Day(s) Paused` : 'No Meals Paused'}
                </div>
                <div className="mt-1 text-xs text-zinc-600">
                  Pause anytime before 8 PM cutoff
                </div>
              </div>

              <div 
                onClick={() => setActiveTab('support')} 
                className="p-5 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft cursor-pointer hover:border-[#D90416] transition group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-zinc-500 font-medium">Concierge Help</span>
                  <HelpCircle className="w-4 h-4 text-[#25D366]" />
                </div>
                <div className="text-lg font-bold text-[#18181B]">
                  WhatsApp Support
                </div>
                <div className="mt-1 text-xs text-zinc-600">
                  Instant help: +91 98765 43210
                </div>
              </div>

            </div>

          </div>
        )}

        {/* =======================================================================
            SECTION 2: MY SUBSCRIPTION
            ======================================================================= */}
        {activeTab === 'subscription' && (
          <div className="space-y-6">
            
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-extrabold text-[#18181B]">My Subscription</h2>
                <p className="text-xs text-zinc-600">Manage your active plan, view meals remaining, or switch plans.</p>
              </div>
              <Link
                to="/checkout?plan=monthly-ghar"
                className="px-4 py-2 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition"
              >
                Renew or Upgrade Plan
              </Link>
            </div>

            {/* Plan Card */}
            <div className="p-6 sm:p-8 rounded-3xl bg-white border-2 border-[#D90416] shadow-xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
                <div>
                  <span className="px-3 py-1 rounded-full bg-red-100 text-[#D90416] text-xs font-bold uppercase tracking-wider">
                    {sub.status} Subscription
                  </span>
                  <h3 className="text-2xl font-extrabold text-[#18181B] mt-2">
                    {sub.planName}
                  </h3>
                </div>

                <div className="text-right">
                  <span className="text-3xl font-extrabold text-[#18181B]">{sub.daysRemaining}</span>
                  <span className="text-xs text-zinc-500 block">Days Remaining / {sub.totalDays} Total</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-zinc-600">Plan Progress</span>
                  <span className="text-[#D90416]">{Math.round(((sub.totalDays - sub.daysRemaining) / sub.totalDays) * 100)}% Completed</span>
                </div>
                <div className="w-full h-3 rounded-full bg-zinc-100 overflow-hidden">
                  <div 
                    className="h-full bg-[#D90416] rounded-full transition-all duration-500"
                    style={{ width: `${((sub.totalDays - sub.daysRemaining) / sub.totalDays) * 100}%` }}
                  ></div>
                </div>
              </div>

              {/* Grid details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
                  <span className="text-xs text-zinc-500 font-medium block">Daily Meal Slots</span>
                  <strong className="text-sm text-[#18181B] block mt-0.5">Lunch & Dinner</strong>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
                  <span className="text-xs text-zinc-500 font-medium block">Current Period</span>
                  <strong className="text-sm text-[#18181B] block mt-0.5">{sub.startDate} to {sub.endDate}</strong>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
                  <span className="text-xs text-zinc-500 font-medium block">Packaging Protocol</span>
                  <strong className="text-sm text-emerald-700 block mt-0.5">100% Bagasse (Zero Plastic)</strong>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => setActiveTab('pause')}
                  className="px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800 transition"
                >
                  Pause My Meals
                </button>
                <button
                  onClick={() => setActiveTab('menu')}
                  className="px-4 py-2.5 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:border-[#D90416] transition"
                >
                  View 30-Day Menu
                </button>
                <button
                  onClick={() => setActiveTab('support')}
                  className="px-4 py-2.5 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:border-[#D90416] transition"
                >
                  Change Delivery Slot
                </button>
              </div>
            </div>

          </div>
        )}

        {/* =======================================================================
            SECTION 3: TODAY'S MENU
            ======================================================================= */}
        {activeTab === 'menu' && (
          <div className="space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-extrabold text-[#18181B]">Today's Menu & Upcoming Days</h2>
                <p className="text-xs text-zinc-600">Fresh, wholesome vegetarian dishes from our 30-day non-repeating cycle.</p>
              </div>

              {/* Slot Switcher */}
              <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-[#E8D6BD] shadow-sm">
                <button
                  onClick={() => setSelectedSlot('lunch')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${selectedSlot === 'lunch' ? 'bg-[#D90416] text-white' : 'text-zinc-600 hover:text-black'}`}
                >
                  Lunch
                </button>
                <button
                  onClick={() => setSelectedSlot('dinner')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${selectedSlot === 'dinner' ? 'bg-[#D90416] text-white' : 'text-zinc-600 hover:text-black'}`}
                >
                  Dinner
                </button>
                <button
                  onClick={() => setSelectedSlot('breakfast')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${selectedSlot === 'breakfast' ? 'bg-[#D90416] text-white' : 'text-zinc-600 hover:text-black'}`}
                >
                  Breakfast
                </button>
              </div>
            </div>

            {/* Day Selector */}
            <div className="bg-white rounded-2xl p-3 border border-[#E8D6BD] shadow-sm flex items-center gap-2 overflow-x-auto">
              {menu.slice(0, 10).map((d) => (
                <button
                  key={d.day}
                  onClick={() => setSelectedMenuDay(d.day)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                    selectedMenuDay === d.day
                      ? 'bg-[#18181B] text-white shadow-sm'
                      : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
                  }`}
                >
                  Day {d.day} • {d.dayName}
                </button>
              ))}
            </div>

            {/* Meal Details Card */}
            {activeMeal && (
              <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider">
                      Day {currentDayMenu.day} • {currentDayMenu.dayName} • {selectedSlot.toUpperCase()}
                    </span>
                    <h3 className="text-2xl font-extrabold text-[#18181B]">
                      {activeMeal.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                      {activeMeal.protein}g Protein
                    </span>
                    <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                      {activeMeal.kcal} kcal
                    </span>
                  </div>
                </div>

                <p className="text-sm text-zinc-600 leading-relaxed">
                  {activeMeal.description}
                </p>

                {activeMeal.accompaniments && (
                  <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-xs text-zinc-700">
                    <strong className="text-[#18181B]">Sides Included: </strong>
                    {activeMeal.accompaniments}
                  </div>
                )}

                {/* Nutrition Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                    <span className="text-base font-bold text-[#D90416] block">{activeMeal.kcal}</span>
                    <span className="text-[10px] text-zinc-500">Calories</span>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                    <span className="text-base font-bold text-[#25D366] block">{activeMeal.protein}g</span>
                    <span className="text-[10px] text-zinc-500">Plant Protein</span>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                    <span className="text-base font-bold text-[#FFB800] block">{activeMeal.carbs}g</span>
                    <span className="text-[10px] text-zinc-500">Carbs</span>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                    <span className="text-base font-bold text-zinc-700 block">{activeMeal.fats}g</span>
                    <span className="text-[10px] text-zinc-500">Fats</span>
                  </div>
                </div>

                {/* Simple Feedback Form for Today's Meal */}
                <div className="pt-4 border-t border-zinc-100 space-y-3">
                  <span className="text-xs font-bold text-zinc-700 block">Rate this dish or leave chef feedback</span>
                  <form onSubmit={handleSendFeedback} className="flex flex-col sm:flex-row items-center gap-3">
                    <select
                      value={feedbackRating}
                      onChange={(e) => setFeedbackRating(+e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#E8D6BD] text-xs font-semibold bg-white"
                    >
                      <option value="5">⭐⭐⭐⭐⭐ 5 Stars (Loved It!)</option>
                      <option value="4">⭐⭐⭐⭐ 4 Stars (Very Good)</option>
                      <option value="3">⭐⭐⭐ 3 Stars (Average)</option>
                      <option value="2">⭐⭐ 2 Stars (Needs Improvement)</option>
                    </select>

                    <input
                      type="text"
                      placeholder="Chef comments (e.g. less salt, loved the raita)..."
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-[#E8D6BD] text-xs"
                    />

                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#18181B] text-white text-xs font-bold hover:bg-zinc-800 transition"
                    >
                      Submit Feedback
                    </button>
                  </form>
                  {feedbackSubmitted && (
                    <p className="text-xs text-emerald-600 font-semibold">✓ Thank you! Your feedback was sent to our kitchen team.</p>
                  )}
                </div>

              </div>
            )}

          </div>
        )}

        {/* =======================================================================
            SECTION 4: DELIVERY STATUS (Track My Delivery)
            ======================================================================= */}
        {activeTab === 'tracking' && (
          <div className="space-y-6">
            
            <div>
              <h2 className="text-2xl font-extrabold text-[#18181B]">Delivery Status</h2>
              <p className="text-xs text-zinc-600">Track your lunch or dinner delivery in real-time.</p>
            </div>

            {/* Live Tracking Card */}
            <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-6">
              
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4">
                <div>
                  <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider block">Today's Delivery</span>
                  <h3 className="text-xl font-bold text-[#18181B]">{todayOrder.dishName}</h3>
                </div>
                <div className="text-right">
                  <span className="text-xs text-zinc-500 block">Expected Arrival</span>
                  <strong className="text-lg text-[#25D366]">{todayOrder.estimatedDeliveryTime}</strong>
                </div>
              </div>

              {/* Visual 4-Step Tracker */}
              <div className="py-4">
                <div className="grid grid-cols-4 gap-2 text-center relative">
                  
                  {/* Step 1 */}
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center text-xs font-bold mx-auto shadow-sm">
                      ✓
                    </div>
                    <span className="text-xs font-bold text-[#18181B] block">Order Placed</span>
                    <span className="text-[10px] text-zinc-400">9:00 AM</span>
                  </div>

                  {/* Step 2 */}
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center text-xs font-bold mx-auto shadow-sm">
                      ✓
                    </div>
                    <span className="text-xs font-bold text-[#18181B] block">Cooked & Packed</span>
                    <span className="text-[10px] text-zinc-400">11:15 AM</span>
                  </div>

                  {/* Step 3 */}
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-full bg-[#D90416] text-white flex items-center justify-center text-xs font-bold mx-auto shadow-brand animate-pulse">
                      3
                    </div>
                    <span className="text-xs font-bold text-[#D90416] block">Out for Delivery</span>
                    <span className="text-[10px] text-zinc-400">11:55 AM</span>
                  </div>

                  {/* Step 4 */}
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-full bg-zinc-200 text-zinc-500 flex items-center justify-center text-xs font-bold mx-auto">
                      4
                    </div>
                    <span className="text-xs font-medium text-zinc-500 block">Delivered</span>
                    <span className="text-[10px] text-zinc-400">~12:35 PM</span>
                  </div>

                </div>
              </div>

              {/* Delivery Partner Details */}
              <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-[#18181B] text-white flex items-center justify-center font-bold text-sm">
                    RK
                  </div>
                  <div>
                    <strong className="text-sm text-[#18181B] block">{todayOrder.deliveryPartnerName}</strong>
                    <span className="text-xs text-zinc-600">Assigned Delivery Partner (Verified)</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${todayOrder.deliveryPartnerPhone || '+919876511223'}`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Call Driver</span>
                  </a>
                </div>
              </div>

              {/* Delivery Destination */}
              <div className="text-xs text-zinc-600 space-y-1">
                <strong>Delivering To: </strong>
                <span>{userAddresses[0]?.line1}, {userAddresses[0]?.city} - {userAddresses[0]?.pincode}</span>
                <p className="text-zinc-500 pt-1">Need to change address for tomorrow? Update in My Profile tab.</p>
              </div>

            </div>

          </div>
        )}

        {/* =======================================================================
            SECTION 5: PAUSE MY MEALS
            ======================================================================= */}
        {activeTab === 'pause' && (
          <div className="space-y-6">
            
            <div>
              <h2 className="text-2xl font-extrabold text-[#18181B]">Pause My Meals</h2>
              <p className="text-xs text-zinc-600">
                Travelling or dining out? Pause upcoming meals before the daily cutoff time.
              </p>
            </div>

            {/* Policy Reminder Card */}
            <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <strong className="block font-bold">✨ Friendly Pause & Rollover Policy:</strong>
              <p>
                Pause anytime before <strong>{cutoffSettings.lunchCutoffTime}</strong> for Lunch, and <strong>{cutoffSettings.dinnerCutoffTime}</strong> for Dinner.
                Every paused meal automatically rolls over and extends your subscription end date!
              </p>
            </div>

            {/* Upcoming 7-day schedule with simple 1-click toggles */}
            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-6 space-y-4">
              <h3 className="font-bold text-base text-[#18181B]">Next 7 Days Schedule</h3>
              
              <div className="space-y-2.5">
                {[
                  { dateStr: '2026-11-28', dayName: 'Today (Saturday)', lunchDish: 'Rajasthani Gatta Curry + Phulkas' },
                  { dateStr: '2026-11-29', dayName: 'Tomorrow (Sunday)', lunchDish: 'Palak Paneer + Jeera Rice' },
                  { dateStr: '2026-11-30', dayName: 'Monday', lunchDish: 'Punjabi Chole + Phulkas' },
                  { dateStr: '2026-12-01', dayName: 'Tuesday', lunchDish: 'Kashmiri Dum Aloo + Yellow Dal' },
                  { dateStr: '2026-12-02', dayName: 'Wednesday', lunchDish: 'Paneer Makhani + Multigrain Roti' },
                  { dateStr: '2026-12-03', dayName: 'Thursday', lunchDish: 'Dal Tadka + Aloo Jeera + Rice' },
                  { dateStr: '2026-12-04', dayName: 'Friday', lunchDish: 'Mughlai Paneer + Phulkas' }
                ].map((item) => {
                  const isPaused = pausedMeals.includes(item.dateStr);

                  return (
                    <div 
                      key={item.dateStr}
                      className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isPaused 
                          ? 'bg-red-50/60 border-red-200' 
                          : 'bg-[#FFF9F0]/60 border-[#E8D6BD]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <strong className="text-sm text-[#18181B]">{item.dayName}</strong>
                          <span className="text-xs text-zinc-500">({item.dateStr})</span>
                        </div>
                        <p className="text-xs text-zinc-600">{item.lunchDish}</p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          isPaused ? 'bg-red-200 text-red-900' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {isPaused ? 'Paused' : 'Scheduled'}
                        </span>

                        <button
                          onClick={() => handleTogglePause(item.dateStr)}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm ${
                            isPaused
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-white hover:bg-red-50 text-red-600 border border-red-200'
                          }`}
                        >
                          {isPaused ? 'Resume Meal' : 'Pause This Day'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        )}

        {/* =======================================================================
            SECTION 6: MY PROFILE
            ======================================================================= */}
        {activeTab === 'profile' && (
          <div className="space-y-6">
            
            <div>
              <h2 className="text-2xl font-extrabold text-[#18181B]">My Profile</h2>
              <p className="text-xs text-zinc-600">Manage your contact details, delivery addresses, and dietary preferences.</p>
            </div>

            {/* Profile Info */}
            <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
              <h3 className="font-bold text-base text-[#18181B]">Contact Details</h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span className="text-zinc-500 block">Full Name</span>
                  <strong className="text-sm text-[#18181B] block mt-1">{user.name}</strong>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span className="text-zinc-500 block">Email Address</span>
                  <strong className="text-sm text-[#18181B] block mt-1">{user.email}</strong>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span className="text-zinc-500 block">Phone Number</span>
                  <strong className="text-sm text-[#18181B] block mt-1">{user.phone}</strong>
                </div>
              </div>
            </div>

            {/* Delivery Addresses */}
            <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base text-[#18181B]">Saved Delivery Addresses</h3>
                <button
                  onClick={() => setShowAddAddress(!showAddAddress)}
                  className="px-3 py-1.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-sm"
                >
                  + Add Address
                </button>
              </div>

              {/* Add address form */}
              {showAddAddress && (
                <form onSubmit={handleAddAddress} className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-zinc-700 block mb-1">Label</label>
                      <input 
                        type="text" 
                        value={newLabel} 
                        onChange={e => setNewLabel(e.target.value)}
                        placeholder="e.g. Office / Home" 
                        className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs" 
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-700 block mb-1">Pincode</label>
                      <input 
                        type="text" 
                        value={newPin} 
                        onChange={e => setNewPin(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs" 
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-zinc-700 block mb-1">Full Street Address</label>
                    <input 
                      type="text" 
                      value={newLine} 
                      onChange={e => setNewLine(e.target.value)}
                      placeholder="Building, street, landmark..." 
                      className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs" 
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button 
                      type="button" 
                      onClick={() => setShowAddAddress(false)}
                      className="px-3 py-1.5 rounded-lg border text-xs"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit" 
                      className="px-4 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-bold"
                    >
                      Save Address
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                {userAddresses.map((addr) => (
                  <div key={addr.id} className="p-3.5 rounded-xl border border-zinc-200 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-xs font-bold text-[#18181B]">{addr.label}</strong>
                        {addr.isDefault && (
                          <span className="text-[10px] bg-red-100 text-[#D90416] px-2 py-0.5 rounded-full font-bold">Default</span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-600 mt-0.5">{addr.line1}, {addr.city} - {addr.pincode}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dietary Preferences */}
            <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
              <h3 className="font-bold text-base text-[#18181B]">Dietary & Food Preferences</h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-zinc-700 block mb-1.5">Spice Preference</label>
                  <select 
                    value={spiceLevel}
                    onChange={(e) => setSpiceLevel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs bg-white"
                  >
                    <option value="Mild">Mild (Gentle spices, child-friendly)</option>
                    <option value="Medium">Medium (Balanced traditional homestyle)</option>
                    <option value="Spicy">Spicy (Authentic desi heat)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-700 block mb-1.5">Dietary Notes</label>
                  <input
                    type="text"
                    value={dietaryNotes}
                    onChange={(e) => setDietaryNotes(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs"
                    placeholder="e.g. low salt, peanut caution"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => { setPrefSaved(true); setTimeout(() => setPrefSaved(false), 3000); }}
                  className="px-5 py-2.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand"
                >
                  Save Preferences
                </button>
                {prefSaved && <span className="text-xs text-emerald-600 font-semibold">✓ Preferences updated!</span>}
              </div>
            </div>

          </div>
        )}

        {/* =======================================================================
            SECTION 7: HELP & SUPPORT (Get Help)
            ======================================================================= */}
        {activeTab === 'support' && (
          <div className="space-y-6">
            
            <div>
              <h2 className="text-2xl font-extrabold text-[#18181B]">Help & Support</h2>
              <p className="text-xs text-zinc-600">We are here to ensure your daily dining experience is seamless.</p>
            </div>

            {/* Quick Contact Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <a
                href="https://wa.me/919876543210"
                target="_blank"
                rel="noreferrer"
                className="p-5 rounded-3xl bg-emerald-50 border border-emerald-200 hover:shadow-md transition flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#25D366] text-white flex items-center justify-center font-bold text-lg shrink-0">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <div>
                  <strong className="text-sm text-emerald-950 block">Chat on WhatsApp</strong>
                  <span className="text-xs text-emerald-700">Instant assistance from our concierge</span>
                </div>
              </a>

              <a
                href="tel:+919876543210"
                className="p-5 rounded-3xl bg-amber-50 border border-amber-200 hover:shadow-md transition flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#FFB800] text-black flex items-center justify-center font-bold text-lg shrink-0">
                  <PhoneCall className="w-6 h-6" />
                </div>
                <div>
                  <strong className="text-sm text-amber-950 block">Call Helpline</strong>
                  <span className="text-xs text-amber-700">+91 98765 43210 (8 AM - 9 PM)</span>
                </div>
              </a>
            </div>

            {/* Support Ticket Form */}
            <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
              <h3 className="font-bold text-base text-[#18181B]">Send Us a Message</h3>
              
              <form onSubmit={handleCreateSupportTicket} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-zinc-700 block mb-1">Issue Category</label>
                    <select
                      value={reqCategory}
                      onChange={(e) => setReqCategory(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs bg-white"
                    >
                      <option value="General Query">General Query</option>
                      <option value="Meal Modification">Meal Modification / Diet Note</option>
                      <option value="Delivery Address Update">Delivery Address Update</option>
                      <option value="Subscription Query">Subscription Renewal / Pause</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-zinc-700 block mb-1">Subject</label>
                    <input
                      type="text"
                      placeholder="Brief topic..."
                      value={reqSubject}
                      onChange={(e) => setReqSubject(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-700 block mb-1">Description</label>
                  <textarea
                    rows="3"
                    placeholder="How can we help you today? Please share your question or requirement..."
                    value={reqDescription}
                    onChange={(e) => setReqDescription(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs"
                    required
                  ></textarea>
                </div>

                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold shadow-brand transition"
                >
                  Submit Support Message
                </button>
              </form>

              {reqSuccessMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
                  ✓ {reqSuccessMsg}
                </div>
              )}
            </div>

            {/* Recent Tickets */}
            {customerRequests.length > 0 && (
              <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-3">
                <h4 className="font-bold text-sm text-[#18181B]">Your Past Requests</h4>
                <div className="space-y-2">
                  {customerRequests.map((req) => (
                    <div key={req.id} className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between text-xs">
                      <div>
                        <strong className="text-zinc-900 block">{req.subject || req.category}</strong>
                        <span className="text-zinc-500">{req.dateRaised} • {req.category}</span>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        req.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}

      </main>

    </div>
  );
}
