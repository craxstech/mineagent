/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('nativewind/preset')],
  content: ['./src/**/*.{js,jsx,ts,tsx}', './app/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: '#101418',
        surface: {
          lowest: '#0b0e13',
          low: '#191c21',
          DEFAULT: '#1d2025',
          high: '#272a2f',
          highest: '#32353a',
        },
        primary: '#cabeff',
        'primary-container': '#947dff',
        secondary: '#47fce1',
        tertiary: '#4be177',
        error: '#ffb4ab',
        on: {
          surface: '#e1e2e9',
          muted: '#c9c4d8',
        },
        outline: '#938ea1',
        'outline-variant': '#484555',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans'],
        mono: ['JetBrains Mono'],
      },
      borderRadius: {
        card: '12px',
      },
    },
  },
  plugins: [],
};
