import { InteractiveBackground } from './components/InteractiveBackground';
import { Nav } from './components/Nav';
import { PixelHeading } from './components/PixelHeading';
import { PixelFlower } from './components/flower/PixelFlower';
import { Converter } from './components/Converter';
import { Library } from './components/Library';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTranscriptionHistory } from './hooks/useTranscriptionHistory';
import { PORTFOLIO_URL, REPO_URL } from './content';

export default function App() {
    const history = useTranscriptionHistory();

    return (
        <div className="relative min-h-screen overflow-x-clip bg-page text-ink font-sans antialiased">
            <InteractiveBackground />
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn">Skip to content</a>
            <Nav />

            <main id="main" className="relative z-10 mx-auto max-w-[760px] px-5 sm:px-8 pt-16 sm:pt-20 pb-24">
                {/* items-end: the flower's stem base is the bottom of this block, which is the top edge of the step 1 card below */}
                <div id="top" className="sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-4">
                    <div className="relative z-10 sm:self-center sm:pb-10">
                        <p className="eyebrow">Handwritten math, typeset</p>
                        <PixelHeading text="Scribe" size={96} pixel={3} className="mt-5" />
                        <p className="mt-6 max-w-[440px] text-[17px] leading-[1.6]">
                            Scribe turns handwritten math into LaTeX. Draw an equation, drop in a photo, or paste a screenshot.
                        </p>
                        <p className="mt-2 max-w-[440px] text-[15px] leading-[1.6] text-muted">
                            It reads your handwriting privately in your browser, or asks Claude in the cloud when you want it fast.
                        </p>
                    </div>
                    {/* grows straight up out of the card; on wide screens it spills past the column into the margin */}
                    <PixelFlower className="mx-auto mt-6 w-[min(300px,78vw)] h-[min(320px,83vw)] sm:mt-0 sm:w-[250px] sm:h-[270px] lg:w-[470px] lg:h-[500px] lg:-mr-[150px] lg:-mt-24" />
                </div>

                <div className="relative z-10">
                    <ErrorBoundary>
                        <Converter onConverted={history.add} />
                    </ErrorBoundary>
                </div>

                <div className="mt-10">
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
