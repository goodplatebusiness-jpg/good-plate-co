import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  LayoutDashboard, Users, Calendar, ShoppingBag, Flame, Truck, 
  MessageSquare, ChefHat, LogOut, Menu, X 
} from 'lucide-react';

export default function AdminLayout() {
  const { currentUser, logout, orders, requests, plans } = useApp();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const adminUser = currentUser || {
    name: "Yogita Patil",
    title: "Founder & Operations Director",
    email: "admin@thegoodplate.com"
  };

  const navItems = [
    { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/customers', label: 'Customers', icon: Users, count: '4 Active' },
    { to: '/admin/subscriptions', label: 'Subscriptions', icon: Calendar, count: `${plans?.length || 4} Plans` },
    { to: '/admin/menu', label: 'Menu Master', icon: ChefHat, count: '30 Days' },
    { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, count: orders?.length || 0 },
    { to: '/admin/kitchen', label: 'Kitchen Operations', icon: Flame },
    { to: '/admin/delivery', label: 'Delivery Fleet', icon: Truck },
    { to: '/admin/requests', label: 'Customer Requests', icon: MessageSquare, count: requests?.filter(r => r.status === 'Pending').length || 0 }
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

      {/* Admin Sidebar */}
      <aside className={`w-full md:w-64 bg-[#18181B] text-white shrink-0 p-5 flex flex-col justify-between ${
        mobileNavOpen ? 'block' : 'hidden md:flex'
      }`}>
        <div className="space-y-6">
          
          {/* Brand Header */}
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
              <span className="text-xs font-bold text-white block truncate">{adminUser.name}</span>
              <span className="text-[10px] text-zinc-400 block truncate">{adminUser.title || 'Director'}</span>
              <span className="text-[9px] text-emerald-400 font-bold block mt-0.5">● Super Admin Access</span>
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
                      {item.count !== undefined && (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          isActive ? 'bg-white/20 text-white' : 'bg-zinc-800 text-zinc-400'
                        }`}>
                          {item.count}
                        </span>
                      )}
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
