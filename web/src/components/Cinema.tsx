// Cinema: scroll-driven, full-screen sequences built only from real project imagery and model outputs.
// ScrollScene — a sticky stage whose layers wipe / iris / scan in step by step, with short captions, stamps and big numbers.
// ScrollFilm  — a sticky time-lapse scrubbed by scroll through the actual quarterly composites, flashing at landfall.
// Both degrade to static, stacked frames when the visitor prefers reduced motion.
import { ReactNode, useEffect, useRef, useState } from "react";
import { reducedMotion } from "../lib/fx";

export type Shot = { src: string; filter?: string; under?: { src: string; filter?: string } };
export type Step = {
  shot: Shot; fx?: "wipe" | "iris" | "scan" | "fade"; tag?: "obs" | "mdl" | "drv"; hud?: string;
  kicker?: string; title: ReactNode; body?: ReactNode; stamp?: { text: string; tone: "pass" | "fail" | "neutral" }; big?: { value: ReactNode; label: string };
};
const TAG = { obs: ["obs-t", "Observed"], mdl: ["mdl-t", "Model output"], drv: ["drv-t", "Derived"] } as const;

/** 0..1 progress of a tall section through the viewport (sticky child pinned meanwhile). */
export function useProgress<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const f = () => { raf = 0; const el = ref.current; if (!el) return; const r = el.getBoundingClientRect(), span = r.height - innerHeight;
      const v = Math.max(0, Math.min(1, span > 0 ? -r.top / span : 0)); setP((o) => (Math.abs(o - v) > 0.002 ? v : o)); };
    const on = () => { if (!raf) raf = requestAnimationFrame(f); };
    addEventListener("scroll", on, { passive: true }); addEventListener("resize", on); f();
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);
  return [ref, p] as const;
}
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function clipFor(fx: Step["fx"], t: number) {
  const e = ease(t);
  if (fx === "iris") return `circle(${e * 75}% at 50% 50%)`;
  if (fx === "scan") return `inset(0 0 ${100 - e * 100}% 0)`;
  if (fx === "fade") return undefined;
  return `inset(0 ${100 - e * 100}% 0 0)`;                                   // wipe
}

export function ScrollScene({ steps, id, height = 130, coords, className = "", align = "left" }: {
  steps: Step[]; id?: string; height?: number; coords?: string; className?: string; align?: "left" | "right" }) {
  const [ref, p] = useProgress<HTMLElement>();
  const rm = reducedMotion();
  const n = steps.length;
  if (rm) return <section id={id} className={`scene static ${className}`}>{steps.map((s, i) => <div key={i} className="scene-static">
    <div className="scene-frame"><Layer shot={s.shot} style={{}} />{s.tag && <span className={`tag tl ${TAG[s.tag][0]}`}>{TAG[s.tag][1]}</span>}</div>
    <Caption s={s} on /></div>)}</section>;
  const x = p * n, cur = Math.min(n - 1, Math.floor(x)), t = clamp01((x - cur) / 0.55);     // reveal in the first 55 % of a step, then hold
  return (
    <section id={id} ref={ref} className={`scene ${className} ${align}`} style={{ height: `${n * height}vh` }}>
      <div className="scene-pin">
        <div className="scene-stage" style={{ transform: `scale(${1.04 + p * 0.1}) translate3d(${(p - 0.5) * -1.5}%, ${(p - 0.5) * -1}%, 0)` }}>
          {steps.map((s, i) => i > cur ? null : <div key={i} className="scene-layer" style={{ clipPath: i === cur && i > 0 ? clipFor(s.fx, t) : undefined,
            opacity: i === cur && i > 0 && s.fx === "fade" ? ease(t) : 1, zIndex: i }}>
            <Layer shot={s.shot} style={{}} />
            {i === cur && i > 0 && t < 1 && s.fx !== "fade" && s.fx !== "iris" && <span className={`scene-edge ${s.fx === "scan" ? "h" : "v"}`}
              style={s.fx === "scan" ? { top: `${ease(t) * 100}%` } : { left: `${ease(t) * 100}%` }} />}
          </div>)}
        </div>
        <div className="scene-grade" aria-hidden />
        <div className="scene-grain" aria-hidden />
        {steps[cur].tag && <span key={`tag${cur}`} className={`tag tr scene-tag ${TAG[steps[cur].tag!][0]}`}>{TAG[steps[cur].tag!][1]}</span>}
        <div className="scene-hud mono" aria-hidden><span>{steps[cur].hud ?? ""}</span>{coords && <span>{coords}</span>}</div>
        <div className="scene-caps">{steps.map((s, i) => <Caption key={i} s={s} on={i === cur} />)}</div>
        {steps[cur].stamp && t > 0.6 && <div key={`st${cur}`} className={`scene-stamp ${steps[cur].stamp!.tone}`}>{steps[cur].stamp!.text}</div>}
        <ol className="scene-ticks" aria-hidden>{steps.map((s, i) => <li key={i} className={i < cur ? "done" : i === cur ? "on" : ""}><i style={i === cur ? { transform: `scaleX(${clamp01(x - cur)})` } : undefined} /></li>)}</ol>
      </div>
    </section>
  );
}

function Layer({ shot, style }: { shot: Shot; style: React.CSSProperties }) {
  return <>{shot.under && <img src={shot.under.src} alt="" style={{ filter: shot.under.filter, ...style }} draggable={false} />}
    <img src={shot.src} alt="" style={{ filter: shot.filter, ...style }} draggable={false} /></>;
}
function Caption({ s, on }: { s: Step; on: boolean }) {
  return <div className={`scene-cap ${on ? "on" : ""}`} aria-hidden={!on}>
    {s.kicker && <p className="t-label label-rule">{s.kicker}</p>}
    <h3>{s.title}</h3>
    {s.big && <div className="scene-big"><b className={typeof s.big.value === "string" && s.big.value.length > 8 ? "long" : ""}>{s.big.value}</b><span>{s.big.label}</span></div>}
    {s.body && <p className="scene-body">{s.body}</p>}
  </div>;
}

/** Scroll-scrubbed time-lapse of real composites. `event` = index of the first frame after the storm. */
export function ScrollFilm({ frames, labels, event, eventLabel = "Landfall", title, kicker, id, perFrame = 14, coords, note }: {
  frames: { src: string; filter?: string }[]; labels: string[]; event?: number; eventLabel?: string; title: ReactNode; kicker?: string; id?: string;
  perFrame?: number; coords?: string; note?: string }) {
  const [ref, p] = useProgress<HTMLElement>();
  const rm = reducedMotion();
  const i = Math.min(frames.length - 1, Math.floor(p * frames.length * 0.999));
  const flash = event != null && i === event;
  useEffect(() => { frames.forEach((f) => { const im = new Image(); im.src = f.src; }); }, [frames.map((f) => f.src).join()]);
  if (rm) return <section id={id} className="film static"><div className="fmx-static">{frames.filter((_, k) => k % 3 === 0 || k === event).map((f, k) => <figure key={k}><img src={f.src} alt="" style={{ filter: f.filter }} /></figure>)}</div>
    <div className="fmx-caps"><p className="t-label">{kicker}</p><h3>{title}</h3></div></section>;
  return (
    <section id={id} ref={ref} className="film" style={{ height: `${Math.max(220, frames.length * perFrame)}vh` }}>
      <div className="scene-pin">
        <div className="fmx-stage">{frames.map((f, k) => <img key={k} src={f.src} alt="" style={{ filter: f.filter, opacity: k === i ? 1 : 0 }} draggable={false} />)}</div>
        <div className="scene-grade" aria-hidden /><div className="scene-grain" aria-hidden />
        <div className={`fmx-flash ${flash ? "on" : ""}`} aria-hidden />
        <span className="tag tr obs-t">Observed</span>
        <div className="fmx-cap">{kicker && <p className="t-label label-rule">{kicker}</p>}<h3>{title}</h3>{note && <p className="scene-body">{note}</p>}</div>
        <div className="fmx-date"><b className={event != null && i >= event ? "after" : ""}>{labels[i]}</b>{event != null && <span>{i < event ? `${event - i} quarter${event - i > 1 ? "s" : ""} before ${eventLabel.toLowerCase()}` : i === event ? eventLabel : `${i - event} after`}</span>}</div>
        <div className="fmx-bar" aria-hidden>{frames.map((_, k) => <i key={k} className={`${k <= i ? "on" : ""} ${k === event ? "ev" : ""}`} />)}</div>
        {coords && <div className="scene-hud mono" aria-hidden><span>{coords}</span></div>}
      </div>
    </section>
  );
}
