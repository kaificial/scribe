import { NAV } from '../content';

// top bar with the name, links and a call to action
export function Nav() {
    return (
        <header className="sticky top-3 z-40 px-3">
            <nav className="mx-auto max-w-[760px] h-12 pl-4 pr-1.5 rounded-[10px] bg-[#161615] flex items-center justify-between gap-4" aria-label="Primary">
                <a href="#top" className="text-[13px] font-semibold text-white">Scribe</a>
                <ul className="hidden sm:flex items-center gap-6 text-[13px]">
                    {NAV.map((item) => (
                        <li key={item.label}>
                            <a
                                href={item.href}
                                className="text-white/75 hover:text-white transition-colors"
                                {...(item.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                            >
                                {item.label}{item.external && <span aria-hidden="true"> ↗</span>}
                            </a>
                        </li>
                    ))}
                </ul>
                <a href="#convert" className="h-9 px-3.5 rounded-[6px] bg-white text-[#161615] text-[13px] font-medium flex items-center hover:bg-white/90 transition-colors">
                    Start drawing
                </a>
            </nav>
        </header>
    );
}
