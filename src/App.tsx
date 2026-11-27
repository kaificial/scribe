import InteractiveBackground from './components/InteractiveBackground';
import { Nav } from './components/Nav';
import { PixelHeading } from './components/PixelHeading';
import { Converter } from './components/Converter';
import { Library } from './components/Library';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTranscriptionHistory } from './hooks/useTranscriptionHistory';
import { PORTFOLIO_URL, REPO_URL } from './content';

export default function App() {
    const history = useTranscriptionHistory();

    return (
        <div className="relative min-h-screen bg-paper text-ink font-sans antialiased">
            <InteractiveBackground />
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn">Skip to content</a>
            <Nav />

            <main id="main" className="relative z-10 mx-auto max-w-[760px] px-5 sm:px-8 pt-20 pb-24">
                <div id="top" className="max-w-[440px]">
                    <p className="text-[13px] text-muted">Handwritten math, typeset</p>
                    <PixelHeading text="Scribe" size={96} pixel={3} className="mt-5" />
                    <p className="mt-6 text-[16px] leading-[1.6]">
                        Scribe turns handwritten math into LaTeX. Draw an equation, drop in a photo, or paste a screenshot.
                    </p>
                    <p className="mt-2 text-[16px] leading-[1.6]">
                        It runs in your browser on WebGPU when it can, and asks Claude in the cloud when it can’t.
                    </p>
                </div>

                <div className="mt-16">
                    <ErrorBoundary>
                        <Converter onConverted={history.add} />
                    </ErrorBoundary>
                </div>

                <div className="mt-20 max-w-[560px]">
                    <Library items={history.items} onDelete={history.remove} onClearAll={history.clear} />
                </div>
            </main>

            <footer className="relative z-10 mx-auto max-w-[760px] px-5 sm:px-8 pb-10 flex items-center justify-between text-[13px] text-muted">
                <span>An open-source research preview</span>
                <span className="flex items-center gap-5">
                    <a className="link" href={REPO_URL} target="_blank" rel="noreferrer">GitHub ↗</a>
                    <a className="link" href={PORTFOLIO_URL} target="_blank" rel="noreferrer">Portfolio ↗</a>
                </span>
            </footer>
        </div>
    );
}
