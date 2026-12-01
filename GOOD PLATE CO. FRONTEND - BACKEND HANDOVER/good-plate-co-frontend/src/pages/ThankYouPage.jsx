import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  CheckCircle2, Sparkles, Heart, ArrowRight, Home, 
  MessageSquare, ShieldCheck, Calendar, Clock, MapPin,
  Utensils, ArrowUpRight
} from 'lucide-react';

export default function ThankYouPage() {
  const location = useLocation();
  const navigate = useNavigate();

  // Retrieve submission from router state or fallback to localStorage
  const savedSubmission = (() => {
    if (location.state?.submission) return location.state.submission;
    try {
      const stored = localStorage.getItem('gpc_current_submission');
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    return {
      id: 'GPC-INT-1042',
      fullName: 'Friend of The Good Plate',
      city: 'Bengaluru',
      foodPreference: 'Vegetarian',
      deliveryArea: 'Bengaluru',
      fitnessGoal: 'General Wellness'
    };
  })();

  const handleViewPlans = () => {
    navigate('/plans', { state: { submission: savedSubmission } });
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-16 sm:py-24 flex items-center justify-center">
      
      {/* Decorative Subtle Geometric Background (Zero Food Images) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute top-1/4 -right-24 w-80 h-80 rounded-full bg-[#FFB800]/10 blur-3xl" />
        <div className="absolute bottom-1/4 -left-24 w-80 h-80 rounded-full bg-[#D90416]/5 blur-3xl" />
        <div className="absolute top-1/2 left-1/3 w-64 h-64 rounded-full bg-emerald-500/5 blur-3xl" />
      </div>

      <div className="max-w-2xl w-full mx-auto px-4 sm:px-6">
        
        {/* Main Card */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft p-8 sm:p-12 text-center space-y-8 relative overflow-hidden">
          
          {/* Top Subtle Brand Ornament */}
          <div className="flex justify-center">
            <div className="relative">
              <div className="w-20 h-20 rounded-3xl bg-emerald-50 border border-emerald-200 text-[#25D366] flex items-center justify-center mx-auto shadow-soft">
                <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
              </div>
              <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#FFB800] text-black flex items-center justify-center text-xs font-bold shadow-sm">
                ✦
              </span>
            </div>
          </div>

          {/* Exact Required Headings & Warm Message */}
          <div className="space-y-3">
            <span className="text-[11px] font-bold text-[#D90416] tracking-widest uppercase block">
              Inquiry Confirmed • Reference: {savedSubmission.id}
            </span>
            
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#18181B] font-display tracking-tight leading-tight">
              Thank You for Choosing a Better Everyday!
            </h1>

            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-lg mx-auto">
              We've received your details. You're one step closer to making your everyday food routine simpler and more organised.
            </p>
          </div>

          {/* Submission Details Summary Box */}
          <div className="p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-left text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#E8D6BD]/60 pb-2.5">
              <span className="font-bold text-zinc-700 uppercase tracking-wider text-[10px]">
                Submission Details
              </span>
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#25D366]" />
                Priority Waitlist Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-zinc-400 block text-[11px]">Subscriber Name:</span>
                <strong className="text-sm text-[#18181B] block mt-0.5">{savedSubmission.fullName}</strong>
              </div>

              <div>
                <span className="text-zinc-400 block text-[11px]">Primary Location:</span>
                <strong className="text-sm text-[#18181B] block mt-0.5">
                  {savedSubmission.deliveryArea ? `${savedSubmission.deliveryArea}, ${savedSubmission.city}` : savedSubmission.city}
                </strong>
              </div>

              <div>
                <span className="text-zinc-400 block text-[11px]">Food Preference:</span>
                <span className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full font-bold text-xs ${
                  savedSubmission.foodPreference === 'Non-Vegetarian'
                    ? 'bg-red-100 text-[#D90416]'
                    : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {savedSubmission.foodPreference || 'Vegetarian'}
                </span>
              </div>

              <div>
                <span className="text-zinc-400 block text-[11px]">Fitness & Routine Goal:</span>
                <span className="text-xs text-zinc-700 font-medium block mt-0.5 truncate">
                  {savedSubmission.fitnessGoal || 'General Wellness'}
                </span>
              </div>
            </div>
          </div>

          {/* PRIMARY NEXT ACTION: Explore Your Subscription Plans */}
          <div className="p-6 rounded-3xl bg-gradient-to-br from-amber-50/70 via-red-50/40 to-white border-2 border-[#D90416]/20 shadow-brand text-left space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider">
                Recommended Next Step
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                Early Access Pricing
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold text-[#18181B] font-display">
                Explore Your Subscription Plans
              </h2>
              <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                Review transparent 5-Day Trial, 1-Month, and 3-Month plans configured for your {savedSubmission.foodPreference || 'Vegetarian'} preferences with clear meal distribution.
              </p>
            </div>

            <button
              onClick={handleViewPlans}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl bg-[#D90416] hover:bg-[#B00312] text-white text-sm font-bold shadow-brand transition-all cursor-pointer group"
            >
              <span>View Plans</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          {/* What Happens Next Steps */}
          <div className="space-y-3 text-left">
            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
              What Happens Next:
            </h3>

            <div className="space-y-2.5">
              <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-[#18181B] text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                  1
                </div>
                <div className="text-xs">
                  <strong className="text-[#18181B] block">Route & Delivery Mapping</strong>
                  <span className="text-zinc-600">We analyze neighborhood clusters to coordinate prompt daily doorstep drops.</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-[#18181B] text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                  2
                </div>
                <div className="text-xs">
                  <strong className="text-[#18181B] block">Founding Member Onboarding</strong>
                  <span className="text-zinc-600">Our team will connect to discuss your plan choice, first delivery date, and tasting trial.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Secondary Action Links */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-[#E8D6BD] text-zinc-700 hover:bg-zinc-50 text-xs font-bold transition-all"
            >
              <Home className="w-4 h-4" />
              <span>Return to Home</span>
            </Link>

            <a
              href="https://wa.me/919876543210"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition-all"
            >
              <MessageSquare className="w-4 h-4 text-[#25D366]" />
              <span>Chat on WhatsApp Concierge</span>
            </a>
          </div>

        </div>

      </div>
    </div>
  );
}
