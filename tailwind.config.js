/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // Títulos redondeados y amigables + texto muy legible
        display: ['"Fredoka Variable"', 'Fredoka', 'ui-rounded', 'system-ui', 'sans-serif'],
        sans: ['"Nunito Variable"', 'Nunito', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Paleta "papelería cute"
        papel: { DEFAULT: '#FBF8FF', 50: '#FEFCFF', 100: '#F6F1FF', 200: '#EEE6FF' },
        // Noche estrellada (fondos cósmicos)
        noche: { DEFAULT: '#1D1233', 400: '#5B3E91', 500: '#3E2870', 600: '#2E1D55', 700: '#241745', 900: '#140B24' },
        tinta: { DEFAULT: '#3A2A4D', 50: '#F6F3FA', 100: '#E9E3F1', 300: '#A897BD', 500: '#6E5A86', 700: '#4A3962', 900: '#2A1D3A' },
        chicle: { 50: '#FFF1F6', 100: '#FFE1EC', 200: '#FFC4DA', 300: '#FF9EC1', 400: '#FF74A6', 500: '#F44E8C', 600: '#DC3274', 700: '#B6235D' },
        lavanda: { 50: '#F6F2FF', 100: '#EDE5FF', 200: '#DCCDFF', 300: '#C2A9FF', 400: '#A583F7', 500: '#8A63EC', 600: '#7148D4' },
        menta: { 50: '#EEFBF5', 100: '#D6F5E7', 200: '#AEEBD0', 300: '#7DDCB3', 400: '#4CC795', 500: '#2BA97A', 600: '#1F8A63' },
        durazno: { 50: '#FFF5EE', 100: '#FFE7D6', 200: '#FFD0B0', 300: '#FFB386', 400: '#FF9459', 500: '#F27A3D' },
        limon: { 100: '#FFF6C9', 200: '#FFEC94', 300: '#FFE066', 400: '#F9CF3A' },
        cielo: { 100: '#DDF1FF', 200: '#BCE3FF', 300: '#8FCFFF', 400: '#5AB5F5' },
        // Compatibilidad con el tema anterior
        cosmos: {
          darkBlue: "#0B0B2E",
          purpleText: "#1F1B4E",
          accentPink: "#FF69B4",
          lightBg: "#F7F5FC",
        },
      },
      borderRadius: {
        '4xl': '2rem',
        '5xl': '2.5rem',
      },
      boxShadow: {
        // Sombras suaves "de papel" y sombra sólida tipo sticker
        papel: '0 1px 2px rgba(58,42,77,0.04), 0 8px 24px -12px rgba(58,42,77,0.18)',
        flotante: '0 20px 50px -20px rgba(58,42,77,0.35)',
        sticker: '3px 3px 0 0 rgba(58,42,77,0.9)',
        'sticker-sm': '2px 2px 0 0 rgba(58,42,77,0.9)',
        'sticker-chicle': '4px 4px 0 0 #FFC4DA',
        'sticker-lavanda': '4px 4px 0 0 #DCCDFF',
        'brillo': '0 10px 30px -10px rgba(138,99,236,0.6)',
        'brillo-chicle': '0 10px 30px -10px rgba(244,78,140,0.55)',
        'aura': '0 0 0 6px rgba(194,169,255,0.25), 0 0 40px 6px rgba(165,131,247,0.45)',
        '2xs': '0 1px 2px rgba(0,0,0,0.05)',
        xs: '0 1px 3px rgba(0,0,0,0.07)',
      },
      keyframes: {
        campana: { '0%, 60%, 100%': { transform: 'rotate(0)' }, '10%, 30%': { transform: 'rotate(14deg)' }, '20%, 40%': { transform: 'rotate(-14deg)' }, '50%': { transform: 'rotate(6deg)' } },
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'fade-up': { from: { opacity: 0, transform: 'translateY(14px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        'zoom-in': { from: { opacity: 0, transform: 'scale(.94)' }, to: { opacity: 1, transform: 'scale(1)' } },
        'slide-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'slide-left': { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
        'toast-in': { from: { opacity: 0, transform: 'translateY(-12px) scale(.96)' }, to: { opacity: 1, transform: 'translateY(0) scale(1)' } },
        shake: { '0%,100%': { transform: 'translateX(0)' }, '20%,60%': { transform: 'translateX(-6px)' }, '40%,80%': { transform: 'translateX(6px)' } },
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        wiggle: { '0%,100%': { transform: 'rotate(-3deg)' }, '50%': { transform: 'rotate(3deg)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        pop: { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.25)' }, '100%': { transform: 'scale(1)' } },
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        gradient: { '0%,100%': { backgroundPosition: '0% 50%' }, '50%': { backgroundPosition: '100% 50%' } },
        titilar: { '0%,100%': { opacity: 0.25, transform: 'scale(.7)' }, '50%': { opacity: 1, transform: 'scale(1)' } },
        orbita: { from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } },
        flotar: { '0%,100%': { transform: 'translateY(0) rotate(-4deg)' }, '50%': { transform: 'translateY(-12px) rotate(4deg)' } },
      },
      animation: {
        campana: 'campana 2s ease-in-out infinite',
        'fade-in': 'fade-in .35s ease-out both',
        'fade-up': 'fade-up .5s cubic-bezier(.2,.8,.2,1) both',
        'zoom-in': 'zoom-in .25s cubic-bezier(.2,.8,.2,1) both',
        'slide-up': 'slide-up .35s cubic-bezier(.2,.8,.2,1) both',
        'slide-left': 'slide-left .35s cubic-bezier(.2,.8,.2,1) both',
        'toast-in': 'toast-in .3s cubic-bezier(.2,.8,.2,1) both',
        shake: 'shake .4s ease-in-out',
        shimmer: 'shimmer 1.4s linear infinite',
        wiggle: 'wiggle 2.5s ease-in-out infinite',
        float: 'float 4s ease-in-out infinite',
        pop: 'pop .35s ease-out',
        marquee: 'marquee 28s linear infinite',
        gradient: 'gradient 6s ease infinite',
        titilar: 'titilar 2.8s ease-in-out infinite',
        orbita: 'orbita 14s linear infinite',
        'orbita-rapida': 'orbita 7s linear infinite',
        flotar: 'flotar 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
