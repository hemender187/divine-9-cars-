import type { Config } from 'tailwindcss';

// Tokens mirror the "THE DIVINE 9 CARS" design system (tokens.json).
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#22346F', 2: '#34498A' },
        silver: { DEFAULT: '#C9CED6', soft: '#E8EBF4' },
        // “gold” is kept as the accent token name; it now maps to the logo's silver and royal blue.
        gold: { DEFAULT: '#C9CED6', ink: '#3F5AB0', soft: '#E8EBF4' },
        surface: { DEFAULT: '#F4F6FB', raised: '#FFFFFF', sunken: '#ECEFF6' },
        line: { DEFAULT: '#E2E6F1', strong: '#C7CEE0' },
        ink: { DEFAULT: '#1C2340', muted: '#596079' },
        link: '#3F5AB0',
        success: { DEFAULT: '#1F7A4D', soft: '#E3F4EA' },
        warning: { DEFAULT: '#9A5B00', soft: '#FDF1DC' },
        danger: { DEFAULT: '#B42318', soft: '#FDECEA' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: { card: '20px' },
      boxShadow: {
        card: '0 1px 2px #22346F0F, 0 1px 3px #22346F14',
        'card-hover': '0 4px 12px #22346F14, 0 12px 32px -8px #22346F29',
        pop: '0 24px 48px -12px #22346F3D',
        focus: '0 0 0 2px #FFFFFF, 0 0 0 4px #3F5AB0',
      },
      maxWidth: { content: '1240px' },
    },
  },
  plugins: [],
} satisfies Config;
