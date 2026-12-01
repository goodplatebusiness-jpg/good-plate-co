import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Heart, Phone, Mail, Clock, ArrowRight, Activity, Sparkles } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-[#18181B] text-white pt-16 pb-12 border-t border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        
        {/* Main Footer Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-zinc-800">
          
          {/* Brand Info (5 cols) */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3.5">
              <img 
                src="/logo.png" 
                alt="GOOD PLATE CO." 
                className="h-16 sm:h-20 w-auto object-contain bg-white rounded-2xl p-1 shadow-sm" 
              />
              <div>
                <span className="text-xl sm:text-2xl font-black tracking-tight text-white block font-display leading-none">
                  GOOD PLATE <span className="text-[#FFB800]">CO.</span>
                </span>
              </div>
            </div>

            <p className="text-sm text-zinc-400 leading-relaxed max-w-sm">
              Your body is unique. Your nutrition should be too. GOOD PLATE CO. helps you understand your body's energy requirements, macronutrient needs, and build a mindful everyday eating routine.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#25D366] bg-emerald-950/40 border border-emerald-900/60 px-3 py-1 rounded-full font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                Science-Informed Methodology
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-amber-300 bg-amber-950/40 border border-amber-900/60 px-3 py-1 rounded-full font-medium">
                <Activity className="w-3.5 h-3.5 text-[#FFB800]" />
                Targeted Nutritional Profiles
              </span>
            </div>
          </div>

          {/* Quick Links (3 cols) */}
          <div className="md:col-span-3">
            <h4 className="text-xs font-bold text-[#FFB800] uppercase tracking-wider mb-4 font-display">
              Explore GOOD PLATE CO.
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li><a href="/#about" className="hover:text-white transition">What is GOOD PLATE CO.</a></li>
              <li><a href="/#why-us" className="hover:text-white transition">Why Personalised Nutrition</a></li>
              <li><a href="/#designed-for-you" className="hover:text-white transition">Designed Around You</a></li>
              <li><a href="/#how-it-works" className="hover:text-white transition">How It Works</a></li>
              <li>
                <Link to="/assessment" className="text-white hover:text-[#F4A261] transition font-semibold flex items-center gap-1 pt-1">
                  <span>Personal Assessment</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Transparency Details (4 cols) */}
          <div className="md:col-span-4">
            <h4 className="text-xs font-bold text-[#FFB800] uppercase tracking-wider mb-4 font-display">
              Connect With Us
            </h4>
            <ul className="space-y-3 text-sm text-zinc-400">
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#25D366] shrink-0" />
                <a 
                  href="tel:+918169228605" 
                  className="hover:text-white transition-colors"
                >
                  +91 8169228605
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#FFB800] shrink-0" />
                <a 
                  href="mailto:goodplate.business@gmail.com" 
                  className="hover:text-white transition-colors"
                >
                  goodplate.business@gmail.com
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-zinc-500 shrink-0" />
                <span>Personal Time: Mon–Sat, 9:00 AM – 7:00 PM</span>
              </li>
            </ul>
          </div>

        </div>

        {/* Bottom Disclaimer & Copyright */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500 text-center sm:text-left">
          <p>
            © {new Date().getFullYear()} GOOD PLATE CO. All rights reserved. Everyday Nourishment & Wellness.
          </p>
          <div className="flex items-center gap-4">
            <Link to="/assessment" className="text-zinc-400 hover:text-white transition">
              Nutrition Assessment
            </Link>
            <span>•</span>
            <span className="text-zinc-500">Educational Guidance • Not Medical Advice</span>
          </div>
        </div>

      </div>
    </footer>
  );
}
