// The Counterfactual Lens: a comparison divider over two co-registered images. Each side declares what it is (observed,
// model output or derived) and carries the site-wide signature for it, so a model forecast can never pass as an observation.
import { ReactNode, useRef, useState } from "react";

export type Side = { src: string; srcSet?: string; kind: "obs" | "mdl" | "drv"; label: ReactNode; filter?: string; alt: string };
const TAG = { obs: ["obs-t", "Observed"], mdl: ["mdl-t", "Model output"], drv: ["drv-t", "Derived"] } as const;

export default function Lens({ left, right, under, slant = 0, initial = 0.5, sizes = "100vw", eager = false, onMove }: {
  left: Side; right: Side; under?: { src: string; srcSet?: string; filter?: string }; slant?: number; initial?: number; sizes?: string; eager?: boolean; onMove?: (x: number) => void }) {
  const [x, setXs] = useState(initial);
  const setX = (v: number) => { const c = Math.max(0.04, Math.min(0.96, v)); setXs(c); onMove?.(c); };
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const at = (cx: number) => { const r = el.current!.getBoundingClientRect(); setX((cx - r.left) / r.width); };
  const s = slant * 100;
  const clip = `polygon(0 0, ${x * 100 + s}% 0, ${x * 100 - s}% 100%, 0 100%)`;
  const img = (p: { src: string; srcSet?: string; filter?: string }, alt: string, style?: React.CSSProperties) =>
    <img src={p.src} srcSet={p.srcSet} sizes={sizes} alt={alt} draggable={false} loading={eager ? "eager" : "lazy"} decoding="async" style={{ filter: p.filter, ...style }} />;
  return (
    <div className="lens" ref={el}
      onPointerDown={(e) => { drag.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); at(e.clientX); }}
      onPointerMove={(e) => drag.current && at(e.clientX)} onPointerUp={() => (drag.current = false)} onPointerCancel={() => (drag.current = false)}>
      {under && img(under, "")}
      <div className={`lens-side r ${right.kind}`}>{img(right, right.alt)}</div>
      <div className={`lens-side l ${left.kind}`} style={{ clipPath: clip }}>{img(left, left.alt)}</div>
      <span className={`tag tl ${TAG[left.kind][0]}`}>{TAG[left.kind][1]}</span>
      <span className={`tag tr ${TAG[right.kind][0]}`}>{TAG[right.kind][1]}</span>
      <span className="lens-cap l">{left.label}</span><span className="lens-cap r">{right.label}</span>
      <div className="lens-line" style={{ left: `${x * 100}%`, transform: `translateX(-50%) skewX(${-Math.atan2(2 * s, 100) * (180 / Math.PI) * 0.62}deg)` }} aria-hidden />
      <button type="button" className="lens-knob" style={{ left: `${x * 100}%` }}
        role="slider" aria-label="Comparison divider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(x * 100)}
        aria-valuetext={`${Math.round(x * 100)} percent showing the left image`}
        onKeyDown={(e) => { const d = e.shiftKey ? 0.1 : 0.025; if (e.key === "ArrowLeft") { e.preventDefault(); setX(x - d); } if (e.key === "ArrowRight") { e.preventDefault(); setX(x + d); }
          if (e.key === "Home") setX(0.04); if (e.key === "End") setX(0.96); }}>
        <span aria-hidden>‹ ›</span></button>
    </div>
  );
}
