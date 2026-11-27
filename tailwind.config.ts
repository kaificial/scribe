import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        paper: '#FDFCF9',
        ink: '#1C1B19',
        muted: '#77746D',
        faint: '#ABA79E',
        line: '#E3DFD7',
        sheet: { DEFAULT: '#EFECE6', deep: '#E7E3DB' },
      },
    },
  },
  plugins: [],
} satisfies Config;
