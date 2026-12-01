import React from 'react';
import { useApp } from '../../context/AppContext';
import { PhoneCall, MapPin, CheckCircle2, Truck, Clock } from 'lucide-react';

export default function CustomerTrackingPage() {
  const { todaysOrder, userAddresses } = useApp();

  const todayOrder = todaysOrder || {
    slotLabel: "Lunch Slot (12:30 PM - 1:30 PM)",
    dishName: "Rajasthani Gatta Curry + Phulkas",
    status: "Out for Delivery",
    estimatedDeliveryTime: "12:35 PM",
    deliveryPartnerName: "Ramesh Kumar",
    deliveryPartnerPhone: "+91 98765 11223"
  };

  const address = userAddresses && userAddresses[0] ? userAddresses[0] : {
    line1: "Flat 402, Green Glen Layout, Bellandur",
    city: "Bengaluru",
    pincode: "560103"
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#18181B]">Delivery Status</h2>
        <p className="text-xs text-zinc-600">Track your lunch or dinner delivery in real-time.</p>
      </div>

      {/* Live Tracking Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-6">
        
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4">
          <div>
            <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider block">Today's Delivery</span>
            <h3 className="text-xl font-bold text-[#18181B]">{todayOrder.dishName}</h3>
          </div>
          <div className="text-right">
            <span className="text-xs text-zinc-500 block">Expected Arrival</span>
            <strong className="text-lg text-[#25D366]">{todayOrder.estimatedDeliveryTime}</strong>
          </div>
        </div>

        {/* Visual 4-Step Tracker */}
        <div className="py-4">
          <div className="grid grid-cols-4 gap-2 text-center relative">
            {/* Step 1 */}
            <div className="space-y-2">
              <div className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center text-xs font-bold mx-auto shadow-sm">
                ✓
              </div>
              <span className="text-xs font-bold text-[#18181B] block">Order Placed</span>
              <span className="text-[10px] text-zinc-400">9:00 AM</span>
            </div>

            {/* Step 2 */}
            <div className="space-y-2">
              <div className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center text-xs font-bold mx-auto shadow-sm">
                ✓
              </div>
              <span className="text-xs font-bold text-[#18181B] block">Cooked & Packed</span>
              <span className="text-[10px] text-zinc-400">11:15 AM</span>
            </div>

            {/* Step 3 */}
            <div className="space-y-2">
              <div className="w-8 h-8 rounded-full bg-[#D90416] text-white flex items-center justify-center text-xs font-bold mx-auto shadow-brand animate-pulse">
                3
              </div>
              <span className="text-xs font-bold text-[#D90416] block">Out for Delivery</span>
              <span className="text-[10px] text-zinc-400">11:55 AM</span>
            </div>

            {/* Step 4 */}
            <div className="space-y-2">
              <div className="w-8 h-8 rounded-full bg-zinc-200 text-zinc-500 flex items-center justify-center text-xs font-bold mx-auto">
                4
              </div>
              <span className="text-xs font-medium text-zinc-500 block">Delivered</span>
              <span className="text-[10px] text-zinc-400">~12:35 PM</span>
            </div>
          </div>
        </div>

        {/* Delivery Partner Details */}
        <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#18181B] text-white flex items-center justify-center font-bold text-sm">
              RK
            </div>
            <div>
              <strong className="text-sm text-[#18181B] block">{todayOrder.deliveryPartnerName}</strong>
              <span className="text-xs text-zinc-600">Assigned Delivery Partner (Verified)</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`tel:${todayOrder.deliveryPartnerPhone || '+919876511223'}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call Driver</span>
            </a>
          </div>
        </div>

        {/* Delivery Destination */}
        <div className="text-xs text-zinc-600 space-y-1">
          <strong>Delivering To: </strong>
          <span>{address.line1}, {address.city} - {address.pincode}</span>
          <p className="text-zinc-500 pt-1">Need to change address for tomorrow? Update in the My Profile section.</p>
        </div>

      </div>
    </div>
  );
}
