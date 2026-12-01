import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * ScrollToTop component
 * Automatically scrolls to top with smooth motion on every route navigation.
 * Respects prefers-reduced-motion.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    // If the browser supports matchMedia and the user prefers reduced motion, jump directly
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    });
  }, [pathname]);

  return null;
}
