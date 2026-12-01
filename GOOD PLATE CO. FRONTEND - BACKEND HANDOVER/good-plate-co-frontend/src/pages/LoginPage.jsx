import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { DEMO_USERS } from '../data/mockData';
import { Eye, EyeOff, Lock, Mail, ArrowRight, Sparkles, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const { login, quickLogin } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const redirectAfterLogin = (role) => {
    if (location.state?.from?.pathname) {
      navigate(location.state.from.pathname);
      return;
    }
    switch (role) {
      case 'kitchen': navigate('/kitchen/dashboard'); break;
      case 'delivery': navigate('/delivery/dashboard'); break;
      case 'admin': navigate('/admin/dashboard'); break;
      default: navigate('/customer/dashboard'); break;
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Please enter your email or username.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    setTimeout(() => {
      const res = login(email, password);
      setLoading(false);
      if (res.success) {
        redirectAfterLogin(res.user.role);
      } else {
        setError(res.message);
      }
    }, 400);
  };

  const handleFillDemo = (role) => {
    const cred = DEMO_USERS[role];
    if (cred) {
      setEmail(cred.email);
      setPassword(cred.password);
      setError('');
    }
  };

  const handleInstantDemoLogin = (role) => {
    const res = quickLogin(role);
    if (res.success) {
      redirectAfterLogin(res.user.role);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center hero-gradient">
      
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-3">
        <Link to="/" className="inline-block transition-transform hover:scale-105">
          <img 
            src="/logo.png" 
            alt="The Good Plate Logo" 
            className="h-16 w-auto mx-auto object-contain"
          />
        </Link>

        <h1 className="text-3xl font-extrabold tracking-tight text-[#18181B] font-display">
          Sign In to Your Account
        </h1>
        <p className="text-xs text-zinc-600">
          Access your personal subscription dashboard or operations portal.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl rounded-3xl border border-[#E8D6BD] sm:px-10 space-y-6">
          
          {/* Demo Credentials Quick-Fill */}
          <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#D90416] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Quick Fill Demo Role:
              </span>
              <span className="text-[10px] text-zinc-400">Click to fill</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleFillDemo('customer')}
                className="py-1.5 px-2.5 rounded-xl bg-white border border-[#E8D6BD] hover:border-[#D90416] text-left transition text-zinc-800 flex flex-col"
              >
                <span className="font-bold text-[#D90416] text-[11px]">1. Customer</span>
                <span className="text-[10px] text-zinc-500 truncate">customer@...</span>
              </button>

              <button
                type="button"
                onClick={() => handleFillDemo('kitchen')}
                className="py-1.5 px-2.5 rounded-xl bg-white border border-[#E8D6BD] hover:border-[#FFB800] text-left transition text-zinc-800 flex flex-col"
              >
                <span className="font-bold text-[#FFB800] text-[11px]">2. Kitchen</span>
                <span className="text-[10px] text-zinc-500 truncate">kitchen@...</span>
              </button>

              <button
                type="button"
                onClick={() => handleFillDemo('delivery')}
                className="py-1.5 px-2.5 rounded-xl bg-white border border-[#E8D6BD] hover:border-[#25D366] text-left transition text-zinc-800 flex flex-col"
              >
                <span className="font-bold text-[#25D366] text-[11px]">3. Delivery</span>
                <span className="text-[10px] text-zinc-500 truncate">delivery@...</span>
              </button>

              <button
                type="button"
                onClick={() => handleFillDemo('admin')}
                className="py-1.5 px-2.5 rounded-xl bg-white border border-[#E8D6BD] hover:border-purple-600 text-left transition text-zinc-800 flex flex-col"
              >
                <span className="font-bold text-purple-700 text-[11px]">4. Admin</span>
                <span className="text-[10px] text-zinc-500 truncate">admin@...</span>
              </button>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form className="space-y-4" onSubmit={handleSubmit}>
            
            {/* Email Field */}
            <div>
              <label className="block text-xs font-bold text-[#18181B] uppercase tracking-wider mb-1">
                Email Address / Username
              </label>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. customer@thegoodplate.com"
                  className="block w-full pl-10 pr-3 py-3 border border-[#E8D6BD] rounded-xl bg-[#FFF9F0]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#D90416] focus:bg-white transition"
                  required
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label className="block text-xs font-bold text-[#18181B] uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full pl-10 pr-10 py-3 border border-[#E8D6BD] rounded-xl bg-[#FFF9F0]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#D90416] focus:bg-white transition"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-zinc-300 text-[#D90416] focus:ring-[#D90416]"
                />
                <span>Remember me on this browser</span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-sm font-bold shadow-brand hover:shadow-lg transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-70"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Sign In to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Launch Buttons for Evaluation */}
          <div className="pt-2 border-t border-[#E8D6BD]/60">
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block text-center mb-2">
              Instant 1-Click Launch:
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleInstantDemoLogin('customer')}
                className="py-2 px-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 text-xs font-bold text-zinc-800 border border-zinc-200 transition"
              >
                Launch as Customer
              </button>
              <button
                type="button"
                onClick={() => handleInstantDemoLogin('admin')}
                className="py-2 px-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 text-xs font-bold text-zinc-800 border border-zinc-200 transition"
              >
                Launch as Admin
              </button>
              <button
                type="button"
                onClick={() => handleInstantDemoLogin('kitchen')}
                className="py-2 px-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 text-xs font-bold text-zinc-800 border border-zinc-200 transition"
              >
                Launch as Kitchen
              </button>
              <button
                type="button"
                onClick={() => handleInstantDemoLogin('delivery')}
                className="py-2 px-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 text-xs font-bold text-zinc-800 border border-zinc-200 transition"
              >
                Launch as Delivery
              </button>
            </div>
          </div>

          <div className="pt-2 text-center text-xs text-zinc-600">
            <span>New to The Good Plate? </span>
            <Link to="/register" className="font-bold text-[#D90416] hover:underline">
              Create an Account
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}
