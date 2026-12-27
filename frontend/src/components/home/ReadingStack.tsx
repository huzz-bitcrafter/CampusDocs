import { useEffect, useRef } from 'react';

/** A decorative stack of readings. The header owns hit testing. */
export function ReadingStack() {
  const art = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = art.current;
    const header = svg?.parentElement;
    if (!svg || !header || !window.matchMedia) return;
    const enabled = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
    const reset = () => {
      svg.style.removeProperty('--sheet-x');
      svg.style.removeProperty('--sheet-y');
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = header.getBoundingClientRect();
      if (!rect.width || !rect.height || !svg.clientWidth) return;
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      svg.style.setProperty('--sheet-x', (x * 12).toFixed(1) + 'px');
      svg.style.setProperty('--sheet-y', (y * 6).toFixed(1) + 'px');
    };
    const detach = () => {
      header.removeEventListener('pointermove', move);
      header.removeEventListener('pointerleave', reset);
      reset();
    };
    const sync = () => {
      detach();
      if (!enabled.matches) return;
      header.addEventListener('pointermove', move);
      header.addEventListener('pointerleave', reset);
    };
    sync();
    enabled.addEventListener('change', sync);
    return () => {
      detach();
      enabled.removeEventListener('change', sync);
    };
  }, []);
  return (
    <svg
      ref={art}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 268 94"
      className="reading-stack pointer-events-none hidden @[560px]:block w-56 shrink-0 text-[var(--accent-sky)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g opacity=".35" strokeDasharray="3 5">
        <path d="M8 65 119 10M50 86 193 15M111 87 252 17M34 21l121 60M87 7l156 78" />
      </g>
      <path d="m67 56 69-34 91 36-70 34Z" fill="currentColor" fillOpacity=".08" stroke="none" />
      <g fill="var(--bg-island)">
        <path d="m65 51 68-34 72 32-68 34Z" />
        <path d="m65 43 68-34 72 32-68 34Z" />
      </g>
      <g className="reading-sheet">
        <path d="m65 36 68-32 72 30-68 34Z" fill="var(--bg-callout)" />
        <path d="m89 36 26-12 19 8-26 12Z" fill="currentColor" fillOpacity=".18" />
        <path d="m97 36 7-1 5-6 8 2 8-1M125 20l10-5 35 15m-51 17 31-15m-24 18 32-15m-24 19 19-9" />
        <path
          d="m158 57 13 6 1-6 9 1-13-6Z"
          fill="var(--status-warning)"
          stroke="var(--status-warning)"
        />
      </g>
      <g stroke="var(--status-success)">
        <path d="m12 47 14-7 15 7 14-7m-29 0V26l14-7" />
        <circle cx="12" cy="47" r="3" fill="var(--bg-island)" />
        <circle cx="41" cy="47" r="3" fill="var(--bg-island)" />
        <circle cx="40" cy="19" r="3" fill="var(--bg-island)" />
      </g>
      <path d="m224 28 11-5 12 5-11 6Zm0 6 12 6 11-6m-23 6 12 6 11-6M53 68v9m-5-4h10" />
    </svg>
  );
}
