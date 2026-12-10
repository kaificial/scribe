// page copy and links

export const REPO_URL = 'https://github.com/kaificial/Scribe';
export const PORTFOLIO_URL = 'https://kaificial.vercel.app';

export const NAV: Array<{ href: string; label: string; external?: boolean }> = [
    { href: '#convert', label: 'Convert' },
    { href: '#library', label: 'History' },
    { href: '#library', label: 'Models' },
    { href: '#library', label: 'Privacy' },
    { href: REPO_URL, label: 'GitHub', external: true },
];

// local vs cloud, one row per property
export const MODELS: Array<[string, string, string]> = [
    ['Model', 'TrOCR fine-tuned on MathWriting', 'Claude (Anthropic)'],
    ['Runs on', 'Your browser, on every CPU core', 'A Vercel function'],
    ['Download', 'About 390 MB, once', 'None'],
    ['Image leaves device', 'No', 'Yes, over HTTPS'],
    ['First run', 'One-time model download', 'Instant'],
    ['Default', 'Yes', 'Switch to it any time'],
];

export const PRIVACY: Array<[string, string]> = [
    ['Local comes first', 'The model runs on your machine and the image stays there.'],
    ['Cloud is a fallback', 'The cropped image goes over HTTPS to Claude and comes back as LaTeX.'],
    ['History lives here', 'Past conversions are kept in this browser’s IndexedDB until you clear them.'],
];
