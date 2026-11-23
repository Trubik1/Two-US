/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./client/**/*.{js,ts,jsx,tsx}"
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        rose: {
          50: '#fdf2f6',
          100: '#fbe6ee',
          200: '#f8d0e0',
          300: '#f1abc8',
          400: '#e578a5',
          500: '#d98aab',
          600: '#c4457b',
          700: '#aa3364',
          800: '#8d2d53',
          900: '#752a47',
        },
        surface: {
          soft: '#f8eff3',
          card: '#f4f4f6',
          border: '#f1e2ea',
          dark: '#0d0d0f',
          cardDark: '#17171a',
          softDark: '#241920',
        },
        ink: {
          DEFAULT: '#111113',
          muted: '#6e6e73',
          dark: '#f5f5f7',
          mutedDark: '#8e8e93'
        }
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        'bento': '28px',
        'pill': '9999px',
      },
      boxShadow: {
        'bento': '0 8px 30px rgba(0, 0, 0, 0.04)',
        'bento-hover': '0 14px 40px rgba(196, 69, 123, 0.12)',
        'glow': '0 0 25px rgba(196, 69, 123, 0.35)',
      }
    },
  },
  plugins: [],
}
