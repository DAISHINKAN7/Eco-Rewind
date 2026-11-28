// Cinema 2: five distinct renderers so no two pages share the same effect. All draw only real project imagery / outputs.
//   RadarScene  — a storm-scope sweep (conic mask + range rings) reveals each map
//   DotDiptych  — maps re-rendered on canvas as dot fields that rain into place, side by side
//   Spotlight   — a cursor / touch / keyboard lens that shows the model's storm-free world under the observation
//   Coverflow   — a pinned horizontal reel driven by vertical scroll
//   MosaicScene — tiles of the next image replace the current one in random order
import { ReactNode, useEffect, useRef, useState } from "react";
import { reducedMotion } from "../lib/fx";
import { Shot, Step, useProgress } from "./Cinema";

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TAG = { obs: ["obs-t", "Observed"], mdl: ["mdl-t", "Model output"], drv: ["drv-t", "Derived"] } as const;
const Img = ({ shot }: { shot: Shot }) => <>{shot.under && <img src={shot.under.src} alt="" style={{ filter: shot.under.filter }} />}<img src={shot.src} alt="" style={{ filter: shot.filter }} /></>;

function Cap({ s, on }: { s: Step; on: boolean }) {
  return <div className={`scene-cap ${on ? "on" : ""}`} aria-hidden={!on}>{s.kicker && <p className="t-label label-rule">{s.kicker}</p>}<h3>{s.title}</h3>
    {s.big && <div className="scene-big"><b className={typeof s.big.value === "string" && s.big.value.length > 8 ? "long" : ""}>{s.big.value}</b><span>{s.big.label}</span></div>}
    {s.body && <p className="scene-body">{s.body}</p>}</div>;
}
function Static({ steps, id }: { steps: Step[]; id?: string }) {
  return <section id={id} className="scene static">{steps.map((s, i) => <div key={i} className="scene-static"><div className="scene-frame"><Img shot={s.shot} /></div><Cap s={s} on /></div>)}</section>;
}

/* ------------------------------------------------------------------------------------------------ radar sweep */
export function RadarScene({ steps, id, height = 120 }: { steps: Step[]; id?: string; height?: number }) {
  const [ref, p] = useProgress<HTMLElement>();
  if (reducedMotion()) return <Static steps={steps} id={id} />;
  const n = steps.length, x = p * n, cur = Math.min(n - 1, Math.floor(x)), t = clamp01((x - cur) / 0.6), a = ease(t) * 360;
  return <section id={id} ref={ref} className="radar" style={{ height: `${n * height}vh` }}>
    <div className="scene-pin">
      <div className="radar-scope">
        {steps.map((s, i) => i > cur ? null : <div key={i} className="radar-layer" style={i === cur && i > 0 ? { WebkitMaskImage: `conic-gradient(from 0deg, #000 ${a}deg, transparent ${a + 0.5}deg)`, maskImage: `conic-gradient(from 0deg, #000 ${a}deg, transparent ${a + 0.5}deg)` } : undefined}><Img shot={s.shot} /></div>)}
        {t < 1 && cur > 0 && <div className="radar-beam" style={{ transform: `rotate(${a}deg)` }} />}
        <svg className="radar-rings" viewBox="-100 -100 200 200" aria-hidden>{[25, 50, 75, 99].map((r) => <circle key={r} r={r} />)}
          {Array.from({ length: 36 }, (_, k) => <line key={k} x1={0} y1={-99} x2={0} y2={k % 9 === 0 ? -91 : -95} transform={`rotate(${k * 10})`} />)}
          {[0, 90, 180, 270].map((d) => <text key={d} x={0} y={-84} transform={`rotate(${d})`} textAnchor="middle">{d === 0 ? "N" : d === 90 ? "E" : d === 180 ? "S" : "W"}</text>)}</svg>
      </div>
      <div className="scene-grain" aria-hidden />
      {steps[cur].tag && <span className={`tag tr scene-tag ${TAG[steps[cur].tag!][0]}`}>{TAG[steps[cur].tag!][1]}</span>}
      <div className="radar-hud mono" aria-hidden><span>{steps[cur].hud}</span><span>sweep {Math.round(a)}°</span></div>
      <div className="scene-caps">{steps.map((s, i) => <Cap key={i} s={s} on={i === cur} />)}</div>
      {steps[cur].stamp && t > 0.85 && <div key={`st${cur}`} className={`scene-stamp ${steps[cur].stamp!.tone}`}>{steps[cur].stamp!.text}</div>}
    </div>
  </section>;
}

/* ------------------------------------------------------------------------------------------------ dot fields */
type Dot = { x: number; y: number; r: number; c: string; d: number };
function useDots(src: string, cols = 120) {
  const [dots, set] = useState<{ dots: Dot[]; w: number; h: number } | null>(null);
  useEffect(() => {
    const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => { try {
      const w = cols, h = Math.round((im.naturalHeight / im.naturalWidth) * cols), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      const g = cv.getContext("2d")!; g.drawImage(im, 0, 0, w, h); const px = g.getImageData(0, 0, w, h).data, out: Dot[] = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (px[k + 3] < 40) continue;
        out.push({ x, y, r: 0.32 + 0.18 * (px[k + 3] / 255), c: `rgb(${px[k]},${px[k + 1]},${px[k + 2]})`, d: ((x * 7919 + y * 104729) % 997) / 997 }); }
      set({ dots: out, w, h }); } catch { set({ dots: [], w: 1, h: 1 }); } };
    im.src = src;
  }, [src, cols]);
  return dots;
}
function DotCanvas({ src, p }: { src: string; p: number }) {
  const d = useDots(src); const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv || !d) return; const W = cv.clientWidth * devicePixelRatio, H = cv.clientHeight * devicePixelRatio; cv.width = W; cv.height = H;
    const g = cv.getContext("2d")!, s = Math.min(W / d.w, H / d.h), ox = (W - d.w * s) / 2, oy = (H - d.h * s) / 2; g.clearRect(0, 0, W, H);
    for (const o of d.dots) { const t = clamp01((p - o.d * 0.6) / 0.4), e = ease(t); if (t <= 0) continue;
      g.globalAlpha = e; g.fillStyle = o.c; g.beginPath(); g.arc(ox + (o.x + 0.5) * s, oy + (o.y + 0.5) * s - (1 - e) * H * 0.35, o.r * s * (0.6 + 0.4 * e), 0, 7); g.fill(); }
  }, [d, p]);
  return <canvas ref={ref} className="dots-cv" aria-hidden />;
}
export function DotDiptych({ left, right, id, title, kicker }: { id?: string; title: ReactNode; kicker?: string;
  left: { src: string; name: string; stat: ReactNode; label: string; stamp: { text: string; tone: "pass" | "fail" } }; right: typeof left }) {
  const [ref, p] = useProgress<HTMLElement>();
  const rm = reducedMotion(), q = rm ? 1 : clamp01(p / 0.75);
  const side = (s: typeof left, k: string) => <figure className={`dip-side ${k}`}><DotCanvas src={s.src} p={q} /><figcaption>
    <span className="t-label">{s.name}</span><b className="t-num">{s.stat}</b><span>{s.label}</span></figcaption>
    {q > 0.92 && <div className={`scene-stamp dip-stamp ${s.stamp.tone}`}>{s.stamp.text}</div>}</figure>;
  return <section id={id} ref={ref} className="dip" style={{ height: rm ? "auto" : "220vh" }}>
    <div className={rm ? "" : "scene-pin"}><div className="dip-in">
      <div className="dip-h">{kicker && <p className="t-label label-rule">{kicker}</p>}<h3>{title}</h3></div>
      <div className="dip-grid">{side(left, "l")}<div className="dip-vs mono">vs</div>{side(right, "r")}</div>
      <p className="dip-note mono">Each dot is one map cell of the model's deficit just after landfall, re-rendered from the published layer. Orange: less green than expected.</p>
    </div></div>
  </section>;
}

/* ------------------------------------------------------------------------------------------------ spotlight lens */
export function Spotlight({ base, reveal, id, title, kicker, body, baseLabel, revealLabel }: { base: Shot; reveal: Shot; id?: string; title: ReactNode; kicker?: string; body?: ReactNode; baseLabel: string; revealLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<[number, number]>([0.62, 0.5]);
  const [r, setR] = useState(150);
  const idle = useRef(true);
  useEffect(() => {                                                    // a slow orbit until the visitor takes over
    if (reducedMotion()) return; let raf = 0; const t0 = performance.now();
    const f = (t: number) => { if (idle.current) { const k = (t - t0) / 3200; setPos([0.6 + 0.2 * Math.cos(k), 0.5 + 0.22 * Math.sin(k * 1.3)]); } raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, []);
  const at = (cx: number, cy: number) => { const b = box.current!.getBoundingClientRect(); idle.current = false; setPos([clamp01((cx - b.left) / b.width), clamp01((cy - b.top) / b.height)]); };
  const mask = `radial-gradient(circle ${r}px at ${pos[0] * 100}% ${pos[1] * 100}%, #000 ${r - 2}px, transparent ${r}px)`;
  return <section id={id} className="spot">
    <div className="spot-stage" ref={box} tabIndex={0} role="application" aria-label={`${revealLabel} lens over ${baseLabel}. Move with the pointer or arrow keys; plus and minus resize.`}
      onPointerMove={(e) => at(e.clientX, e.clientY)} onPointerDown={(e) => at(e.clientX, e.clientY)}
      onWheel={(e) => { setR((v) => Math.max(70, Math.min(320, v - e.deltaY * 0.2))); }}
      onKeyDown={(e) => { const d = 0.03; idle.current = false;
        if (e.key === "ArrowLeft") setPos(([x, y]) => [clamp01(x - d), y]); if (e.key === "ArrowRight") setPos(([x, y]) => [clamp01(x + d), y]);
        if (e.key === "ArrowUp") setPos(([x, y]) => [x, clamp01(y - d)]); if (e.key === "ArrowDown") setPos(([x, y]) => [x, clamp01(y + d)]);
        if (e.key === "+" || e.key === "=") setR((v) => Math.min(320, v + 20)); if (e.key === "-") setR((v) => Math.max(70, v - 20)); }}>
      <div className="spot-l"><Img shot={base} /></div>
      <div className="spot-l spot-rev" style={{ WebkitMaskImage: mask, maskImage: mask }}><Img shot={reveal} /></div>
      <div className="spot-ring" style={{ left: `${pos[0] * 100}%`, top: `${pos[1] * 100}%`, width: r * 2, height: r * 2 }}><span className="mono">{revealLabel}</span></div>
      <div className="scene-grade" aria-hidden />
      <span className="tag tl obs-t spot-t1">Observed · {baseLabel}</span><span className="tag tr mdl-t spot-t2">Inside the lens · model output</span>
      <div className="spot-cap">{kicker && <p className="t-label label-rule">{kicker}</p>}<h3>{title}</h3>{body && <p className="scene-body">{body}</p>}
        <p className="mono spot-hint">move · scroll to resize · arrow keys</p></div>
    </div>
  </section>;
}

/* ------------------------------------------------------------------------------------------------ coverflow */
export type Card = { shot: Shot; title: string; sub: string; big?: string; bigLabel?: string; href?: string };
export function Coverflow({ cards, id, title, kicker }: { cards: Card[]; id?: string; title: ReactNode; kicker?: string }) {
  const [ref, p] = useProgress<HTMLElement>();
  const rm = reducedMotion(), n = cards.length, c = p * (n - 1);
  return <section id={id} ref={ref} className="cflow" style={{ height: rm ? "auto" : `${n * 55}vh` }}>
    <div className={rm ? "" : "scene-pin"}>
      <div className="cflow-h">{kicker && <p className="t-label label-rule">{kicker}</p>}<h3>{title}</h3></div>
      <div className="cflow-track">{cards.map((k, i) => { const d = i - c, ad = Math.abs(d);
        const st = rm ? {} : { transform: `translateX(${d * 30}vw) translateZ(${-ad * 260}px) rotateY(${Math.max(-50, Math.min(50, -d * 38))}deg) scale(${1 - Math.min(0.3, ad * 0.12)})`, opacity: Math.max(0, 1 - ad * 0.45), zIndex: 100 - Math.round(ad * 10) };
        return <a key={i} className={`cflow-card ${ad < 0.5 ? "on" : ""}`} style={st} href={k.href}>
          <div className="cflow-img"><Img shot={k.shot} /><span className="tag tl mdl-t">Model output</span></div>
          <div className="cflow-cap"><b>{k.title}</b><span>{k.sub}</span>{k.big && <em className="mono">{k.big} <i>{k.bigLabel}</i></em>}</div></a>; })}</div>
      <div className="cflow-dots" aria-hidden>{cards.map((_, i) => <i key={i} className={Math.round(c) === i ? "on" : ""} />)}</div>
    </div>
  </section>;
}

/* ------------------------------------------------------------------------------------------------ mosaic dissolve */
export function MosaicScene({ steps, id, height = 110, cols = 14 }: { steps: Step[]; id?: string; height?: number; cols?: number }) {
  const [ref, p] = useProgress<HTMLElement>();
  if (reducedMotion()) return <Static steps={steps} id={id} />;
  const n = steps.length, x = p * n, cur = Math.min(n - 1, Math.floor(x)), t = clamp01((x - cur) / 0.65);
  const tiles = cols * cols, order = Array.from({ length: tiles }, (_, k) => ((k * 7919) % 1009) / 1009);
  return <section id={id} ref={ref} className="mosaic" style={{ height: `${n * height}vh` }}>
    <div className="scene-pin">
      <div className="mosaic-stage">
        {steps.map((s, i) => i > cur ? null : i < cur || i === 0 ? <div key={i} className="mosaic-full"><Img shot={s.shot} /></div>
          : <div key={i} className="mosaic-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>{order.map((o, k) => { const on = o < t;
            return <div key={k} className={`mosaic-t ${on ? "on" : ""}`} style={{ backgroundImage: `url(${s.shot.src})`, backgroundSize: `${cols * 100}% ${cols * 100}%`,
              backgroundPosition: `${((k % cols) / (cols - 1)) * 100}% ${(Math.floor(k / cols) / (cols - 1)) * 100}%` }} />; })}</div>)}
      </div>
      <div className="scene-grade" aria-hidden /><div className="scene-grain" aria-hidden />
      {steps[cur].tag && <span className={`tag tr scene-tag ${TAG[steps[cur].tag!][0]}`}>{TAG[steps[cur].tag!][1]}</span>}
      <div className="scene-hud mono" aria-hidden><span>{steps[cur].hud}</span></div>
      <div className="scene-caps">{steps.map((s, i) => <Cap key={i} s={s} on={i === cur} />)}</div>
    </div>
  </section>;
}
