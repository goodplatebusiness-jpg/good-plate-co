import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import SubscriptionWizardNav from '../../components/SubscriptionWizardNav';
import { ArrowLeft, ArrowRight, MapPin, User, Phone, Building } from 'lucide-react';

export default function SubscribeAddressPage() {
  const navigate = useNavigate();
  const { subscriptionDraft, updateSubscriptionDraft, currentUser } = useApp();

  const [contactName, setContactName] = useState(subscriptionDraft.contactName || currentUser?.name || 'Priya Sharma');
  const [contactPhone, setContactPhone] = useState(subscriptionDraft.contactPhone || currentUser?.phone || '+91 98765 43210');
  const [addressLabel, setAddressLabel] = useState(subscriptionDraft.addressLabel || 'Home');
  const [addressLine, setAddressLine] = useState(subscriptionDraft.addressLine || 'Flat 402, Oakwood Heights, Bellandur');
  const [city, setCity] = useState(subscriptionDraft.city || 'Bengaluru');
  const [pincode, setPincode] = useState(subscriptionDraft.pincode || '560103');
  const [deliveryInstructions, setDeliveryInstructions] = useState(subscriptionDraft.deliveryInstructions || 'Leave with building security or ring bell.');

  const handleContinue = (e) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim() || !addressLine.trim()) {
      alert("Please fill in your name, phone number, and street address.");
      return;
    }

    updateSubscriptionDraft({
      contactName,
      contactPhone,
      addressLabel,
      addressLine,
      city,
      pincode,
      deliveryInstructions
    });

    navigate('/subscribe/review');
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        
        {/* Wizard Progress */}
        <SubscriptionWizardNav currentStep={3} />

        <div className="text-center space-y-2">
          <span className="text-xs font-bold text-[#D90416] tracking-wider uppercase">
            Step 3: Delivery Location
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#18181B]">
            Where Should We Deliver Your Meals?
          </h1>
          <p className="text-xs text-zinc-600">
            Our delivery partners arrive sharp during your lunch (12:30 PM) and dinner (8:00 PM) delivery windows.
          </p>
        </div>

        <form onSubmit={handleContinue} className="space-y-6">
          
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-soft space-y-5">
            <h2 className="text-base font-bold text-[#18181B]">Contact & Recipient Details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Subscriber Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contactName}
                    onChange={e => setContactName(e.target.value)}
                    className="w-full pl-9 pr-4 py-3 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">WhatsApp Phone Number</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={e => setContactPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-9 pr-4 py-3 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                    required
                  />
                </div>
                <span className="text-[10px] text-zinc-400 mt-1 block">Rider updates and pause confirmations arrive here.</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E8D6BD] shadow-soft space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#18181B]">Delivery Street Address</h2>
              
              <div className="flex items-center gap-2">
                {['Home', 'Office'].map(lbl => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setAddressLabel(lbl)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      addressLabel === lbl ? 'bg-[#18181B] text-white' : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Flat / House / Building & Street</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-zinc-400 absolute left-3 top-3.5" />
                  <textarea
                    rows="2"
                    value={addressLine}
                    onChange={e => setAddressLine(e.target.value)}
                    placeholder="e.g. Flat 402, Oakwood Heights, Bellandur, Bengaluru"
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                    required
                  ></textarea>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={e => setCity(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Pincode</label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={e => setPincode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Delivery Instructions for Rider (Optional)</label>
                <input
                  type="text"
                  value={deliveryInstructions}
                  onChange={e => setDeliveryInstructions(e.target.value)}
                  placeholder="e.g. Ring bell twice, leave with security guard, dial flat on intercom"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-2">
            <Link
              to="/subscribe/meals"
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl border border-[#E8D6BD] text-xs font-bold text-zinc-700 hover:bg-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Meals</span>
            </Link>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold shadow-brand transition active:scale-[0.98]"
            >
              <span>Continue to Review Order</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
