import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Heart, Leaf, ChefHat, Sparkles, ArrowRight } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12">
        
        {/* Hero */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E8D6BD] text-xs font-semibold text-[#18181B]">
            <span className="w-2 h-2 rounded-full bg-[#D90416]"></span>
            <span>Our Origin & Philosophy</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#18181B] font-display">
            About The Good Plate Club
          </h1>
          <p className="text-zinc-600 text-base leading-relaxed">
            Crafting everyday vegetarian food that is honest, wholesome, and delivered with genuine care.
          </p>
        </div>

        {/* Story Grid */}
        <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 h-80 lg:h-full relative overflow-hidden bg-zinc-100">
            <img
              src="https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=800&q=80"
              alt="Central Kitchen facility"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 p-6 sm:p-10 space-y-5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#18181B]">
              Why We Started The Good Plate
            </h2>
            <p className="text-zinc-600 text-sm leading-relaxed">
              In fast-paced cities, people are faced with a daily struggle: spending hours in the kitchen, or settling for oily, salty restaurant takeout packed in toxic plastic containers.
            </p>
            <p className="text-zinc-600 text-sm leading-relaxed">
              We built <strong>The Good Plate Club</strong> to offer a third way. High quality, non-repeating homestyle vegetarian meals prepared by experienced chefs, using authentic cold-pressed oils, fresh local produce, and delivered sharp at your lunch or dinner hour.
            </p>
            <div className="pt-2">
              <Link
                to="/plans"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition"
              >
                <span>View Our Subscription Plans</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* 3 Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-[#D90416] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-[#18181B]">Dedicated Pure Vegetarian</h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Our central kitchen in Whitefield is an exclusively vegetarian culinary facility. No meat, no fish, zero cross-contamination.
            </p>
          </div>

          <div className="p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-[#FFB800] flex items-center justify-center">
              <Heart className="w-6 h-6 text-amber-700" />
            </div>
            <h3 className="text-lg font-bold text-[#18181B]">Cold-Pressed Oils & Whole Grains</h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              We never use reused commercial palm oils or heavy hydrogenated fats. We cook in mustard, groundnut, and sesame cold-pressed oils.
            </p>
          </div>

          <div className="p-8 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#25D366] flex items-center justify-center">
              <Leaf className="w-6 h-6 text-emerald-700" />
            </div>
            <h3 className="text-lg font-bold text-[#18181B]">Sugarcane Bagasse Trays</h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Every hot meal is packed in 100% compostable sugarcane agro-waste packaging. Microwave-safe, zero plastic and zero BPA.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
