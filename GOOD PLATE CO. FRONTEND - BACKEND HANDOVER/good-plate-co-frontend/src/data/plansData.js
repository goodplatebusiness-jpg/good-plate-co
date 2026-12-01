// Configurable Subscription Plans Data
// Note: All prices are provisional DEMO prices in Indian Rupees (INR) and easily editable.

export const SUBSCRIPTION_PLANS = [
  {
    id: "trial-dabba",
    name: "Trial Dabba",
    badge: "First Taste",
    badgeColor: "bg-amber-100 text-amber-800 border-amber-300",
    tagline: "Experience the freshness before you subscribe. Zero commitment.",
    price: 449, // Provisional demo price
    originalPrice: 599,
    durationDays: 3,
    durationLabel: "3 Days Trial",
    perMealPrice: 150,
    isProvisionalPricing: true,
    popular: false,
    mealSlotsAllowed: ["lunch", "dinner"],
    defaultMealSlots: ["lunch"],
    features: [
      "Choice of Lunch OR Dinner daily",
      "Delivered fresh in 100% bagasse eco-box",
      "No long-term commitment required",
      "Access to full 30-day non-repeating menu",
      "Pause or reschedule anytime with 8 PM cutoff",
      "WhatsApp live dispatch alerts"
    ],
    recommendedFor: "Newcomers looking to test food taste, packaging, and on-time delivery.",
    deliverySlots: ["Lunch (11:30 AM - 1:00 PM)", "Dinner (7:00 PM - 8:30 PM)"]
  },
  {
    id: "weekly-fresh",
    name: "Weekly Fresh",
    badge: "Most Popular",
    badgeColor: "bg-red-100 text-[#D90416] border-red-300",
    tagline: "7 days of balanced nutrition, zero kitchen stress, and delicious daily variety.",
    price: 1399, // Provisional demo price
    originalPrice: 1699,
    durationDays: 7,
    durationLabel: "7 Days (Mon - Sun)",
    perMealPrice: 199,
    isProvisionalPricing: true,
    popular: true,
    mealSlotsAllowed: ["breakfast", "lunch", "snack", "dinner"],
    defaultMealSlots: ["lunch"],
    features: [
      "1 or 2 Meals per day flexible selection",
      "100% Non-repeating chef curated dishes",
      "High-protein vegetarian option included",
      "Free meal pause/skip before cut-off time",
      "Address swap between Home & Office",
      "Priority customer WhatsApp concierge",
      "Zero plastic: 100% compostable packaging"
    ],
    recommendedFor: "Working professionals and couples seeking consistent wholesome weekday meals.",
    deliverySlots: ["Breakfast (7:00 AM - 8:30 AM)", "Lunch (11:30 AM - 1:00 PM)", "Dinner (7:00 PM - 8:30 PM)"]
  },
  {
    id: "monthly-ghar",
    name: "Monthly Ghar",
    badge: "Best Value",
    badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-300",
    tagline: "Like home-cooked food delivered every single day. Maximum savings.",
    price: 5499, // Provisional demo price
    originalPrice: 6999,
    durationDays: 26, // 26 working days or 30 days
    durationLabel: "26 Days (Mon - Sat)",
    perMealPrice: 183,
    isProvisionalPricing: true,
    popular: false,
    mealSlotsAllowed: ["breakfast", "lunch", "snack", "dinner"],
    defaultMealSlots: ["lunch", "dinner"],
    features: [
      "Full monthly cycle with zero menu repetition",
      "Free Sunday Detox Bowl with every week",
      "Up to 5 flexible meal pause credits",
      "Dedicated relationship manager & nutritionist tips",
      "Customizable spice and oil preference",
      "Free doorstep delivery included",
      "Priority kitchen slot & guaranteed 12:30 PM drop"
    ],
    recommendedFor: "Subscribers wanting effortless daily ghar-ka-khana with maximum health and savings.",
    deliverySlots: ["Breakfast (7:00 AM - 8:30 AM)", "Lunch (11:30 AM - 1:00 PM)", "Snack (4:00 PM - 5:00 PM)", "Dinner (7:00 PM - 8:30 PM)"]
  },
  {
    id: "executive-wellness",
    name: "Executive Wellness",
    badge: "High Protein",
    badgeColor: "bg-purple-100 text-purple-800 border-purple-300",
    tagline: "Tailored for fitness enthusiasts with up to 35g-40g plant protein per meal.",
    price: 11999, // Provisional demo price
    originalPrice: 14499,
    durationDays: 30,
    durationLabel: "30 Days Full Cycle",
    perMealPrice: 200,
    isProvisionalPricing: true,
    popular: false,
    mealSlotsAllowed: ["breakfast", "lunch", "snack", "dinner"],
    defaultMealSlots: ["breakfast", "lunch", "snack", "dinner"],
    features: [
      "All 4 Daily Meals: Breakfast, Lunch, Snack & Dinner",
      "Guaranteed 35g - 40g vegetarian protein per main meal",
      "Organic paneer, firm tofu, sattu, millets & sprouts",
      "Dietitian consultation & customized calorie intake",
      "Unlimited meal pauses & weekend address rerouting",
      "Premium glass / bagasse insulated delivery kit",
      "Complete macro breakdown cards with every meal"
    ],
    recommendedFor: "Athletes, gym-goers, and executives with high daily protein and energy goals.",
    deliverySlots: ["Breakfast (7:00 AM - 8:30 AM)", "Lunch (11:30 AM - 1:00 PM)", "Snack (4:00 PM - 5:00 PM)", "Dinner (7:00 PM - 8:30 PM)"]
  }
];

export const MEAL_CATEGORIES = [
  { id: "breakfast", name: "Breakfast", time: "7:00 AM - 8:30 AM", cutoff: "8:00 PM (Previous Day)", icon: "Coffee" },
  { id: "lunch", name: "Lunch", time: "11:30 AM - 1:00 PM", cutoff: "8:00 PM (Previous Day)", icon: "Sun" },
  { id: "snack", name: "Evening Snack", time: "4:00 PM - 5:00 PM", cutoff: "2:00 PM (Same Day)", icon: "Cookie" },
  { id: "dinner", name: "Dinner", time: "7:00 PM - 8:30 PM", cutoff: "2:00 PM (Same Day)", icon: "Moon" }
];

export const DEFAULT_CUTOFF_SETTINGS = {
  lunchCutoffTime: "08:00 PM",
  lunchCutoffRelation: "Previous Day",
  dinnerCutoffTime: "02:00 PM",
  dinnerCutoffRelation: "Same Day",
  maxPausesPerMonth: 6,
  addressChangeLeadHours: 3
};
