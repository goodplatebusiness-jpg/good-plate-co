# GOOD PLATE CO. – Frontend Application
### Backend Integration & Handover Documentation

Welcome to the frontend project for **GOOD PLATE CO.** This is a production-ready Single Page Application (SPA) built with React 18, Vite, and Tailwind CSS.

---

## 1. Quick Start

### Prerequisites
- **Node.js**: v18.0.0 or higher (v20+ recommended)
- **Package Manager**: npm (v9+), yarn, or pnpm

### Installation
`ash
# Install dependencies
npm install

# Start local development server
npm run dev
`
The application will run locally at http://localhost:5173/.

### Production Build
`ash
# Compile and bundle for production
npm run build

# Preview production build locally
npm run preview
`

---

## 2. Project Architecture

`
good-plate-co-frontend/
├── public/                     # Static public assets (images, logos, textures)
│   ├── images/                 # High-resolution food & editorial imagery
│   │   └── candidates/         # Additional curated media
│   ├── textures/               # Form background plaster textures
│   └── logo.png                # Circular GOOD PLATE CO. brand artwork
├── src/
│   ├── assets/                 # Packaged assets
│   ├── components/             # Reusable global UI components
│   │   ├── Navbar.jsx          # Centered brand navigation with responsive drawer
│   │   ├── Footer.jsx          # Comprehensive footer with brand information
│   │   ├── ProtectedRoute.jsx  # Route guard for role-based portal access
│   │   └── ScrollToTop.jsx     # Route change scroll position reset
│   ├── context/
│   │   └── AppContext.jsx      # Global state (auth, orders, cart, customer profile)
│   ├── data/
│   │   ├── menuData.js         # 30-day homestyle rotating menu dataset (120 meals)
│   │   ├── mockData.js         # Portal demo accounts (Customer, Kitchen, Delivery, Admin)
│   │   └── plansData.js        # Subscription tier definitions and pricing models
│   ├── layouts/                # Portal shell layouts
│   │   ├── AdminLayout.jsx     # Management console layout
│   │   ├── CustomerLayout.jsx  # Customer self-service dashboard layout
│   │   ├── DeliveryLayout.jsx  # Dispatch & courier interface layout
│   │   └── KitchenLayout.jsx   # Production & kitchen prep interface layout
│   ├── pages/                  # Route views
│   │   ├── LandingPage.jsx     # Brand homepage (Philosophy, Contrast, Features)
│   │   ├── InterestFormPage.jsx# 3-step customer assessment (BMR, Physical Activities, Food Story)
│   │   ├── NutritionProfilePage.jsx # Biometric dossier & transparent calorie calculations
│   │   ├── ConfirmationPage.jsx# Post-assessment registration & WhatsApp connection overview
│   │   ├── SubscriptionPlansPage.jsx # Meal plans, pricing & frequency selection
│   │   ├── MenuPage.jsx        # Interactive 30-day meal explorer
│   │   ├── CheckoutPage.jsx    # Order finalization and payment flow
│   │   ├── LoginPage.jsx       # Universal portal authentication
│   │   ├── RegisterPage.jsx    # New account registration
│   │   ├── admin/              # Admin subpages (Overview, Orders, Menu, Kitchen, Delivery)
│   │   ├── customer/           # Customer subpages (Dashboard, Orders, Profile, Support)
│   │   ├── delivery/           # Delivery subpages (Today, Status, History)
│   │   ├── kitchen/            # Kitchen subpages (Meals, Status, Inventory)
│   │   └── subscribe/          # 3-step subscription wizard (Meals, Address, Review)
│   ├── utils/
│   │   └── nutritionCalculations.js # Mifflin-St Jeor BMR, TDEE & macro formulas
│   ├── App.jsx                 # Client-side router configuration (React Router v6)
│   ├── index.css               # Tailwind CSS base and custom utility classes
│   └── main.jsx                # React DOM entry point
├── .env.example                # Sample environment variable template
├── .gitignore                  # Git ignore rules
├── index.html                  # HTML entry point with web fonts & preloader
├── package.json                # Project dependencies and npm scripts
├── postcss.config.js           # PostCSS configuration
├── tailwind.config.js          # Tailwind CSS theme extensions & brand colors
└── vite.config.js              # Vite build configuration
`

---

## 3. Key Backend Integration Touchpoints

### A. Assessment Submission & Nutrition Profiling
- **Component**: src/pages/InterestFormPage.jsx
- **Current Behavior**: Collects biometric baseline (Age, Gender/Metabolic Sex, Height, Weight, Locality), Nutrition Goals, Physical Activities, and Food Story into localStorage under goodplate_current_profile and gpc_interest_submissions.
- **Target Backend API**: POST /api/v1/assessments or POST /api/v1/leads
  - Payload fields:
    - ullName, email, phone
    - dateOfBirth, ge, gender, metabolicSex
    - heightCm, currentWeight, deliveryArea, city
    - 
utritionGoals: Array of strings
    - ctivityLevel, ctivityTimeRange, workoutFrequency
    - physicalActivities: Array of strings (includes custom physicalActivitiesOther when specified)
    - oodPreference ('Vegetarian' | 'Non-Vegetarian')
    - hasAllergies, llergiesDetail
    - specialMealPreferences: Array of strings
    - whatsappConsent: Boolean

### B. User Authentication & Session
- **Context**: src/context/AppContext.jsx
- **Current Behavior**: Simulated JWT / in-memory sessions with mock credentials in src/data/mockData.js.
- **Target Backend API**:
  - POST /api/v1/auth/login
  - POST /api/v1/auth/register
  - GET /api/v1/auth/me

### C. Meal Subscriptions & Checkout Flow
- **Component**: src/pages/CheckoutPage.jsx & src/pages/subscribe/*
- **Target Backend API**:
  - POST /api/v1/subscriptions
  - POST /api/v1/orders
  - POST /api/v1/payments/create-order (Razorpay / Stripe / UPI gateway)

---

## 4. Brand Color Palette (Tailwind)

- **Primary Warm Amber**: #F4A261 (hover #E7924F)
- **Accent Terracotta**: #C96A32
- **Soft Cream Background**: #FFF9F0
- **Light Peach Tint**: #FCE8D5 / #FFF5EB
- **Charcoal Text & Dark Accents**: #18181B
- **Card Borders**: #E8D6BD
