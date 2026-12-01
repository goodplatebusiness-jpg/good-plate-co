import React from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import SubscriptionWizardNav from '../components/SubscriptionWizardNav';
import { CheckCircle2, Smartphone, ArrowRight, Sparkles, MapPin, Calendar } from 'lucide-react';

export default function OrderConfirmationPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { orders, currentUser } = useApp();

  const orderId = searchParams.get('orderId');
  const confirmedOrder = orders.find(o => o.id === orderId) || orders[0] || {
    id: orderId || 'ORD-2026-9901',
    planName: 'Weekly Fresh (7 Days)',
    dishName: 'Weekly Fresh Subscription Package',
    customerName: currentUser?.name || 'Priya Sharma',
    customerPhone: currentUser?.phone || '+91 98765 43210',
    deliveryAddress: 'Flat 402, Oakwood Heights, Bellandur, Bengaluru',
    amount: 1319
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center hero-gradient">
      <div className="max-w-2xl mx-auto w-full space-y-6">
        
        {/* Wizard Progress */}
        <SubscriptionWizardNav currentStep={6} />

        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-[#E8D6BD] shadow-2xl text-center space-y-6">
          
          <div className="w-20 h-20 rounded-full bg-emerald-100 text-[#25D366] flex items-center justify-center mx-auto shadow-sm">
            <CheckCircle2 className="w-12 h-12" />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold text-[#D90416] tracking-widest uppercase">
              Subscription Activated!
            </span>
            <h1 className="text-3xl font-extrabold text-[#18181B] font-display">
              Welcome to The Good Plate Club
            </h1>
            <p className="text-xs text-zinc-600">
              Your vegetarian meal plan is active and logged across all facility dashboards.
            </p>
          </div>

          {/* Order Details Pill Box */}
          <div className="p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-left text-xs space-y-2.5">
            <div className="flex justify-between pb-2 border-b border-[#E8D6BD]/60">
              <span className="text-zinc-500">Order Reference:</span>
              <span className="font-mono font-bold text-[#18181B]">{confirmedOrder.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Plan:</span>
              <span className="font-bold text-[#18181B]">{confirmedOrder.planName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Recipient:</span>
              <span className="font-medium text-zinc-800">{confirmedOrder.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Delivery Address:</span>
              <span className="font-medium text-zinc-800 text-right max-w-xs truncate">{confirmedOrder.deliveryAddress}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E8D6BD]/60">
              <span className="text-zinc-500">Total Paid (Demo):</span>
              <span className="font-bold text-[#18181B] text-sm">₹{confirmedOrder.amount?.toLocaleString('en-IN') || '1,319'}</span>
            </div>
          </div>

          {/* Simulated WhatsApp Notification Box */}
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-left flex items-start gap-3 text-xs text-emerald-950">
            <div className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <strong className="block font-bold">WhatsApp Confirmation Sent</strong>
              <p className="text-emerald-800 text-[11px] leading-tight">
                "Namaste {confirmedOrder.customerName}! Your Good Plate Club subscription is confirmed. First meal drop scheduled for tomorrow by 12:30 PM."
              </p>
            </div>
          </div>

          {/* Action to Dashboard */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => navigate('/customer/dashboard')}
              className="flex-1 py-3.5 px-6 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white font-bold text-xs shadow-brand transition flex items-center justify-center gap-2 active:scale-[0.98]"
            >
              <span>Go to Customer Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <Link
              to="/"
              className="py-3 px-6 rounded-xl bg-white border border-[#E8D6BD] text-xs font-semibold text-zinc-700 hover:text-black transition text-center"
            >
              Return Home
            </Link>
          </div>

        </div>

      </div>
    </div>
  );
}
