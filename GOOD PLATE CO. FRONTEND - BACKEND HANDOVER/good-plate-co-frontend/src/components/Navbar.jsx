import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ArrowRight, Sparkles, Activity } from 'lucide-react';

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const leftNavLinks = [
    { label: 'What is GOOD PLATE CO.', href: '/#philosophy' },
    { label: 'Why Personalised', href: '/#why-us' },
  ];

  const rightNavLinks = [
    { label: 'How It Works', href: '/#how-it-works' },
  ];

  const navLinks = [...leftNavLinks, ...rightNavLinks];

  return (
    <header className="sticky top-0 z-50 bg-[#FFF9F0]/95 backdrop-blur-md border-b border-[#E8D6BD]/70 transition-all">

      {/* Top Welcome / Science-Informed Nutrition Banner */}
      <div className="bg-[#18181B] text-white text-[11px] py-1.5 px-4 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-block w-2 h-2 rounded-full bg-[#25D366] animate-pulse shrink-0" />
            <span className="font-medium text-white/90 truncate">
              Everyday Wellness • Science-Informed Assessment
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-white/70 shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-amber-400 font-bold">
              Mindful Eating Routine
            </span>
          </div>
        </div>
      </div>

      {/* Main Navbar with Centered Logo */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-[48px_1fr_48px] xl:grid-cols-[1fr_auto_1fr] items-center py-2.5 sm:py-3 gap-2 xl:gap-6 min-h-[105px] sm:min-h-[118px] xl:min-h-[132px]">

          {/* Left Navigation Links (Desktop) / Symmetry Spacer (Mobile) */}
          <div className="flex items-center justify-start">
            <nav className="hidden xl:flex items-center gap-6 2xl:gap-8 text-[14px] 2xl:text-[15px] font-semibold text-[#18181B]/80">
              {leftNavLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className="hover:text-[#C96A32] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          {/* Center Logo & Brand Identity: Prominent, elegant and centered */}
          <div className="flex justify-center">
            <Link to="/" className="flex flex-col items-center text-center group shrink-0 py-1">
              <img
                src="/logo.png"
                alt="GOOD PLATE CO. Logo"
                className="h-16 sm:h-20 md:h-22 xl:h-24 w-auto object-contain transition-transform group-hover:scale-105 rounded-full shadow-xs"
              />
              <span className="text-base sm:text-lg md:text-xl xl:text-[22px] font-black tracking-tight text-[#18181B] block font-display leading-none mt-1.5 whitespace-nowrap">
                GOOD PLATE <span className="text-[#C96A32]">CO.</span>
              </span>
            </Link>
          </div>

          {/* Right Navigation & Primary CTA (Desktop) / Mobile Menu Toggle */}
          <div className="flex items-center justify-end gap-5 2xl:gap-6">
            <nav className="hidden xl:flex items-center text-[14px] 2xl:text-[15px] font-semibold text-[#18181B]/80">
              {rightNavLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className="hover:text-[#C96A32] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <Link
              to="/assessment"
              className="hidden xl:inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-[13px] 2xl:text-sm font-bold shadow-brand hover:shadow-lg transition-all duration-200 group cursor-pointer btn-press whitespace-nowrap shrink-0"
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>Discover Your Nutrition Profile</span>
              <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>

            {/* Mobile & Tablet Hamburger Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="xl:hidden p-2 rounded-xl text-zinc-700 hover:text-black hover:bg-zinc-100 transition-colors"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

        </div>
      </div>

      {/* Mobile & Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-white border-b border-[#E8D6BD] px-4 pt-3 pb-6 space-y-4 shadow-xl">
          <nav className="flex flex-col space-y-2 pt-2">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2.5 rounded-xl text-sm font-bold text-zinc-800 hover:bg-[#FFF5EB] hover:text-[#C96A32] transition"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="pt-2 border-t border-zinc-100">
            <Link
              to="/assessment"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-sm font-bold shadow-brand"
            >
              <Activity className="w-4 h-4" />
              <span>Discover Your Nutrition Profile</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

    </header>
  );
}
