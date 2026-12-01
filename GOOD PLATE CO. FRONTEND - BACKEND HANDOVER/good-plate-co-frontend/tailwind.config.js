/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          red: '#d90416',       // Core brand crimson red
          'red-dark': '#b00312',
          'red-light': '#fee2e2',
          gold: '#ffb800',      // Warm golden turmeric/amber
          'gold-dark': '#e0a300',
          'gold-light': '#fff8e6',
          orange: '#ff6b00',    // Spice orange
          orangeSoft: '#F4A261', // Primary soft warm orange
          terracotta: '#C96A32', // Muted terracotta for readable text & icon accents
          peach: '#FCE8D5',     // Soft peach highlight / selected state
          peachIvory: '#FFF5EB', // Warm peach-ivory surface
          cream: '#f5e6d3',     // Sand cream background
          ivory: '#fff9f0',     // Light background
          sand: '#e8d6bd',      // Warm border tone
          green: '#25d366',     // Fresh veg green
          'green-dark': '#15803d',
          'green-light': '#dcf8c6',
          charcoal: '#18181b',  // Premium dark text / cards
          surface: '#ffffff',
          muted: '#71717a'
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        body: ['"DM Sans"', '"Plus Jakarta Sans"', 'sans-serif']
      },
      boxShadow: {
        'brand': '0 12px 35px -5px rgba(201, 106, 50, 0.22)',
        'gold': '0 12px 35px -5px rgba(255, 184, 0, 0.22)',
        'soft': '0 6px 24px -2px rgba(24, 24, 27, 0.05)',
        'card': '0 4px 20px -2px rgba(24, 24, 27, 0.07)',
        'luxury': '0 20px 45px -10px rgba(24, 24, 27, 0.12)',
        'inner-glow': 'inset 0 2px 4px 0 rgba(255, 255, 255, 0.8)'
      }
    },
  },
  plugins: [],
}
