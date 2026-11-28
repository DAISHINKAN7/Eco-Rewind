// The temporal atlas: every quarter of the record on one ribbon. Real composites are ticks; quarters without a regular
// composite (the storm quarter is split into pre/post-landfall partials) are shown as gaps, never as images.
import { useRef } from "react";
import { quarterLabel } from "../lib/data";

const qn = (k: string) => { const m = k.match(/^(\d{4})Q(\d)/); return m ? +m[1] * 4 + +m[2] - 1 : 0; };
const kq = (n: number) => `${Math.floor(n / 4)}Q${(n % 4) + 1}`;

export default function QuarterRibbon({ keys, value, onChange, event, forecast = [], placebo = false, label = "Observation quarter" }: {
  keys: string[]; value: string; onChange: (k: string) => void; event?: string; forecast?: string[]; placebo?: boolean; label?: string }) {
  const a = qn(keys[0]), b = qn(keys[keys.length - 1]);
  const all = Array.from({ length: b - a + 1 }, (_, i) => kq(a + i));
  const have = new Set(keys), fc = new Set(forecast);
  const pos = (k: string) => ((qn(k) - a) / Math.max(1, b - a)) * 100;
  const ref = useRef<HTMLDivElement>(null);
  const idx = keys.indexOf(value);
  const step = (d: number) => { const j = Math.max(0, Math.min(keys.length - 1, idx + d)); onChange(keys[j]); };
  return (
    <div className="qr" role="group" aria-label={label}>
      <div className="qr-track" ref={ref} tabIndex={0} role="slider" aria-label={label} aria-valuemin={0} aria-valuemax={keys.length - 1} aria-valuenow={idx}
        aria-valuetext={`${quarterLabel(value)}${fc.has(value) ? ", forecast quarter" : ""}`}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); } if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
          if (e.key === "Home") onChange(keys[0]); if (e.key === "End") onChange(keys[keys.length - 1]); }}
        onPointerDown={(e) => { const r = ref.current!.getBoundingClientRect(), n = a + Math.round(((e.clientX - r.left) / r.width) * (b - a));
          const near = keys.reduce((p, k) => (Math.abs(qn(k) - n) < Math.abs(qn(p) - n) ? k : p), keys[0]); onChange(near); }}>
        {forecast.length > 0 && <span className={`qr-fc ${placebo ? "pl" : ""}`} style={{ left: `${pos(forecast[0])}%`, width: `${pos(forecast[forecast.length - 1]) - pos(forecast[0])}%` }} />}
        {all.map((k) => <span key={k} className={`qr-t ${have.has(k) ? "" : "gap"} ${k.endsWith("Q1") ? "yr" : ""} ${fc.has(k) ? "fc" : ""} ${k === value ? "on" : ""}`}
          style={{ left: `${pos(k)}%` }} title={have.has(k) ? quarterLabel(k) : `${k}: no regular composite`} />)}
        {event && <span className="qr-ev" style={{ left: `${pos(event) + 50 / Math.max(1, b - a)}%` }}><i />{placebo ? "fake landfall" : "landfall"}</span>}
        <span className="qr-cur" style={{ left: `${pos(value)}%` }} aria-hidden />
      </div>
      <div className="qr-years mono" aria-hidden>{all.filter((k) => k.endsWith("Q1")).map((k) => <span key={k} style={{ left: `${pos(k)}%` }}>{k.slice(0, 4)}</span>)}</div>
    </div>
  );
}
