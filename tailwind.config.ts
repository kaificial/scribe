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
                page: '#FFFFFF',
                paper: '#FDFCF9',
                ink: '#1C1B19',
                muted: '#77746D',
                faint: '#ABA79E',
                line: '#E3DFD7',
                edge: '#E0DCD3',
                sheet: '#EFECE6',
                night: '#161615',
                danger: '#A1402B',
            },
        },
    },
    plugins: [],
} satisfies Config;
