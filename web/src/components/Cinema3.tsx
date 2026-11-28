// Cinema 3: three more renderers so the remaining scroll sequences each have their own physical metaphor.
//   BlindsScene — the frame is cut into vertical slats that flip one after another, like a split-flap board, to reveal the next map
//   SplitScene  — two worlds slide in from opposite edges and lock together at a seam; each half then gets its verdict
//   ReelFilm    — a strip of film runs sideways under the projector; the frame in the gate fills the screen behind it
// As everywhere else, only real composites and model outputs are drawn, and reduced motion gets static frames.
import { ReactNode } from "react";
import { reducedMotion } from "../lib/fx";
import { Shot, Step, useProgress } from "./Cinema";

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TAG = { obs: ["obs-t", "Observed"], mdl: ["mdl-t", "Model output"], drv: ["drv-t", "Derived"] } as const;
const Img = ({ shot }: { shot: Shot }) => <>{shot.under && <img src={shot.under.src} alt="" style={{ filter: shot.under.filter }} draggable={false} />}
  <img src={shot.src} alt="" style={{ filter: shot.filter }} draggable={false} /></>;
function Cap({ s, on }: { s: Step; on: boolean }) {
  return <div className={`scene-cap ${on ? "on" : ""}`} aria-hidden={!on}>{s.kicker && <p className="t-label label-rule">{s.kicker}</p>}<h3>{s.title}</h3>
    {s.big && <div className="scene-big"><b className={typeof s.big.value === "string" && s.big.value.length > 8 ? "long" : ""}>{s.big.value}</b><span>{s.big.label}</span></div>}
    {s.body && <p className="scene-body">{s.body}</p>}</div>;
}
function Static({ steps, id }: { steps: Step[]; id?: string }) {
  return <section id={id} className="scene static">{steps.map((s, i) => <div key={i} className="scene-static"><div className="scene-frame"><Img shot={s.shot} /></div><Cap s={s} on /></div>)}</section>;
}

/* ------------------------------------------------------------------------------------------------ blinds */
/** One slat face: the whole image, positioned so this slat shows its own vertical strip. */
function Face({ shot, k, n, back }: { shot: Shot; k: number; n: number; back?: boolean }) {
  const st = { width: `${n * 100}%`, left: `${-k * 100}%` };
  return <div className={`bl-face ${back ? "back" : ""}`}>
    {shot.under && <img src={shot.under.src} alt="" style={{ ...st, filter: shot.under.filter }} draggable={false} />}
    <img src={shot.src} alt="" style={{ ...st, filter: shot.filter }} draggable={false} /></div>;
}
export function BlindsScene({ steps, id, height = 120, coords, slats = 14 }: { steps: Step[]; id?: string; height?: number; coords?: string; slats?: number }) {
  const [ref, p] = useProgress<HTMLElement>();
  if (reducedMotion()) return <Static steps={steps} id={id} />;
  const n = steps.length, x = p * n, cur = Math.min(n - 1, Math.floor(x)), t = clamp01((x - cur) / 0.6);
  const prev = steps[Math.max(0, cur - 1)].shot, next = steps[cur].shot;
  const s = steps[cur];
  return <section id={id} ref={ref} className="blinds" style={{ height: `${n * height}vh` }}>
    <div className="scene-pin">
      <div className="bl-stage">{Array.from({ length: slats }, (_, k) => {
        // slats turn left to right; each takes ~40 % of the step's reveal time
        const a = cur === 0 ? 180 : ease(clamp01((t - (k / slats) * 0.6) / 0.4)) * 180;
        return <div key={k} className="bl-slat" style={{ left: `${(k / slats) * 100}%`, width: `${100 / slats + 0.08}%` }}>
          <div className="bl-rot" style={{ transform: `rotateY(${a}deg)` }}><Face shot={prev} k={k} n={slats} /><Face shot={next} k={k} n={slats} back /></div>
        </div>;
      })}</div>
      <div className="scene-grade" aria-hidden /><div className="scene-grain" aria-hidden />
      {s.tag && <span key={`t${cur}`} className={`tag tr scene-tag ${TAG[s.tag][0]}`}>{TAG[s.tag][1]}</span>}
      <div className="scene-hud mono" aria-hidden><span>{s.hud ?? ""}</span>{coords && <span>{coords}</span>}</div>
      <div className="scene-caps">{steps.map((st, i) => <Cap key={i} s={st} on={i === cur} />)}</div>
      {s.stamp && t > 0.85 && <div key={`st${cur}`} className={`scene-stamp ${s.stamp.tone}`}>{s.stamp.text}</div>}
      <ol className="bl-idx mono" aria-hidden>{steps.map((_, i) => <li key={i} className={i === cur ? "on" : i < cur ? "done" : ""}>{String(i + 1).padStart(2, "0")}</li>)}</ol>
    </div>
  </section>;
}

/* ------------------------------------------------------------------------------------------------ split */
export type Half = { shot: Shot; tag: keyof typeof TAG; label: string; big: string; bigLabel: string; line: ReactNode; stamp: { text: string; tone: "pass" | "fail" } };
export function SplitScene({ left, right, id, kicker, title }: { left: Half; right: Half; id?: string; kicker?: string; title: ReactNode }) {
  const [ref, p] = useProgress<HTMLElement>();
  if (reducedMotion()) return <section id={id} className="split6 static"><div className="sp-h"><p className="t-label">{kicker}</p><h3>{title}</h3></div>
    <div className="sp-static">{[left, right].map((h, i) => <figure key={i}><div className="scene-frame"><Img shot={h.shot} /></div><figcaption><b>{h.big}</b> {h.bigLabel}. {h.line}</figcaption></figure>)}</div></section>;
  const slide = ease(clamp01(p / 0.4));                   // 0..0.4: the halves travel in
  const showL = p > 0.48, showR = p > 0.68;               // then each half's verdict, in turn
  const half = (h: Half, side: "l" | "r", on: boolean) => <div className={`sp-half ${side}`} style={{ transform: `translate3d(${(side === "l" ? -1 : 1) * (1 - slide) * 105}%,0,0)` }}>
    <div className="sp-img" style={{ transform: `scale(${1.25 - slide * 0.2})` }}><Img shot={h.shot} /></div>
    <span className={`tag ${side === "l" ? "tl" : "tr"} ${TAG[h.tag][0]}`}>{TAG[h.tag][1]}</span>
    <div className={`sp-cap ${on ? "on" : ""}`}><p className="t-label">{h.label}</p><b className="sp-big">{h.big}</b><span className="sp-bl">{h.bigLabel}</span><p className="sp-line">{h.line}</p></div>
    {on && <div className={`scene-stamp sp-stamp ${h.stamp.tone}`}>{h.stamp.text}</div>}
  </div>;
  return <section id={id} ref={ref} className="split6" style={{ height: "300vh" }}>
    <div className="scene-pin">
      {half(left, "l", showL)}{half(right, "r", showR)}
      <div className="sp-seam" style={{ opacity: slide, transform: `scaleY(${slide})` }} aria-hidden />
      <div className="sp-h" style={{ opacity: 1 - clamp01((p - 0.3) / 0.15) }}>{kicker && <p className="t-label label-rule">{kicker}</p>}<h3>{title}</h3></div>
      <div className="scene-grain" aria-hidden />
    </div>
  </section>;
}

/* ------------------------------------------------------------------------------------------------ reel */
export function ReelFilm({ frames, labels, event, eventLabel = "Landfall", title, kicker, id, perFrame = 8, coords }: {
  frames: { src: string; filter?: string }[]; labels: string[]; event?: number; eventLabel?: string; title: ReactNode; kicker?: string; id?: string; perFrame?: number; coords?: string }) {
  const [ref, p] = useProgress<HTMLElement>();
  const n = frames.length;
  if (reducedMotion()) return <section id={id} className="reel static"><div className="fmx-caps"><p className="t-label">{kicker}</p><h3>{title}</h3></div>
    <div className="fmx-static">{frames.filter((_, k) => k % 3 === 0 || k === event).map((f, k) => <figure key={k}><img src={f.src} alt="" style={{ filter: f.filter }} /></figure>)}</div></section>;
  const raw = p * (n - 1), base = Math.floor(raw), f = raw - base;
  const x = Math.min(n - 1, base + ease(clamp01((f - 0.35) / 0.5))), i = Math.round(x);   // each frame rests in the gate, then the strip advances
  const after = event != null && i >= event;
  return <section id={id} ref={ref} className="reel" style={{ height: `${Math.max(220, n * perFrame)}vh` }}>
    <div className="scene-pin">
      <div className="rl-back">{frames.map((f, k) => Math.abs(k - i) > 1 ? null : <img key={k} src={f.src} alt="" style={{ filter: f.filter, opacity: k === i ? 1 : 0 }} draggable={false} />)}</div>
      <div className="rl-shade" aria-hidden />
      <span className="tag tr obs-t">Observed</span>
      <div className="rl-cap">{kicker && <p className="t-label label-rule">{kicker}</p>}<h3>{title}</h3></div>
      <div className={`rl-date ${after ? "after" : ""}`}><b>{labels[i]}</b>{event != null && <span>{i < event ? `${event - i} quarters before ${eventLabel}` : i === event ? eventLabel : `${i - event} quarters after ${eventLabel}`}</span>}</div>
      <div className="rl-strip" aria-hidden>
        <div className="rl-track" style={{ transform: `translate3d(calc(${-x} * var(--rl-w)), 0, 0)` }}>
          {frames.map((f, k) => { const d = Math.abs(k - x);
            return <figure key={k} className={`rl-f ${k === event ? "ev" : ""} ${k === i ? "on" : ""}`} style={{ transform: `scale(${1.18 - Math.min(1, d) * 0.18})`, opacity: 1 - Math.min(0.7, d * 0.12) }}>
              <img src={f.src} alt="" style={{ filter: f.filter }} draggable={false} loading="lazy" /><figcaption className="mono">{labels[k]}</figcaption></figure>; })}
        </div>
        <i className="rl-gate" />
      </div>
      {coords && <div className="scene-hud mono" aria-hidden><span>{coords}</span></div>}
    </div>
  </section>;
}
