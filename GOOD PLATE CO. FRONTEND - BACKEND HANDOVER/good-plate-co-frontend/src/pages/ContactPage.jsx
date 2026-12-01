import React, { useState } from 'react';
import { MapPin, Phone, Mail, Clock, MessageSquare, Send, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function ContactPage() {
  const { createRequest } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;

    createRequest({
      customerName: name,
      category: 'General Inquiry',
      subject: subject || 'Website Contact Form Inquiry',
      description: `Email: ${email} | Message: ${message}`
    });

    setSubmitted(true);
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    setTimeout(() => setSubmitted(false), 5000);
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12">
        
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E8D6BD] text-xs font-semibold text-[#18181B]">
            <span className="w-2 h-2 rounded-full bg-[#25D366]"></span>
            <span>We're Here to Help</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#18181B] font-display">
            Contact & Central Kitchen
          </h1>
          <p className="text-zinc-600 text-base leading-relaxed">
            Have questions about subscriptions, corporate meal programs, or dietary requirements? Reach out to our team.
          </p>
        </div>

        {/* 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          
          {/* Contact Information & Channels */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-6">
              <h2 className="text-xl font-bold text-[#18181B]">Get in Touch</h2>

              <ul className="space-y-5 text-xs text-zinc-600">
                <li className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-100 text-[#D90416] flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <strong className="text-sm text-[#18181B] block">Central Kitchen 01</strong>
                    <span>ITPL Main Road, Near Hope Farm, Whitefield, Bengaluru - 560066</span>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#25D366] flex items-center justify-center shrink-0">
                    <MessageSquare className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <strong className="text-sm text-[#18181B] block">WhatsApp Concierge</strong>
                    <span>+91 98765 43210 (Direct instant chat)</span>
                    <a
                      href="https://wa.me/919876543210"
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-700 font-bold hover:underline block mt-0.5"
                    >
                      Open WhatsApp Chat →
                    </a>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-[#FFB800] flex items-center justify-center shrink-0">
                    <Phone className="w-5 h-5 text-amber-700" />
                  </div>
                  <div>
                    <strong className="text-sm text-[#18181B] block">Phone Helpline</strong>
                    <span>+91 98765 43210 (8:00 AM - 9:00 PM Daily)</span>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <strong className="text-sm text-[#18181B] block">Email Support</strong>
                    <span>care@thegoodplate.com</span>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <strong className="text-sm text-[#18181B] block">Daily Delivery Drops</strong>
                    <span>Lunch Drop: 12:30 PM Sharp • Dinner Drop: 8:00 PM Sharp</span>
                  </div>
                </li>
              </ul>
            </div>
          </div>

          {/* Contact Message Form */}
          <div className="lg:col-span-7">
            <div className="p-8 sm:p-10 rounded-3xl bg-white border border-[#E8D6BD] shadow-xl space-y-6">
              <h2 className="text-2xl font-bold text-[#18181B]">Send Us a Message</h2>
              <p className="text-xs text-zinc-600">
                Leave a note below and our operations concierge will respond within 2 hours.
              </p>

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Your Full Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      className="w-full px-4 py-3 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Email Address</label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="e.g. priya@example.com"
                      className="w-full px-4 py-3 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Subject</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    placeholder="e.g. Subscription question / delivery query"
                    className="w-full px-4 py-3 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Your Message</label>
                  <textarea
                    rows="4"
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                    placeholder="Tell us what you need or how we can assist..."
                    className="w-full px-4 py-3 rounded-xl border border-[#E8D6BD] bg-[#FFF9F0]/40 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D90416]"
                    required
                  ></textarea>
                </div>

                <button
                  type="submit"
                  className="px-8 py-3.5 rounded-xl bg-[#D90416] hover:bg-[#B00312] text-white font-bold text-xs shadow-brand transition flex items-center justify-center gap-2 active:scale-[0.98]"
                >
                  <Send className="w-4 h-4" />
                  <span>Send Message</span>
                </button>
              </form>

              {submitted && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#25D366] shrink-0" />
                  <span>Thank you! Your message has been received by our concierge team.</span>
                </div>
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
