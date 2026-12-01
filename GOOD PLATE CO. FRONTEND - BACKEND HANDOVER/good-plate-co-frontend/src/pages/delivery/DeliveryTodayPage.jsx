import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PhoneCall, MapPin, CheckCircle2, Clock, Check, AlertTriangle } from 'lucide-react';

export default function DeliveryTodayPage() {
  const { orders, submitProofOfDelivery, recordFailedDelivery } = useApp();

  // Proof of Delivery modal
  const [podModalOrder, setPodModalOrder] = useState(null);
  const [receiverName, setReceiverName] = useState('Customer (Self)');
  const [deliveryNote, setDeliveryNote] = useState('Handed over at doorstep.');

  // Failed delivery modal
  const [failedModalOrder, setFailedModalOrder] = useState(null);
  const [failedReason, setFailedReason] = useState('Customer Unreachable');

  const assignedOrders = orders || [];
  const pendingDeliveries = assignedOrders.filter(o => o.status !== 'Delivered' && o.status !== 'Failed Delivery');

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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#18181B]">Active Delivery Queue</h2>
        <span className="text-xs text-zinc-500">Sorted by delivery slot</span>
      </div>

      {pendingDeliveries.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white border border-[#E8D6BD] text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base text-[#18181B]">All deliveries completed!</h3>
          <p className="text-xs text-zinc-500">Great work! You have delivered all assigned meals for this shift.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingDeliveries.map((ord) => (
            <div key={ord.id} className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div>
                  <span className="text-xs font-bold text-[#D90416] uppercase tracking-wider block">
                    {ord.slotLabel || 'Lunch Drop (12:30 PM - 1:30 PM)'}
                  </span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <strong className="text-base text-[#18181B]">{ord.customerName}</strong>
                    <span className="text-xs font-mono text-zinc-400">({ord.id})</span>
                  </div>
                </div>

                <a
                  href={`tel:${ord.customerPhone || '+919876543210'}`}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Call Customer</span>
                </a>
              </div>

              <div className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-1 text-xs">
                <span className="font-bold text-zinc-700 block">Delivery Address:</span>
                <p className="text-zinc-800 font-medium">{ord.deliveryAddress || 'Flat 402, Green Glen Layout, Bellandur, Bengaluru - 560103'}</p>
                {ord.dietaryNotes && (
                  <p className="text-amber-800 font-semibold pt-1">⚠️ Note: {ord.dietaryNotes}</p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <span className="text-xs text-zinc-500 font-medium">
                  Dish: <strong className="text-zinc-800">{ord.dishName || 'Rajasthani Gatta Curry + Phulkas'}</strong>
                </span>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => handleOpenFailed(ord)}
                    className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition"
                  >
                    Report Issue
                  </button>
                  <button
                    onClick={() => handleOpenPod(ord)}
                    className="flex-1 sm:flex-initial px-5 py-2 rounded-xl bg-[#25D366] hover:bg-emerald-600 text-white text-xs font-bold transition shadow-sm flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Complete Delivery</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Proof of Delivery Modal */}
      {podModalOrder && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleConfirmPod} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-[#E8D6BD]">
            <h3 className="text-lg font-bold text-[#18181B]">Confirm Delivery ({podModalOrder.id})</h3>
            <p className="text-xs text-zinc-600">Enter receiver acknowledgement details to complete this drop.</p>

            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Receiver Name / Contact</label>
              <input
                type="text"
                value={receiverName}
                onChange={e => setReceiverName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs"
                required
              />
            </div>

            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Delivery Notes</label>
              <input
                type="text"
                value={deliveryNote}
                onChange={e => setDeliveryNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPodModalOrder(null)}
                className="px-4 py-2 rounded-xl border text-xs font-bold text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:bg-emerald-600 transition shadow-sm"
              >
                Confirm Drop & Send SMS
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Failed Delivery Modal */}
      {failedModalOrder && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleConfirmFailed} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-[#E8D6BD]">
            <div className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-lg font-bold text-[#18181B]">Report Delivery Issue</h3>
            </div>
            <p className="text-xs text-zinc-600">Select reason for inability to complete delivery for {failedModalOrder.id}:</p>

            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Reason</label>
              <select
                value={failedReason}
                onChange={e => setFailedReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs bg-white"
              >
                <option value="Customer Unreachable">Customer Unreachable</option>
                <option value="Door Locked / No Answer">Door Locked / No Answer</option>
                <option value="Wrong Address / Pin Location">Wrong Address / Pin Location</option>
                <option value="Customer Requested Reschedule">Customer Requested Reschedule</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFailedModalOrder(null)}
                className="px-4 py-2 rounded-xl border text-xs font-bold text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition shadow-sm"
              >
                Confirm Issue Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
