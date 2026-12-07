import type { Config } from 'tailwindcss';

// Token names are kept from the original app: wood = surfaces, brass = accent, parchment = text.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Surfaces (wood) and accent (brass) are CSS variables so players can change them; see lib/theme.ts.
      colors: {
        wood: { 950: 'rgb(var(--s950) / <alpha-value>)', 900: 'rgb(var(--s900) / <alpha-value>)', 850: 'rgb(var(--s850) / <alpha-value>)', 800: 'rgb(var(--s800) / <alpha-value>)', 700: 'rgb(var(--s700) / <alpha-value>)', 600: 'rgb(var(--s600) / <alpha-value>)' },
        brass: { 100: 'rgb(var(--a100) / <alpha-value>)', 200: 'rgb(var(--a200) / <alpha-value>)', 300: 'rgb(var(--a300) / <alpha-value>)', 400: 'rgb(var(--a400) / <alpha-value>)', 500: 'rgb(var(--a500) / <alpha-value>)', 600: 'rgb(var(--a600) / <alpha-value>)', 700: 'rgb(var(--a700) / <alpha-value>)' },
        parchment: { 50: '#fffaf2', 100: '#f4ede2', 200: '#e4dacb', 300: '#ccc0b0', 400: '#ada193', 500: '#8f8377', 600: '#6e645b' },
        // 'success' colour is gold: no green anywhere
        emerald: { 300: '#f6dc95', 400: '#eac25a', 500: '#d6a636' },
        mint: { 300: 'rgb(var(--a300) / <alpha-value>)', 400: 'rgb(var(--a400) / <alpha-value>)', 500: 'rgb(var(--a600) / <alpha-value>)', 600: 'rgb(var(--a700) / <alpha-value>)', 700: 'rgb(var(--a700) / <alpha-value>)' },
        gold: { 300: '#f0d58a', 400: '#e3bd55', 500: '#cfa338' },
        salon: { crimson: '#d31f27', forest: '#8a6a1f' },
      },
      fontFamily: {
        sans: ['"Archivo Variable"', '"Segoe UI"', 'sans-serif'],
        serif: ['Anton', 'Impact', 'sans-serif'], // poster headlines
      },
      borderRadius: { lg: '2px', xl: '3px', '2xl': '4px', '3xl': '8px' },
      keyframes: {
        fadeIn: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        sheetUp: { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        pop: { '0%': { transform: 'scale(.6)', opacity: '0' }, '70%': { transform: 'scale(1.08)' }, '100%': { transform: 'scale(1)', opacity: '1' } },
      },
      animation: { fadeIn: 'fadeIn .22s ease-out both', sheetUp: 'sheetUp .24s cubic-bezier(.2,.8,.2,1) both', pop: 'pop .3s ease-out both' },
    },
  },
  plugins: [],
};

export default config;
