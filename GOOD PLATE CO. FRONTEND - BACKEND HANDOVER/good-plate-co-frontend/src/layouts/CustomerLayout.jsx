import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  Home, Sparkles, Calendar, ShoppingBag, Truck, 
  PauseCircle, User, HelpCircle, LogOut, Menu, X 
} from 'lucide-react';

export default function CustomerLayout() {
  const { currentUser, logout } = useApp();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const user = currentUser || {
    name: "Priya Sharma",
    email: "customer@thegoodplate.com"
  };

  const navItems = [
    { to: '/customer/dashboard', label: 'Overview', icon: Home, end: true },
    { to: '/customer/subscription', label: 'My Subscription', icon: Sparkles },
    { to: '/customer/menu', label: 'Explore Menu', icon: Calendar },
    { to: '/customer/orders', label: 'My Orders', icon: ShoppingBag },
    { to: '/customer/tracking', label: 'Track My Delivery', icon: Truck },
    { to: '/customer/pause', label: 'Pause My Meals', icon: PauseCircle },
    { to: '/customer/profile', label: 'My Profile', icon: User },
    { to: '/customer/support', label: 'Help & Support', icon: HelpCircle }
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] flex flex-col md:flex-row">
      
      {/* Mobile Top Bar */}
      <div className="md:hidden bg-white border-b border-[#E8D6BD] p-4 flex items-center justify-between sticky top-0 z-40">
        <Link to="/" className="flex items-center gap-2">
          <img src="/logo.png" alt="GPC Logo" className="h-8 w-auto object-contain" />
          <span className="font-extrabold text-sm text-[#18181B] font-display">THE GOOD PLATE</span>
        </Link>
        <button
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          className="p-2 rounded-xl text-zinc-700 hover:bg-zinc-100"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar Navigation */}
      <aside className={`w-full md:w-64 bg-white border-r border-[#E8D6BD] shrink-0 p-5 flex flex-col justify-between ${
        mobileNavOpen ? 'block' : 'hidden md:flex'
      }`}>
        <div className="space-y-6">
          
          {/* Brand Header */}
          <Link to="/" className="flex items-center gap-3 pb-4 border-b border-[#E8D6BD]/60">
            <img src="/logo.png" alt="GPC Logo" className="h-10 w-auto object-contain" />
            <div>
              <span className="font-extrabold text-sm text-[#18181B] block font-display">THE GOOD PLATE</span>
              <span className="text-[10px] font-bold text-[#D90416] tracking-wider uppercase block">Customer Portal</span>
            </div>
          </Link>

          {/* User Mini Profile */}
          <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-100 text-[#D90416] font-bold text-sm flex items-center justify-center shrink-0">
              {user.name.split(' ').map(n => n[0]).join('')}
            </div>
            <div className="truncate">
              <span className="text-xs font-bold text-[#18181B] block truncate">{user.name}</span>
              <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#25D366]"></span> Active Member
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) => `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-[#D90416] text-white shadow-brand font-bold'
                      : 'text-zinc-700 hover:bg-zinc-100 hover:text-black'
                  }`}
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-zinc-500'}`} />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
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

      {/* Main Outlet Area */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
        <Outlet />
      </main>

    </div>
  );
}
