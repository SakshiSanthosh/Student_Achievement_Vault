/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        maroon: {
          50: '#FDF2F4',
          100: '#FBE4E8',
          200: '#F7CBD2',
          300: '#F0A3B1',
          400: '#E47187',
          500: '#D24262',
          600: '#B8284C',
          700: '#8B1A3A', // Primary college maroon
          800: '#751732',
          900: '#5C1227',
          950: '#3D0716',
        },
        redAccent: '#C00000',
        surface: '#F4F1F1',
        college: {
          gold: '#D4AF37',
          navy: '#0B2545',
          dark: '#1A181B',
          muted: '#64748B',
        },
        status: {
          success: '#2E7D32',
          warning: '#B8860B',
          error: '#B00020',
          pendingBg: '#FEF3C7',
          pendingText: '#92400E',
          verifiedBg: '#DCFCE7',
          verifiedText: '#166534',
          rejectedBg: '#FEE2E2',
          rejectedText: '#991B1B',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Outfit', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 2px 10px -2px rgba(0, 0, 0, 0.05), 0 4px 20px -2px rgba(139, 26, 58, 0.04)',
        'card-hover': '0 8px 24px -4px rgba(139, 26, 58, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.06)',
        'modal': '0 20px 45px -10px rgba(0, 0, 0, 0.25)',
      }
    },
  },
  plugins: [],
}
