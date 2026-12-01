import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  Users, Flame, Layers, Package, ChefHat, LogOut, Menu, X 
} from 'lucide-react';

export default function KitchenLayout() {
  const { currentUser, logout, orders, kitchenBatches, inventory } = useApp();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const chef = currentUser || {
    name: "Chef Sanjeev Nair",
    title: "Executive Head Chef",
    facility: "Central Kitchen 01 (Whitefield)"
  };

  const activeOrders = orders ? orders.filter(o => o.status !== 'Cancelled') : [];

  const navItems = [
    { to: '/kitchen/dashboard', label: "Today's Orders", icon: Users, count: activeOrders.length, end: true },
    { to: '/kitchen/meals', label: "Meals to Prepare", icon: Flame, count: "142 Portions" },
    { to: '/kitchen/status', label: "Preparation Status", icon: Layers, count: `${kitchenBatches?.length || 3} Batches` },
    { to: '/kitchen/inventory', label: "Ingredients Required", icon: Package, count: `${inventory?.length || 8} Items` }
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] flex flex-col md:flex-row">
      
      {/* Mobile Top Bar */}
      <div className="md:hidden bg-[#18181B] text-white p-4 flex items-center justify-between sticky top-0 z-40">
        <Link to="/" className="flex items-center gap-2">
          <img src="/logo.png" alt="GPC Logo" className="h-8 w-auto object-contain bg-white/10 rounded-lg p-1" />
          <span className="font-extrabold text-sm text-white font-display">THE GOOD PLATE</span>
        </Link>
        <button
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          className="p-2 rounded-xl text-zinc-300 hover:bg-zinc-800"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar Navigation */}
      <aside className={`w-full md:w-64 bg-[#18181B] text-white shrink-0 p-5 flex flex-col justify-between ${
        mobileNavOpen ? 'block' : 'hidden md:flex'
      }`}>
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

          {/* Navigation Links */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) => `w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    isActive 
                      ? 'bg-[#D90416] text-white shadow-brand' 
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
                  }`}
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-zinc-800 text-zinc-400'
                      }`}>
                        {item.count}
                      </span>
                    </>
                  )}
                </NavLink>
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

      {/* Main Content Area */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
        <Outlet />
      </main>

    </div>
  );
}
