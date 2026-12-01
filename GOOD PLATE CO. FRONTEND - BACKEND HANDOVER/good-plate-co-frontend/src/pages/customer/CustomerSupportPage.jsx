import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { MessageSquare, PhoneCall, CheckCircle2, Send, HelpCircle } from 'lucide-react';

export default function CustomerSupportPage() {
  const { customerRequests, createRequest } = useApp();

  const [reqCategory, setReqCategory] = useState('General Query');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDescription, setReqDescription] = useState('');
  const [reqSuccessMsg, setReqSuccessMsg] = useState('');

  const handleCreateSupportTicket = (e) => {
    e.preventDefault();
    if (!reqSubject || !reqDescription) return;

    createRequest({
      category: reqCategory,
      subject: reqSubject,
      description: reqDescription
    });

    setReqSuccessMsg('Your support request has been submitted. Our concierge team will reach out within 15 minutes.');
    setReqSubject('');
    setReqDescription('');
    setTimeout(() => setReqSuccessMsg(''), 5000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#18181B]">Help & Support</h2>
        <p className="text-xs text-zinc-600">We are here to ensure your daily dining experience is seamless and delightful.</p>
      </div>

      {/* Quick Contact Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <a
          href="https://wa.me/919876543210"
          target="_blank"
          rel="noreferrer"
          className="p-5 rounded-3xl bg-emerald-50 border border-emerald-200 hover:shadow-md transition flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#25D366] text-white flex items-center justify-center font-bold text-lg shrink-0">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <strong className="text-sm text-emerald-950 block">Chat on WhatsApp</strong>
            <span className="text-xs text-emerald-700">Instant assistance from our personal concierge</span>
          </div>
        </a>

        <a
          href="tel:+919876543210"
          className="p-5 rounded-3xl bg-amber-50 border border-amber-200 hover:shadow-md transition flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#FFB800] text-black flex items-center justify-center font-bold text-lg shrink-0">
            <PhoneCall className="w-6 h-6" />
          </div>
          <div>
            <strong className="text-sm text-amber-950 block">Call Helpline</strong>
            <span className="text-xs text-amber-700">+91 98765 43210 (8 AM - 9 PM Daily)</span>
          </div>
        </a>
      </div>

      {/* Support Ticket Form */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
        <h3 className="font-bold text-base text-[#18181B]">Send Us a Message</h3>
        
        <form onSubmit={handleCreateSupportTicket} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Issue Category</label>
              <select
                value={reqCategory}
                onChange={(e) => setReqCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs bg-white"
              >
                <option value="General Query">General Query</option>
                <option value="Meal Modification">Meal Modification / Diet Note</option>
                <option value="Delivery Address Update">Delivery Address Update</option>
                <option value="Subscription Query">Subscription Renewal / Pause</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Subject</label>
              <input
                type="text"
                placeholder="Brief topic..."
                value={reqSubject}
                onChange={(e) => setReqSubject(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-zinc-700 block mb-1">Description</label>
            <textarea
              rows="3"
              placeholder="How can we help you today? Please share your question or requirement..."
              value={reqDescription}
              onChange={(e) => setReqDescription(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs"
              required
            ></textarea>
          </div>

          <button
            type="submit"
            className="px-6 py-3 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white text-xs font-bold shadow-brand transition inline-flex items-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Support Message</span>
          </button>
        </form>

        {reqSuccessMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#25D366] shrink-0" />
            <span>{reqSuccessMsg}</span>
          </div>
        )}
      </div>

      {/* Recent Tickets */}
      {customerRequests && customerRequests.length > 0 && (
        <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-3">
          <h4 className="font-bold text-sm text-[#18181B]">Your Past Requests</h4>
          <div className="space-y-2">
            {customerRequests.map((req) => (
              <div key={req.id} className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between text-xs">
                <div>
                  <strong className="text-zinc-900 block">{req.subject || req.category}</strong>
                  <span className="text-zinc-500">{req.dateRaised || 'Recently'} • {req.category}</span>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  req.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
