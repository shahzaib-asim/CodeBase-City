import { useEffect, useState } from 'react';

const KEY = 'codebase-city:panel-width';
const NORMAL = 320;
const fit = (width: number) => Math.round(Math.max(260, Math.min(width, 640, window.innerWidth * 0.6)));

/** The panel's width, remembered for next time. */
export function usePanelWidth() {
  const [width, setWidth] = useState(() => fit(Number(localStorage.getItem(KEY)) || NORMAL));
  useEffect(() => localStorage.setItem(KEY, String(width)), [width]);
  return [width, (next: number) => setWidth(fit(next))] as const;
}

/** A grip on the panel's right edge: drag it, or use the arrow keys. Double-click puts it back. */
export default function Resizer({ width, onResize }: { width: number; onResize: (width: number) => void }) {
  return (
    <div
      className="resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel width"
      aria-valuenow={width}
      aria-valuemin={260}
      aria-valuemax={640}
      tabIndex={0}
      title="Drag to resize. Double-click to reset."
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
      // The panel starts 16px in from the left edge.
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onResize(e.clientX - 16); }}
      onDoubleClick={() => onResize(NORMAL)}
      onKeyDown={(e) => {
        const by = e.key === 'ArrowRight' ? 20 : e.key === 'ArrowLeft' ? -20 : 0;
        if (by) { e.preventDefault(); onResize(width + by); }
      }}
    />
  );
}
