import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { 
  Truck, CheckCircle2, Phone, PhoneCall, MapPin, 
  Clock, User, LogOut, Check, ArrowRight, AlertTriangle
} from 'lucide-react';

export default function DeliveryDashboard() {
  const { currentUser, logout, orders, updateOrderStatus, submitProofOfDelivery, recordFailedDelivery } = useApp();
  const navigate = useNavigate();

  // Tabs: 'today' (Today's Deliveries), 'completed' (Delivery History)
  const [activeTab, setActiveTab] = useState('today');

  // Proof of Delivery modal
  const [podModalOrder, setPodModalOrder] = useState(null);
  const [receiverName, setReceiverName] = useState('Customer (Self)');
  const [deliveryNote, setDeliveryNote] = useState('Handed over at doorstep.');

  // Failed delivery modal
  const [failedModalOrder, setFailedModalOrder] = useState(null);
  const [failedReason, setFailedReason] = useState('Customer Unreachable');

  const rider = currentUser || {
    name: "Ramesh Kumar",
    vehicleNumber: "KA-01-EQ-4421 (EV)",
    assignedZone: "Zone 4: Bellandur - HSR - Sarjapur Road",
    phone: "+91 97222 33445"
  };

  const assignedOrders = orders || [];
  const pendingDeliveries = assignedOrders.filter(o => o.status !== 'Delivered' && o.status !== 'Failed Delivery');
  const completedDeliveries = assignedOrders.filter(o => o.status === 'Delivered');

  const handleOpenPod = (ord) => {
    setPodModalOrder(ord);
    setReceiverName(ord.customerName || 'Customer (Self)');
    setDeliveryNote('Handed over at doorstep.');
  };

  const handleConfirmPod = (e) => {
    e.preventDefault();
    if (!podModalOrder) return;
    submitProofOfDelivery(podModalOrder.id, receiverName, deliveryNote);
    setPodModalOrder(null);
  };

  const handleOpenFailed = (ord) => {
    setFailedModalOrder(ord);
    setFailedReason('Customer Unreachable');
  };

  const handleConfirmFailed = (e) => {
    e.preventDefault();
    if (!failedModalOrder) return;
    recordFailedDelivery(failedModalOrder.id, failedReason);
    setFailedModalOrder(null);
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] pb-16">
      
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#18181B] text-white px-4 py-3 border-b border-zinc-800 shadow-sm">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#25D366] text-black flex items-center justify-center font-bold">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-white block">{rider.name}</span>
              <span className="text-[10px] text-[#25D366] font-semibold block">{rider.assignedZone}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold bg-zinc-800 text-zinc-300 px-2.5 py-1 rounded-lg">
              {rider.vehicleNumber?.split(' ')[0] || 'EV RIDER'}
            </span>
            <button
              onClick={() => { logout(); navigate('/login'); }}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        
        {/* Metric Bar */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-4 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft">
            <span className="text-xs text-zinc-500 font-medium block">Total Assigned</span>
            <strong className="text-2xl font-extrabold text-[#18181B] block mt-0.5">{assignedOrders.length}</strong>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft">
            <span className="text-xs text-zinc-500 font-medium block">Pending Drops</span>
            <strong className="text-2xl font-extrabold text-[#D90416] block mt-0.5">{pendingDeliveries.length}</strong>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-[#E8D6BD] shadow-soft">
            <span className="text-xs text-zinc-500 font-medium block">Completed Drops</span>
            <strong className="text-2xl font-extrabold text-[#25D366] block mt-0.5">{completedDeliveries.length}</strong>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center gap-2 bg-white p-1 rounded-2xl border border-[#E8D6BD] shadow-sm">
          <button
            onClick={() => setActiveTab('today')}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition ${
              activeTab === 'today' ? 'bg-[#D90416] text-white shadow-brand' : 'text-zinc-600 hover:text-black'
            }`}
          >
            Today's Deliveries ({pendingDeliveries.length} Pending)
          </button>
          <button
            onClick={() => setActiveTab('completed')}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition ${
              activeTab === 'completed' ? 'bg-[#18181B] text-white shadow-sm' : 'text-zinc-600 hover:text-black'
            }`}
          >
            Completed Drops ({completedDeliveries.length})
          </button>
        </div>

        {/* Section: Today's Deliveries */}
        {activeTab === 'today' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#18181B]">Active Delivery Queue</h2>
              <span className="text-xs text-zinc-500">Sorted by delivery slot</span>
            </div>

            {pendingDeliveries.length === 0 ? (
              <div className="p-10 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-[#25D366] mx-auto" />
                <h3 className="font-bold text-base text-[#18181B]">All deliveries completed!</h3>
                <p className="text-xs text-zinc-500">You have delivered all assigned meals for this shift.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {pendingDeliveries.map((ord) => (
                  <div key={ord.id} className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
                    
                    {/* Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                      <div>
                        <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider block">
                          {ord.slotLabel || 'Lunch Drop (11:30 AM - 1:00 PM)'}
                        </span>
                        <h3 className="text-lg font-bold text-[#18181B]">{ord.dishName || 'Standard Veg Meal'}</h3>
                      </div>
                      <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700">
                        {ord.id}
                      </span>
                    </div>

                    {/* Customer Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="space-y-1">
                        <span className="text-zinc-500 font-medium block">Customer Details</span>
                        <strong className="text-sm text-[#18181B] block">{ord.customerName}</strong>
                        <div className="flex items-center gap-2 pt-1">
                          <a
                            href={`tel:${ord.customerPhone || '+919876543210'}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 font-bold border border-emerald-200 hover:bg-emerald-100 transition"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#25D366]" />
                            <span>Call Customer</span>
                          </a>
                          <a
                            href={`https://wa.me/${ord.customerPhone?.replace(/[^0-9]/g, '') || '919876543210'}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-100 text-zinc-700 font-bold hover:bg-zinc-200 transition"
                          >
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>

                      {/* Delivery Address */}
                      <div className="space-y-1">
                        <span className="text-zinc-500 font-medium block">Delivery Address</span>
                        <strong className="text-xs text-[#18181B] block">
                          📍 {ord.deliveryAddress || 'Flat 402, Oakwood Heights, Bellandur, Bengaluru'}
                        </strong>
                        <p className="text-[11px] text-zinc-500">
                          {ord.deliveryInstructions || 'Leave at door if not answering.'}
                        </p>
                      </div>
                    </div>

                    {/* Update Delivery Status Buttons */}
                    <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-zinc-500">Current Status:</span>
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {ord.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {ord.status !== 'Out for Delivery' && (
                          <button
                            onClick={() => updateOrderStatus(ord.id, 'Out for Delivery')}
                            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition shadow-sm"
                          >
                            Mark Out for Delivery
                          </button>
                        )}

                        <button
                          onClick={() => handleOpenPod(ord)}
                          className="px-4 py-2 rounded-xl bg-[#25D366] hover:bg-emerald-600 text-black font-extrabold text-xs transition shadow-sm"
                        >
                          ✓ Mark Delivered
                        </button>

                        <button
                          onClick={() => handleOpenFailed(ord)}
                          className="px-3 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition"
                        >
                          Report Issue
                        </button>
                      </div>
                    </div>

                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Section: Completed Drops */}
        {activeTab === 'completed' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#18181B]">Delivered Today</h2>
            
            <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft divide-y divide-zinc-100 overflow-hidden">
              {completedDeliveries.map((ord) => (
                <div key={ord.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <strong className="text-sm text-[#18181B] block">{ord.customerName}</strong>
                    <span className="text-zinc-600">{ord.dishName} • Delivered at {ord.deliveredAt || '12:35 PM'}</span>
                    <p className="text-zinc-400 mt-0.5">Receiver: {ord.receiverName || 'Customer (Self)'}</p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold self-start sm:self-auto">
                    ✓ Delivered
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Proof of Delivery Modal */}
      {podModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-[#18181B]">Confirm Delivery</h3>
            <p className="text-xs text-zinc-600">
              Confirming delivery for <strong>{podModalOrder.customerName}</strong> ({podModalOrder.id}).
            </p>

            <form onSubmit={handleConfirmPod} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Handed Over To</label>
                <input
                  type="text"
                  value={receiverName}
                  onChange={e => setReceiverName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Delivery Notes</label>
                <input
                  type="text"
                  value={deliveryNote}
                  onChange={e => setDeliveryNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPodModalOrder(null)}
                  className="px-4 py-2 rounded-xl border text-zinc-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#25D366] text-black font-extrabold shadow-sm"
                >
                  Confirm Delivery
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Failed Delivery Modal */}
      {failedModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-red-600">Report Delivery Issue</h3>
            <p className="text-xs text-zinc-600">
              Reporting failed delivery for <strong>{failedModalOrder.customerName}</strong>.
            </p>

            <form onSubmit={handleConfirmFailed} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Reason</label>
                <select
                  value={failedReason}
                  onChange={e => setFailedReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 bg-white"
                >
                  <option value="Customer Unreachable">Customer Unreachable</option>
                  <option value="Door Locked / Not Available">Door Locked / Not Available</option>
                  <option value="Wrong Address / Gated Security Refusal">Wrong Address / Gated Security Refusal</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFailedModalOrder(null)}
                  className="px-4 py-2 rounded-xl border text-zinc-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-red-600 text-white font-bold"
                >
                  Confirm Issue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
