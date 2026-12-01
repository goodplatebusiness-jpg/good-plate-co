import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ArrowDown, Activity,
  Check, ShieldCheck, Heart, Sparkles, Clock, Utensils,
  Compass, UserCheck, BarChart3, Zap, Scale
} from 'lucide-react';

export default function LandingPage() {
  const scrollToAbout = (e) => {
    e.preventDefault();
    const el = document.getElementById('philosophy');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] selection:bg-[#FCE8D5] selection:text-[#18181B]">

      {/* =========================================================================
          SECTION 1: HERO — BREATHTAKING, CLEAN & ELEGANT FIRST IMPRESSION
          ========================================================================= */}
      <section className="relative pt-10 pb-16 sm:pt-16 sm:pb-24 overflow-hidden hero-ambient-mesh border-b border-[#E8D6BD]/60">

        {/* Subtle Ambient Radiance */}
        <div className="absolute top-0 right-0 -mr-28 -mt-28 w-[580px] h-[580px] rounded-full bg-gradient-to-br from-[#FFB800]/15 via-[#FF6B00]/8 to-transparent blur-3xl pointer-events-none -z-10" />
        <div className="absolute bottom-0 left-0 -ml-28 -mb-28 w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-emerald-500/10 via-[#FFB800]/8 to-transparent blur-3xl pointer-events-none -z-10" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">

            {/* Left Content Column — Balanced Typography & Strong Visual Rhythm */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left animate-page-enter">

              {/* Premium Eyebrow Badge */}
              <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white border border-[#E8D6BD] shadow-soft mx-auto lg:mx-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#25D366] animate-pulse shrink-0" />
                <span className="text-xs font-bold text-[#18181B] tracking-wider uppercase">
                  Everyday Wellness • Science-Informed Nourishment
                </span>
              </div>

              {/* Exact Tagline in Editorial Serif Typography */}
              <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-[#18181B] font-display leading-[1.08]">
                Your Body Is Unique.{' '}
                <span className="text-[#C96A32] block mt-1.5 font-display italic font-semibold">
                  Your Nutrition Should Be Too.
                </span>
              </h1>

              {/* Clear, Engaging Supporting Copy */}
              <p className="text-base sm:text-lg text-zinc-700 leading-relaxed max-w-xl mx-auto lg:mx-0 font-normal">
                Healthy eating isn't about eating less. It's about eating right, feeling good and giving your body what it truly needs
              </p>

              {/* Primary Call to Action & Secondary Link */}
              <div className="pt-1 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
                <Link
                  to="/assessment"
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] font-bold text-sm shadow-brand hover:shadow-xl transition-all duration-200 flex items-center justify-center gap-2.5 group cursor-pointer btn-press"
                >
                  <Activity className="w-4 h-4" />
                  <span>Discover Your Nutrition Profile</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>

                <a
                  href="#philosophy"
                  onClick={scrollToAbout}
                  className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-white hover:bg-zinc-50 border border-[#E8D6BD] text-zinc-800 font-bold text-sm shadow-soft transition-all duration-200 flex items-center justify-center gap-2 group btn-press cursor-pointer"
                >
                  <span>Explore Our Philosophy</span>
                  <ArrowDown className="w-4 h-4 text-zinc-400 transition-transform group-hover:translate-y-0.5" />
                </a>
              </div>

              {/* Scientific Trust Points — Clean Horizontal Glass Chips */}
              <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-2 text-xs text-zinc-700 font-medium">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-[#E8D6BD] shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#25D366]" />
                  Mifflin-St Jeor Engine
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-[#E8D6BD] shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FFB800]" />
                  Calibrated Daily Energy & Protein
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-[#E8D6BD] shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F4A261]" />
                  Honours Food Cultures
                </span>
              </div>

            </div>

            {/* Right Column: Premium Curated Food Photography */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-lg">

                {/* Main Hero Food Visual Card */}
                <div className="relative rounded-[2.5rem] overflow-hidden border-2 border-[#E8D6BD] shadow-luxury bg-white group card-hover-lift">
                  <img
                    src="/images/first_photo.jpeg"
                    alt="Fresh variety of balanced whole-food plates prepared for everyday nourishment"
                    fetchpriority="high"
                    decoding="async"
                    className="w-full h-[360px] sm:h-[460px] lg:h-[500px] object-cover object-center transition-transform duration-700 group-hover:scale-105"
                  />

                  {/* Subtle Gradient for Photography Depth */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20 pointer-events-none" />

                  {/* Top Floating Category Pill */}
                  <div className="absolute top-5 left-5">
                    <span className="px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md text-[#18181B] text-xs font-bold tracking-wide shadow-md border border-white/60">
                      Personalised Whole Foods
                    </span>
                  </div>

                  {/* Bottom Elegant Glass Caption Card */}
                  <div className="absolute bottom-5 left-5 right-5 p-4 rounded-2xl bg-black/65 backdrop-blur-md border border-white/20 text-white shadow-xl flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-[#FFB800] uppercase tracking-wider block">
                        Individual Calibration
                      </span>
                      <p className="text-sm font-medium text-white/95 leading-snug">
                        Real meals tailored to your metabolic baseline
                      </p>
                    </div>
                    <Sparkles className="w-5 h-5 text-[#FFB800] shrink-0 ml-3" />
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>
      </section>


      {/* =========================================================================
          SECTION 2: EDITORIAL ASYMMETRICAL STORYTELLING
          Rich homestyle nutrition imagery paired with clear philosophy
          ========================================================================= */}
      <section id="philosophy" className="scroll-mt-32 py-20 sm:py-28 bg-white border-b border-[#E8D6BD]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">

            {/* Visual Column: Aesthetic Homestyle Meal */}
            <div className="lg:col-span-5 order-2 lg:order-1">
              <div className="relative rounded-[2.5rem] overflow-hidden border-2 border-[#E8D6BD] shadow-luxury group card-hover-lift">
                <img
                  src="/images/what_is_good_plate.jpeg"
                  alt="Traditional brass thali with paneer curry, tadka dal, fresh kachumber salad, raita, and whole wheat rotis on dark slate"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-[380px] sm:h-[500px] lg:h-[560px] object-cover object-center transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20 pointer-events-none" />

                {/* Crisp, High-Contrast Frosted Glass Caption */}
                <div className="absolute bottom-5 left-5 right-5 p-4 rounded-2xl bg-black/75 backdrop-blur-md border border-white/20 text-white shadow-xl">
                  <span className="text-[11px] font-bold tracking-widest uppercase text-amber-300 block mb-1">
                    Cultural Palate & Everyday Health
                  </span>
                  <h4 className="text-base sm:text-lg font-bold font-display text-white leading-snug">
                    Authentic homestyle nourishment, never generic diet food.
                  </h4>
                </div>
              </div>
            </div>

            {/* Narrative Column: Breathing room, concise thoughts */}
            <div className="lg:col-span-7 order-1 lg:order-2 space-y-6">

              <div className="space-y-3">
                <span className="text-xs font-bold text-[#C96A32] uppercase tracking-widest block">
                  The Philosophy
                </span>
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#18181B] font-display tracking-tight leading-tight">
                  What is GOOD PLATE CO.?
                </h2>
                <p className="text-base sm:text-lg text-zinc-600 leading-relaxed font-normal">
                  Nutrition is not one-size-fits-all. Every person has different body measurements, wellness intentions, daily movement patterns, and cultural tastes. GOOD PLATE CO. replaces generic diet rules with personalized nutritional clarity. Serving individuals across Thane and Mulund, we begin with a personalised nutrition assessment covering BMI, BMR, TDEE, and daily calorie and protein guidance.
                </p>
              </div>

              {/* 4 Thoughtful Conceptual Rows */}
              <div className="space-y-3 pt-1">
                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 shadow-xs hover:border-[#F4A261]/60 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-[#FCE8D5] text-[#C96A32] flex items-center justify-center font-bold text-sm shrink-0 mt-0.5 border border-[#F4A261]/40">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="text-base font-bold text-[#18181B] font-display">
                      Understand First, Prescribe Never
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                      We evaluate your biological baseline, including your height, weight, age, and workday schedule, before designing any routine.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 shadow-xs hover:border-[#FFB800]/50 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-sm shrink-0 mt-0.5 border border-amber-200">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="text-base font-bold text-[#18181B] font-display">
                      Science-Informed Metabolic Clarity
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                      Recognized Mifflin-St Jeor equations estimate your resting BMR and total daily energy expenditure (TDEE) with scientific precision.
                    </p>
                  </div>
                </div>

                {/* Point 3 (New): A New Experience in Every Meal */}
                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 shadow-xs hover:border-[#F4A261]/60 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-[#FCE8D5] text-[#C96A32] flex items-center justify-center font-bold text-sm shrink-0 mt-0.5 border border-[#F4A261]/40">
                    <Utensils className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="text-base font-bold text-[#18181B] font-display">
                      A New Experience in Every Meal
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                      Every day deserves something worth looking forward to. Your <strong className="text-zinc-900 font-semibold">personalised</strong> meal plan brings together thoughtfully prepared food, <strong className="text-zinc-900 font-semibold">freshness</strong>, <strong className="text-zinc-900 font-semibold">quality</strong> and flavours inspired by kitchens across India and beyond. With <strong className="text-[#C96A32] font-semibold">120 varied meals across 30 days</strong>, every plate brings something new to your table.
                    </p>
                  </div>
                </div>

                {/* Point 4 (Moved from 3): A Sustainable Daily Eating Habit */}
                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD]/80 shadow-xs hover:border-emerald-300 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm shrink-0 mt-0.5 border border-emerald-200">
                    <Heart className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="text-base font-bold text-[#18181B] font-display">
                      A Sustainable Daily Eating Habit
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                      Translating nutrition science into delicious everyday meals that respect your cultural palate, dietary preferences, and life tempo.
                    </p>
                  </div>
                </div>
              </div>

            </div>

          </div>

        </div>
      </section>


      {/* =========================================================================
          SECTION 3: THE 80/20 PHILOSOPHY — A BETTER BALANCE BEGINS ON YOUR PLATE
          ========================================================================= */}
      <section className="relative py-20 sm:py-28 overflow-hidden bg-[#18181B] text-white">

        {/* Full-bleed textured food background with dark editorial overlay */}
        <div className="absolute inset-0 -z-10">
          <img
            src="/images/food_fresh_ingredients.jpg"
            alt="Wholesome fresh culinary ingredients and natural textures"
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover opacity-20 filter saturate-50"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#18181B] via-[#18181B]/90 to-[#18181B]" />
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6 relative z-10">

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[#F4A261] text-xs font-bold uppercase tracking-widest">
            <Sparkles className="w-3.5 h-3.5" />
            <span>The 80/20 Philosophy</span>
          </div>

          <h2 className="text-3xl sm:text-5xl md:text-6xl font-extrabold text-white font-display tracking-tight leading-tight">
            Your Fitness Journey Needs More Than Just a Workout.
          </h2>

          <div className="space-y-4 max-w-2xl mx-auto">
            <p className="text-base sm:text-lg text-zinc-100 leading-relaxed font-normal">
              When it comes to living a healthier life, we often hear about the importance of balancing nutrition and fitness. Think of it this way: 80% of your journey comes from nutrition, while the remaining 20% comes from physical activity and fitness.
            </p>

            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              Most of us understand the importance of exercise. We join gyms, go for walks and try different workouts. But how often do we give the same attention to what we eat every day?
            </p>

            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              At GOOD PLATE CO., we believe that your nutrition deserves that attention. We are here to help you take care of the 80% by making balanced, nourishing and personalised food choices a natural part of your everyday life.
            </p>

            <p className="text-sm sm:text-base text-zinc-200 leading-relaxed font-medium">
              Because working out is one part of the journey, but nourishing your body is just as important.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs text-zinc-300 font-medium">
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 border border-white/15 backdrop-blur-sm">
              <span className="w-2 h-2 rounded-full bg-[#F4A261]" />
              <strong className="text-white">Thoughtful Everyday Nourishment</strong>
            </span>
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 border border-white/15 backdrop-blur-sm">
              <span className="w-2 h-2 rounded-full bg-[#25D366]" />
              <strong className="text-white">Purposeful Movement & Balance</strong>
            </span>
          </div>
        </div>
      </section>


      {/* =========================================================================
          SECTION 4: ASYMMETRICAL COMPARISON — WHY PERSONALISED NUTRITION WORKS
          Visual side-by-side contrasting generic fads with mindful calibration
          ========================================================================= */}
      <section id="why-us" className="scroll-mt-32 py-20 sm:py-28 bg-[#FFF9F0] border-b border-[#E8D6BD]/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

          <div className="text-center space-y-3 max-w-2xl mx-auto">
            <span className="text-xs font-bold text-[#C96A32] uppercase tracking-widest block">
              The Contrast
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#18181B] font-display tracking-tight">
              Why GOOD PLATE?
            </h2>
            <p className="text-base text-zinc-600 leading-relaxed">
              Why personalised nutrition works when generic internet diets and fads inevitably fail.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">

            {/* Generic Diets */}
            <div className="p-8 sm:p-10 rounded-[2rem] bg-white border border-[#E8D6BD] space-y-6 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 text-zinc-600 text-xs font-bold uppercase tracking-wider">
                  <span>The Outdated Way</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-[#18181B] font-display">
                  Generic Diets That Don&apos;t Understand You
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Every person has a different body, lifestyle and relationship with food. Yet, many diets follow the same rules for everyone. They ask you to eat less, follow strict routines and give up the foods you love, without understanding your daily needs, work schedule or food preferences.
                </p>
                <ul className="space-y-3 text-sm text-zinc-600 pt-1 font-medium">
                  <li className="flex items-start gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-[#C96A32]/60 shrink-0 mt-2" />
                    <span>Strict diets that leave you feeling hungry, tired and low on energy.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-[#C96A32]/60 shrink-0 mt-2" />
                    <span>Food plans that don&apos;t consider your daily routine, activity levels or body&apos;s needs.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-[#C96A32]/60 shrink-0 mt-2" />
                    <span>Asking you to avoid your favourite foods and traditional meals, making healthy eating feel like a sacrifice.</span>
                  </li>
                </ul>
              </div>
              <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider block pt-4 border-t border-zinc-100 leading-relaxed">
                One-Size-Fits-All. Full of Restrictions. Hard to Maintain.
              </span>
            </div>

            {/* GOOD PLATE Personalised Approach */}
            <div className="p-8 sm:p-10 rounded-[2rem] bg-white border-2 border-[#F4A261]/60 shadow-luxury space-y-6 flex flex-col justify-between card-hover-lift">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FCE8D5] text-[#C96A32] border border-[#F4A261]/40 text-xs font-bold uppercase tracking-wider">
                  <span>The GOOD PLATE Approach</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-[#18181B] font-display">
                  Nutrition That Understands You
                </h3>
                <p className="text-sm text-zinc-700 leading-relaxed">
                  We believe healthy eating should fit into your life, not turn your life upside down. Your nutrition should be based on your body, personal goals, daily routine and the foods you genuinely enjoy. We help you make better food choices without making you feel restricted or disconnected from your favourite meals.
                </p>
                <ul className="space-y-3 text-sm text-zinc-700 pt-1 font-medium">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
                    <span>Balanced food portions planned according to your body&apos;s needs and personal goals.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
                    <span>Protein and nutrition choices suited to your body weight, daily activity and fitness routine.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
                    <span>Meals that respect your food preferences, cultural background and everyday schedule.</span>
                  </li>
                </ul>
                <p className="text-sm text-zinc-700 leading-relaxed pt-1">
                  Our aim is to make healthy eating simple, enjoyable and realistic, so you can build better habits and continue them in the long run.
                </p>
              </div>
              <span className="text-xs font-bold text-[#C96A32] uppercase tracking-wider block pt-4 border-t border-[#E8D6BD]/50 leading-relaxed">
                Made for You. Rooted in Your Lifestyle. Easy to Maintain.
              </span>
            </div>

          </div>

          {/* Cultural Difference Point inside Contrast Section */}
          <div className="p-8 sm:p-10 rounded-[2rem] bg-[#FFF5EB] border border-[#F4A261]/40 shadow-soft space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FCE8D5] text-[#C96A32] border border-[#F4A261]/40 text-xs font-bold uppercase tracking-wider">
              <Compass className="w-3.5 h-3.5" />
              <span>Cultural Respect</span>
            </div>
            <h3 className="text-2xl sm:text-3xl font-bold text-[#18181B] font-display tracking-tight">
              Your Food. Your Roots. Your Comfort.
            </h3>
            <div className="space-y-3 text-sm sm:text-base text-zinc-700 leading-relaxed max-w-4xl">
              <p>
                We don&apos;t believe eating healthy should mean leaving these flavours behind. Your nutrition should respect your food habits, your culture and the meals you enjoy. It&apos;s about making familiar food choices more balanced, not replacing everything you love.
              </p>
            </div>
          </div>

        </div>
      </section>


      {/* =========================================================================
          SECTION 5: THE 3-STAGE PATHWAY
          ========================================================================= */}
      <section id="how-it-works" className="scroll-mt-32 py-20 sm:py-28 bg-white border-b border-[#E8D6BD]/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">

          <div className="text-center space-y-3 max-w-2xl mx-auto">
            <span className="text-xs font-bold text-[#C96A32] uppercase tracking-widest block">
              The Journey
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#18181B] font-display tracking-tight">
              Your Journey Starts Here
            </h2>
            <p className="text-base text-zinc-600 leading-relaxed">
              Three clear, thoughtful steps towards an organised everyday routine.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">

            {/* Step 1 */}
            <div className="p-8 rounded-[2rem] bg-[#FFF9F0] border border-[#E8D6BD] shadow-soft space-y-5 card-hover-lift flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#F4A261] text-[#18181B] flex items-center justify-center font-extrabold text-sm font-display shadow-sm">
                    01
                  </div>
                  <span className="text-xs font-bold text-zinc-500 bg-white border border-[#E8D6BD] px-3 py-1 rounded-full">
                    2 Minutes
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#18181B] font-display">
                  Tell Us About Yourself
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Complete our quick personal assessment with your body measurements, workday activity routine, and dietary preferences.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E8D6BD]/60 flex items-center gap-2 text-xs font-semibold text-zinc-600">
                <Check className="w-3.5 h-3.5 text-[#25D366]" />
                <span>Realistic, sustainable pace</span>
              </div>
            </div>

            {/* Step 2 */}
            <div className="p-8 rounded-[2rem] bg-[#FFF9F0] border border-[#E8D6BD] shadow-soft space-y-5 card-hover-lift flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFB800] text-black flex items-center justify-center font-extrabold text-sm font-display shadow-sm">
                    02
                  </div>
                  <span className="text-xs font-bold text-zinc-500 bg-white border border-[#E8D6BD] px-3 py-1 rounded-full">
                    Instant Analysis
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#18181B] font-display">
                  Understand Your Profile
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Immediately explore your dynamic Personal Nutrition Profile with calculated BMI, BMR, TDEE, calories, and protein requirements.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E8D6BD]/60 flex items-center gap-2 text-xs font-semibold text-zinc-600">
                <Check className="w-3.5 h-3.5 text-[#25D366]" />
                <span>Science-backed metabolic clarity</span>
              </div>
            </div>

            {/* Step 3 */}
            <div className="p-8 rounded-[2rem] bg-[#FFF9F0] border border-[#E8D6BD] shadow-soft space-y-5 card-hover-lift flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#25D366] text-white flex items-center justify-center font-extrabold text-sm font-display shadow-sm">
                    03
                  </div>
                  <span className="text-xs font-bold text-zinc-500 bg-white border border-[#E8D6BD] px-3 py-1 rounded-full">
                    Your Choice
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#18181B] font-display">
                  Explore the Next Step
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Decide whether you wish to partner with GOOD PLATE to translate your numbers into a structured, mindful daily meal experience.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E8D6BD]/60 flex items-center gap-2 text-xs font-semibold text-zinc-600">
                <Check className="w-3.5 h-3.5 text-[#25D366]" />
                <span>No pressure • WhatsApp chat</span>
              </div>
            </div>

          </div>

          {/* Centered CTA */}
          <div className="text-center pt-2">
            <Link
              to="/assessment"
              className="inline-flex items-center gap-2.5 px-9 py-4 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] text-sm font-bold shadow-brand hover:shadow-xl transition-all cursor-pointer group btn-press"
            >
              <span>Begin Your Personal Assessment</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

        </div>
      </section>


      {/* =========================================================================
          SECTION 6: FINAL INVITATION CTA
          ========================================================================= */}
      <section className="py-20 sm:py-28 bg-[#18181B] text-white relative overflow-hidden">

        {/* Glows */}
        <div className="absolute top-0 right-1/4 w-96 h-96 rounded-full bg-[#F4A261]/15 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-96 h-96 rounded-full bg-[#FFB800]/12 blur-3xl pointer-events-none" />

        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6 relative z-10">

          <span className="text-xs font-bold text-[#F4A261] tracking-widest uppercase block">
            Begin With Scientific Clarity
          </span>

          <h2 className="text-3xl sm:text-5xl font-extrabold text-white font-display tracking-tight leading-tight">
            Better Nutrition Starts With Understanding Your Body.
          </h2>

          <p className="text-base sm:text-lg text-zinc-300 max-w-lg mx-auto leading-relaxed">
            Take two minutes to share your routine and discover what your body truly needs every single day.
          </p>

          <div className="pt-2">
            <Link
              to="/assessment"
              className="inline-flex items-center gap-2.5 px-9 py-4 rounded-2xl bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] font-bold text-sm shadow-brand hover:shadow-2xl transition-all duration-200 group cursor-pointer btn-press"
            >
              <span>Discover Your Nutrition Profile</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <p className="text-xs text-zinc-400 pt-1">
            Educational assessment • No payment required • Private and secure
          </p>

        </div>
      </section>

    </div>
  );
}