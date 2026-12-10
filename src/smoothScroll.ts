import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

// smooth page scrolling (and anchor links), skipped when the user prefers reduced motion
export function initSmoothScroll(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const lenis = new Lenis({ anchors: true });
    const raf = (time: number) => {
        lenis.raf(time);
        requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
}
