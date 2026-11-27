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
    ['Model', 'Xenova/texify', 'Claude (Anthropic)'],
    ['Runs on', 'Your browser, with WebGPU', 'A Vercel function'],
    ['Image leaves device', 'No', 'Yes, over HTTPS'],
    ['First run', 'One-time model download', 'Instant'],
    ['Default when', 'WebGPU is available', 'WebGPU is unavailable'],
];

export const PRIVACY: Array<[string, string]> = [
    ['Local comes first', 'With WebGPU, the model runs on your machine and the image stays there.'],
    ['Cloud is a fallback', 'The cropped image goes over HTTPS to Claude and comes back as LaTeX.'],
    ['History lives here', 'Past conversions are kept in this browser’s IndexedDB until you clear them.'],
];
