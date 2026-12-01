import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import SubscriptionWizardNav from '../components/SubscriptionWizardNav';
import { 
  CreditCard, Smartphone, Building, ShieldCheck, 
  ArrowLeft, ArrowRight, Lock, CheckCircle2 
} from 'lucide-react';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { plans, subscriptionDraft, addOrder, currentUser, quickLogin } = useApp();

  const currentPlan = plans.find(p => p.id === subscriptionDraft.planId) || plans[1] || plans[0];
  const selectedSlots = subscriptionDraft.selectedSlots || ['lunch'];

  const [paymentMethod, setPaymentMethod] = useState('upi'); // upi, card, netbanking
  const [upiId, setUpiId] = useState('priya@okhdfcbank');
  const [cardNumber, setCardNumber] = useState('4532 •••• •••• 8821');
  const [cardExpiry, setCardExpiry] = useState('08/28');
  const [cardCvv, setCardCvv] = useState('•••');
  const [isProcessing, setIsProcessing] = useState(false);

  // Pricing calculations
  const basePrice = currentPlan.price;
  const calculatedSubtotal = selectedSlots.length === 1 
    ? basePrice 
    : Math.round(basePrice * (1 + (selectedSlots.length - 1) * 0.75));

  const gstTax = Math.round(calculatedSubtotal * 0.05);
  const discountAmount = subscriptionDraft.promoApplied ? (subscriptionDraft.promoDiscount || 150) : 0;
  const totalPayable = subscriptionDraft.amount || Math.max(0, calculatedSubtotal + gstTax - discountAmount);

  const handleProcessPayment = (outcome = 'success') => {
    setIsProcessing(true);

    setTimeout(() => {
      setIsProcessing(false);
      if (outcome === 'success') {
        // If not logged in, auto log in as customer
        if (!currentUser) {
          quickLogin('customer');
        }

        const newOrder = addOrder({
          planId: currentPlan.id,
          planName: currentPlan.name,
          mealSlot: selectedSlots[0] || 'lunch',
          mealsIncluded: selectedSlots,
          durationDays: currentPlan.durationDays,
          dailySlots: selectedSlots.map(s => s === 'lunch' ? 'Lunch (11:30 AM - 1:00 PM)' : s === 'dinner' ? 'Dinner (7:00 PM - 8:30 PM)' : s === 'breakfast' ? 'Breakfast (7:00 AM - 8:30 AM)' : 'Evening Snack (4:00 PM - 5:00 PM)'),
          dishName: `${currentPlan.name} Subscription Package`,
          customerName: subscriptionDraft.contactName || currentUser?.name || 'Priya Sharma',
          customerPhone: subscriptionDraft.contactPhone || currentUser?.phone || '+91 98765 43210',
          deliveryAddress: `${subscriptionDraft.addressLine}, ${subscriptionDraft.city} - ${subscriptionDraft.pincode}`,
          deliveryInstructions: subscriptionDraft.deliveryInstructions,
          spiceLevel: subscriptionDraft.spiceLevel || 'Medium',
          allergyNotes: subscriptionDraft.allergyNotes,
          amount: totalPayable,
          paymentMethod: paymentMethod.toUpperCase(),
          status: 'Confirmed'
        });

        navigate(`/order-confirmation?orderId=${newOrder.id}`);
      } else {
        alert("Payment simulation declined. Please try again.");
      }
    }, 800);
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        
        {/* Wizard Progress */}
        <SubscriptionWizardNav currentStep={5} />

        <div className="text-center space-y-2">
          <span className="text-xs font-bold text-[#D90416] tracking-wider uppercase">
            Step 5: Simulated Payment
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#18181B]">
            Complete Your Subscription
          </h1>
          <p className="text-xs text-zinc-600">
            Total Payable: <strong className="text-base text-[#D90416]">₹{totalPayable.toLocaleString('en-IN')}</strong> (All inclusive for {currentPlan.durationDays} Days).
          </p>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-xl space-y-6">
          
          {/* Payment Method Switcher */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'upi', label: 'UPI / QR', icon: Smartphone },
              { id: 'card', label: 'Credit / Debit Card', icon: CreditCard },
              { id: 'netbanking', label: 'Net Banking', icon: Building }
            ].map(m => {
              const Icon = m.icon;
              const isSelected = paymentMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`p-4 rounded-2xl border flex flex-col items-center justify-center gap-2 transition ${
                    isSelected
                      ? 'bg-red-50/60 border-2 border-[#D90416] text-[#D90416] font-bold shadow-sm'
                      : 'bg-[#FFF9F0]/60 border-[#E8D6BD] text-zinc-700 hover:bg-white'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-xs">{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Payment Inputs */}
          {paymentMethod === 'upi' && (
            <div className="p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3">
              <label className="text-xs font-bold text-zinc-700 block">UPI ID / VPA</label>
              <input
                type="text"
                value={upiId}
                onChange={e => setUpiId(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-zinc-300 bg-white text-xs font-mono"
              />
              <p className="text-[11px] text-zinc-500">Supports Google Pay, PhonePe, Paytm, and BHIM UPI.</p>
            </div>
          )}

          {paymentMethod === 'card' && (
            <div className="p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Card Number</label>
                <input
                  type="text"
                  value={cardNumber}
                  onChange={e => setCardNumber(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 bg-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Expiry Date</label>
                  <input
                    type="text"
                    value={cardExpiry}
                    onChange={e => setCardExpiry(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">CVV</label>
                  <input
                    type="password"
                    value={cardCvv}
                    onChange={e => setCardCvv(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 bg-white font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {paymentMethod === 'netbanking' && (
            <div className="p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3 text-xs">
              <label className="font-bold text-zinc-700 block">Select Popular Bank</label>
              <select className="w-full px-4 py-3 rounded-xl border border-zinc-300 bg-white">
                <option>HDFC Bank</option>
                <option>ICICI Bank</option>
                <option>State Bank of India (SBI)</option>
                <option>Axis Bank</option>
                <option>Kotak Mahindra Bank</option>
              </select>
            </div>
          )}

          {/* Reassurance Badge */}
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            <ShieldCheck className="w-4 h-4 text-[#25D366] shrink-0" />
            <span>256-bit SSL Simulated Sandbox: No actual payment will be charged to your card.</span>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => handleProcessPayment('success')}
              className="flex-1 py-4 px-6 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white font-bold text-sm shadow-brand hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70"
            >
              {isProcessing ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Simulate Payment & Activate Plan (₹{totalPayable.toLocaleString('en-IN')})</span>
                </>
              )}
            </button>
          </div>

          <div className="text-center">
            <Link to="/subscribe/review" className="text-xs font-bold text-zinc-600 hover:underline">
              ← Return to Review Order
            </Link>
          </div>

        </div>

      </div>
    </div>
  );
}
