import React, { Component, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';

// GOOD PLATE — Personalised Nutrition Customer Journey:
// 1. Home Page (/)
// 2. Personal Details Form (/assessment or /interest)
// 3. Personal Health & Nutrition Analysis (/nutrition-profile)
// 4. Confirmation Page (/confirmation)
import LandingPage from './pages/LandingPage';
import InterestFormPage from './pages/InterestFormPage';
import NutritionProfilePage from './pages/NutritionProfilePage';
import ConfirmationPage from './pages/ConfirmationPage';

// Robust Error Boundary to guarantee no blank screen can ever occur
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("GOOD PLATE ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFF9F0] text-[#18181B] flex items-center justify-center p-6 text-center">
          <div className="max-w-md bg-white p-8 sm:p-10 rounded-3xl border border-[#E8D6BD] shadow-luxury space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-[#FCE8D5] text-[#C96A32] flex items-center justify-center mx-auto text-2xl font-bold font-display">
              !
            </div>
            <h2 className="text-2xl font-bold font-display">Something went wrong</h2>
            <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
              We encountered a temporary display issue. Click below to refresh your GOOD PLATE session.
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false });
                window.location.reload();
              }}
              className="px-6 py-3 bg-[#F4A261] hover:bg-[#E7924F] text-[#18181B] font-bold text-xs rounded-xl shadow-brand transition-all cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ROUTE_META = {
  '/': {
    title: 'GOOD PLATE CO. | Personalised Nutrition & Everyday Wellness',
    description:
      'GOOD PLATE CO. is a personalised nutrition and everyday wellness service. Science-informed assessments, tailored nutritional analysis, and mindful everyday eating.',
    robots: 'index, follow',
    canonicalPath: '/',
  },
  '/assessment': {
    title: 'Personal Nutrition Assessment | GOOD PLATE CO.',
    description:
      'Complete a 3-step personal nutrition assessment to receive your BMI, BMR, TDEE, calorie target, and daily protein guidance.',
    robots: 'noindex, nofollow',
    canonicalPath: '/assessment',
  },
  '/nutrition-profile': {
    title: 'Your Nutrition Profile | GOOD PLATE CO.',
    description: 'Private personalised nutrition analysis and calorie targets.',
    robots: 'noindex, nofollow',
    canonicalPath: '/nutrition-profile',
  },
  '/confirmation': {
    title: 'Assessment Confirmation | GOOD PLATE CO.',
    description: 'Private assessment confirmation summary.',
    robots: 'noindex, nofollow',
    canonicalPath: '/confirmation',
  },
};

function upsertMetaTag(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertPropertyMetaTag(property, content) {
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('property', property);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

// Standard layout wrapper with GOOD PLATE Navbar, Footer, and Smooth Page Transitions
function PublicLayout({ children }) {
  const location = useLocation();

  useEffect(() => {
    const meta = ROUTE_META[location.pathname] || ROUTE_META['/'];
    document.title = meta.title;
    upsertMetaTag('description', meta.description);
    upsertMetaTag('robots', meta.robots);
    upsertPropertyMetaTag('og:title', meta.title);
    upsertPropertyMetaTag('og:description', meta.description);
    upsertMetaTag('twitter:title', meta.title);
    upsertMetaTag('twitter:description', meta.description);

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl && typeof window !== 'undefined') {
      const origin = window.location.origin.startsWith('http')
        ? window.location.origin
        : '';
      const canonicalHref = `${origin}${meta.canonicalPath}`;
      canonicalEl.setAttribute('href', canonicalHref);
      upsertPropertyMetaTag('og:url', canonicalHref);
    }
  }, [location.pathname]);

  return (
    <div className="flex flex-col min-h-screen bg-[#FFF9F0] text-[#18181B]">
      <ScrollToTop />
      <Navbar />
      <main key={location.pathname} className="flex-1 animate-page-enter">
        {children}
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          {/* Stage 1: Public Landing Page */}
          <Route 
            path="/" 
            element={
              <PublicLayout>
                <LandingPage />
              </PublicLayout>
            } 
          />

          {/* Stage 2: Personal Assessment Form */}
          <Route 
            path="/assessment" 
            element={
              <PublicLayout>
                <InterestFormPage />
              </PublicLayout>
            } 
          />
          <Route path="/interest" element={<Navigate to="/assessment" replace />} />

          {/* Stage 3: Personal Health & Nutrition Analysis */}
          <Route 
            path="/nutrition-profile" 
            element={
              <PublicLayout>
                <NutritionProfilePage />
              </PublicLayout>
            } 
          />
          <Route path="/profile" element={<Navigate to="/nutrition-profile" replace />} />
          <Route path="/analysis" element={<Navigate to="/nutrition-profile" replace />} />

          {/* Stage 4: Confirmation Page (If Customer clicks YES) */}
          <Route 
            path="/confirmation" 
            element={
              <PublicLayout>
                <ConfirmationPage />
              </PublicLayout>
            } 
          />
          {/* Backward compatibility for thank you */}
          <Route path="/thank-you" element={<Navigate to="/confirmation" replace />} />

          {/* Strictly Removed Old Subscription Plans from Customer Journey */}
          <Route path="/plans" element={<Navigate to="/" replace />} />
          <Route path="/subscription-plans" element={<Navigate to="/" replace />} />

          {/* Fallback & Legacy Redirects to Home Page */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
