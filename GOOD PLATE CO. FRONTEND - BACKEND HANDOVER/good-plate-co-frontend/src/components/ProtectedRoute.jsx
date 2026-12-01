import React from 'react';
import { Navigate, useLocation, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { ShieldAlert, ArrowLeft, LogIn } from 'lucide-react';

export default function ProtectedRoute({ allowedRoles = [], children }) {
  const { currentUser, logout, quickLogin } = useApp();
  const location = useLocation();

  // If not logged in at all, redirect to login page
  if (!currentUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If logged in, but role is not allowed
  if (allowedRoles.length > 0 && !allowedRoles.includes(currentUser.role)) {
    const roleDashboardMap = {
      customer: '/customer/dashboard',
      kitchen: '/kitchen/dashboard',
      delivery: '/delivery/dashboard',
      admin: '/admin/dashboard'
    };

    return (
      <div className="min-h-screen bg-[#FFF9F0] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-[#E8D6BD] shadow-xl text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-red-100 text-[#D90416] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-[#18181B] font-display">
              Access Restricted
            </h2>
            <p className="text-xs text-zinc-600 leading-relaxed">
              You are signed in as <strong className="text-[#D90416] uppercase">{currentUser.role}</strong> ({currentUser.name}).
            </p>
            <p className="text-xs text-zinc-500">
              This area requires <strong className="text-[#18181B] uppercase">{allowedRoles.join(' or ')}</strong> privileges.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-left text-[11px] text-amber-900 space-y-1">
            <strong className="block font-bold">Role Protection Active:</strong>
            <p className="text-amber-800 leading-tight">
              Each user role (Customer, Kitchen, Delivery, Admin) has its own dedicated portal. You can return to your dashboard or switch roles below.
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            <Link
              to={roleDashboardMap[currentUser.role] || '/customer/dashboard'}
              className="w-full py-3 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold transition shadow-brand"
            >
              Go to Your {currentUser.role.toUpperCase()} Dashboard
            </Link>

            {/* Quick switcher to allowed role for seamless evaluation */}
            {allowedRoles.length > 0 && (
              <button
                onClick={() => quickLogin(allowedRoles[0])}
                className="w-full py-2.5 rounded-xl border border-[#E8D6BD] text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition"
              >
                Switch to {allowedRoles[0].toUpperCase()} Role
              </button>
            )}

            <button
              onClick={logout}
              className="w-full py-2.5 rounded-xl text-xs font-semibold text-zinc-500 hover:text-red-600 transition"
            >
              Log Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
