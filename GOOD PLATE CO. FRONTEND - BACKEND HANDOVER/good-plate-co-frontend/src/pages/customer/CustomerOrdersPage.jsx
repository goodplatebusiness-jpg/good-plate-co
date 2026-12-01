import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { ShoppingBag, Truck, Calendar, MapPin, CheckCircle2, Clock } from 'lucide-react';

export default function CustomerOrdersPage() {
  const { orders, currentUser } = useApp();

  // Filter orders for current user or display recent orders
  const userOrders = orders && orders.length > 0 
    ? orders 
    : [
        {
          id: 'ORD-701',
          customerName: currentUser?.name || 'Priya Sharma',
          plan: 'Ghar Ka Khana – Daily Thali',
          dishName: 'Rajasthani Gatta Curry + Phulkas',
          date: '2026-11-28',
          slot: 'Lunch (12:30 PM - 1:30 PM)',
          address: 'Flat 402, Green Glen, Bangalore',
          status: 'Out for Delivery',
          price: '₹2,699'
        },
        {
          id: 'ORD-698',
          customerName: currentUser?.name || 'Priya Sharma',
          plan: 'Ghar Ka Khana – Daily Thali',
          dishName: 'Paneer Butter Masala + Jeera Rice',
          date: '2026-11-27',
          slot: 'Lunch (12:30 PM - 1:30 PM)',
          address: 'Flat 402, Green Glen, Bangalore',
          status: 'Delivered',
          price: '₹2,699'
        },
        {
          id: 'ORD-690',
          customerName: currentUser?.name || 'Priya Sharma',
          plan: 'Ghar Ka Khana – Daily Thali',
          dishName: 'Punjabi Chole + Phulkas',
          date: '2026-11-26',
          slot: 'Lunch (12:30 PM - 1:30 PM)',
          address: 'Flat 402, Green Glen, Bangalore',
          status: 'Delivered',
          price: '₹2,699'
        }
      ];

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Delivered':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
          </span>
        );
      case 'Out for Delivery':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 animate-pulse">
            <Truck className="w-3.5 h-3.5" /> Out for Delivery
          </span>
        );
      case 'In Kitchen':
      case 'Cooking':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
            <Clock className="w-3.5 h-3.5" /> In Kitchen
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-zinc-100 text-zinc-800">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18181B]">My Orders & Deliveries</h2>
          <p className="text-xs text-zinc-600">History of your daily meal dispatches and subscription renewals.</p>
        </div>
        <Link
          to="/plans"
          className="px-4 py-2.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition inline-flex items-center gap-2"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>New Subscription</span>
        </Link>
      </div>

      <div className="space-y-4">
        {userOrders.map((order, idx) => (
          <div 
            key={order.id || idx}
            className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4 hover:border-zinc-300 transition"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold font-mono text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-lg">
                  {order.id}
                </span>
                <span className="text-xs font-semibold text-zinc-700 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400" /> {order.date || 'Today'}
                </span>
              </div>
              <div>{getStatusBadge(order.status)}</div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2 space-y-1">
                <span className="text-[11px] font-bold text-[#D90416] uppercase tracking-wider block">
                  {order.plan || order.slot || 'Daily Subscription Meal'}
                </span>
                <h4 className="text-base font-extrabold text-[#18181B]">
                  {order.dishName || order.items || 'Rajasthani Gatta Curry + Phulkas'}
                </h4>
                <p className="text-xs text-zinc-600 flex items-center gap-1 pt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate">{order.address || 'Delivered to registered home address'}</span>
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 md:pt-0">
                {order.status === 'Out for Delivery' ? (
                  <Link
                    to="/customer/tracking"
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#18181B] text-white text-xs font-bold hover:bg-zinc-800 transition inline-flex items-center justify-center gap-1.5"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Track Live</span>
                  </Link>
                ) : (
                  <Link
                    to="/customer/support"
                    className="w-full sm:w-auto px-4 py-2 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-semibold hover:border-[#D90416] transition inline-flex items-center justify-center"
                  >
                    Need Help?
                  </Link>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
