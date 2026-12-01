import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import SubscriptionWizardNav from '../../components/SubscriptionWizardNav';
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles, Tag, Check, MapPin, Calendar, Clock } from 'lucide-react';

export default function SubscribeReviewPage() {
  const navigate = useNavigate();
  const { plans, subscriptionDraft, updateSubscriptionDraft } = useApp();

  const currentPlan = plans.find(p => p.id === subscriptionDraft.planId) || plans[1] || plans[0];
  const selectedSlots = subscriptionDraft.selectedSlots || ['lunch'];

  const [promoInput, setPromoInput] = useState(subscriptionDraft.promoCode || 'FIRSTPLATE');
  const [promoApplied, setPromoApplied] = useState(subscriptionDraft.promoApplied ?? true);
  const [promoDiscount, setPromoDiscount] = useState(subscriptionDraft.promoDiscount ?? 150);

  // Pricing calculations
  const basePrice = currentPlan.price;
  const calculatedSubtotal = selectedSlots.length === 1 
    ? basePrice 
    : Math.round(basePrice * (1 + (selectedSlots.length - 1) * 0.75));

  const gstTax = Math.round(calculatedSubtotal * 0.05); // 5% GST
  const discountAmount = promoApplied ? promoDiscount : 0;
  const totalPayable = Math.max(0, calculatedSubtotal + gstTax - discountAmount);

  const handleApplyPromo = () => {
    if (promoInput.trim().toUpperCase() === 'FIRSTPLATE' || promoInput.trim().toUpperCase() === 'GOODPLATE50') {
      setPromoApplied(true);
      setPromoDiscount(150);
      updateSubscriptionDraft({ promoCode: promoInput, promoApplied: true, promoDiscount: 150 });
    } else {
      alert("Invalid promo code. Try using 'FIRSTPLATE' for ₹150 off!");
    }
  };

  const handleProceedToPayment = () => {
    updateSubscriptionDraft({
      promoCode: promoInput,
      promoApplied,
      promoDiscount,
      amount: totalPayable
    });
    navigate('/checkout');
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        
        {/* Wizard Progress */}
        <SubscriptionWizardNav currentStep={4} />

        <div className="text-center space-y-2">
          <span className="text-xs font-bold text-[#D90416] tracking-wider uppercase">
            Step 4: Order Review
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#18181B]">
            Review Your Subscription
          </h1>
          <p className="text-xs text-zinc-600">
            Please verify your plan, selected meals, and delivery location before continuing to payment.
          </p>
        </div>

        <div className="space-y-6">
          
          {/* Plan & Meals Summary Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-soft space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider">Plan Selected</span>
                <h3 className="text-xl font-bold text-[#18181B]">{currentPlan.name}</h3>
              </div>
              <span className="text-2xl font-extrabold text-[#18181B]">₹{calculatedSubtotal}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
                <span className="text-zinc-500 font-medium block">Duration</span>
                <strong className="text-sm text-[#18181B] block mt-0.5">{currentPlan.durationDays} Days Active</strong>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
                <span className="text-zinc-500 font-medium block">Daily Meal Slots</span>
                <strong className="text-sm text-[#D90416] uppercase block mt-0.5">{selectedSlots.join(' + ')}</strong>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]">
                <span className="text-zinc-500 font-medium block">Spice Level</span>
                <strong className="text-sm text-[#18181B] block mt-0.5">{subscriptionDraft.spiceLevel || 'Medium'}</strong>
              </div>
            </div>

            {subscriptionDraft.allergyNotes && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <strong>Dietary Note: </strong> {subscriptionDraft.allergyNotes}
              </div>
            )}
          </div>

          {/* Delivery Address Review */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-soft space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#18181B]">Delivery Details</h3>
              <Link to="/subscribe/address" className="text-xs text-[#D90416] font-bold hover:underline">
                Edit Address
              </Link>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] text-xs space-y-1">
              <div className="flex items-center gap-2">
                <strong className="text-sm text-[#18181B]">{subscriptionDraft.contactName}</strong>
                <span className="text-zinc-400">({subscriptionDraft.contactPhone})</span>
                <span className="px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-700 text-[10px] font-bold">
                  {subscriptionDraft.addressLabel}
                </span>
              </div>
              <p className="text-zinc-700 font-medium pt-1">
                📍 {subscriptionDraft.addressLine}, {subscriptionDraft.city} - {subscriptionDraft.pincode}
              </p>
              {subscriptionDraft.deliveryInstructions && (
                <p className="text-zinc-500 text-[11px]">Note for rider: "{subscriptionDraft.deliveryInstructions}"</p>
              )}
            </div>
          </div>

          {/* Pricing Breakdown Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-soft space-y-5">
            <h3 className="text-base font-bold text-[#18181B]">Price Breakdown</h3>

            {/* Promo Code Input */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={e => setPromoInput(e.target.value)}
                  placeholder="Enter promo coupon..."
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-[#E8D6BD] text-xs uppercase font-bold"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyPromo}
                className="px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-bold transition"
              >
                Apply Coupon
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-zinc-600 border-t border-zinc-100 pt-3">
              <div className="flex justify-between">
                <span>Meal Subscription Subtotal ({selectedSlots.length} slot/day):</span>
                <span className="font-semibold text-zinc-900">₹{calculatedSubtotal}</span>
              </div>

              <div className="flex justify-between">
                <span>Applicable GST (5%):</span>
                <span className="font-semibold text-zinc-900">₹{gstTax}</span>
              </div>

              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>100% Bagasse Eco Packaging:</span>
                <span>FREE Promo</span>
              </div>

              {promoApplied && (
                <div className="flex justify-between text-[#D90416] font-bold">
                  <span>Promo Coupon ({promoInput}):</span>
                  <span>-₹{promoDiscount}</span>
                </div>
              )}

              <div className="flex justify-between text-base font-extrabold text-[#18181B] pt-3 border-t border-zinc-200">
                <span>Total Payable:</span>
                <span className="text-2xl text-[#D90416]">₹{totalPayable.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-2">
            <Link
              to="/subscribe/address"
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:bg-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Address</span>
            </Link>

            <button
              type="button"
              onClick={handleProceedToPayment}
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold shadow-brand transition active:scale-[0.98]"
            >
              <span>Proceed to Payment (₹{totalPayable})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

        </div>

      </div>
    </div>
  );
}
