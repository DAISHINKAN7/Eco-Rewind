// Storm replay from NOAA HURDAT2 best-track fixes (web/public/tracks.json, scripts/extract_tracks.py) over the Natural Earth
// coastline. Positions between fixes are linearly interpolated and labelled as such; wind and pressure are only ever shown
// as the values of a recorded fix, never interpolated.
import { useEffect, useMemo, useRef, useState } from "react";
import { MapSite } from "../lib/data";
import { centroid, kmToFootprint, LonLat, ssCategory } from "../lib/geo";
import { reducedMotion } from "../lib/fx";
import { Icon } from "./ui";

type Fix = { t: string; rec: string; status: string; lat: number; lon: number; kt: number; mb: number | null };
type Tracks = { source: string; url: string; sha256: string; storms: Record<string, { id: string; name: string; fixes: Fix[] }> };
type Coast = { source: string; lines: [number, number][][] };
const BASE = import.meta.env.BASE_URL;
let cache: Promise<[Tracks, Coast]> | null = null;
const load = () => (cache ??= Promise.all([fetch(BASE + "tracks.json").then((r) => r.json()), fetch(BASE + "coast_gulf.json").then((r) => r.json())]));

const WINDOW: Record<string, [string, string]> = { ida: ["2021-08-28T12:00Z", "2021-08-30T18:00Z"], irma: ["2017-09-09T12:00Z", "2017-09-11T18:00Z"] };
const ms = (t: string) => Date.parse(t.replace("Z", ":00Z"));
const iso = (x: number) => new Date(x).toISOString().replace("T", " ").slice(0, 16) + " UTC";

export default function StormReplay({ storm, m, siteName, compact = false }: { storm: "ida" | "irma"; m?: MapSite | null; siteName: string; compact?: boolean }) {
  const [data, setData] = useState<[Tracks, Coast] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { load().then(setData).catch(() => setErr(true)); }, []);
  const [w0, w1] = WINDOW[storm].map(ms);
  const [t, setT] = useState(w0);
  const [play, setPlay] = useState(false);
  const raf = useRef(0);
  useEffect(() => {
    if (!play) return;
    let last = performance.now();
    const step = (now: number) => { const dt = now - last; last = now;
      setT((x) => { const n = x + dt * 6 * 3600 * 1000 / 1000; if (n >= w1) { setPlay(false); return w1; } return n; });   // 6 h of storm time per second
      raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [play, w1]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {                                                   // start once, when the replay scrolls into view
    if (reducedMotion() || !data || !box.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setPlay(true); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(box.current); return () => io.disconnect();
  }, [data]);

  const view = useMemo(() => {
    if (!data) return null;
    const fx = data[0].storms[storm].fixes, all = fx.map((f) => ({ ...f, ms: ms(f.t) }));
    const win = all.filter((f) => f.ms >= w0 - 12 * 3600e3 && f.ms <= w1 + 12 * 3600e3);
    const pts: LonLat[] = [...win.map((f) => [f.lon, f.lat] as LonLat), ...(m ? (m.coordinates as LonLat[]) : [])];
    const pad = 0.9;
    let W = Math.min(...pts.map((p) => p[0])) - pad, E = Math.max(...pts.map((p) => p[0])) + pad;
    const S = Math.min(...pts.map((p) => p[1])) - pad * 0.7, N = Math.max(...pts.map((p) => p[1])) + pad * 0.7;
    const k = Math.cos(((S + N) / 2) * Math.PI / 180), maxR = 0.78;                 // keep a landscape frame: widen, never crop
    const needW = (N - S) / (maxR * k);
    if (E - W < needW) { const c = (E + W) / 2; W = c - needW / 2; E = c + needW / 2; }
    const vw = 1000, vh = Math.round(vw * (N - S) / ((E - W) * k));
    const P = (lon: number, lat: number) => [((lon - W) / (E - W)) * vw, ((N - lat) / (N - S)) * vh] as [number, number];
    // closest approach of the (interpolated) track to the study-area footprint, sampled every 10 minutes
    let best = { d: Infinity, t: 0, p: [0, 0] as LonLat };
    if (m) for (let x = all[0].ms; x <= all[all.length - 1].ms; x += 600e3) { const p = at(all, x); if (p) { const d = kmToFootprint(p.pos, m); if (d < best.d) best = { d, t: x, p: p.pos }; } }
    return { all, win, W, E, S, N, vw, vh, P, best };
  }, [data, storm, m, w0, w1]);

  if (err) return <div className="sr-empty">The storm track could not be loaded. The replay needs <span className="mono">tracks.json</span> (NOAA HURDAT2).</div>;
  if (!view || !data) return <div className="sr-empty" aria-busy="true">Loading the HURDAT2 best track…</div>;
  const { all, W, E, S, N, vw, vh, P, best } = view;
  const cur = at(all, t)!;
  const [cx, cy] = P(cur.pos[0], cur.pos[1]);
  const last = cur.prev;
  const dNow = m ? kmToFootprint(cur.pos, m) : null;
  const path = (f: typeof all) => f.map((p, i) => `${i ? "L" : "M"}${P(p.lon, p.lat).map((v) => v.toFixed(1)).join(",")}`).join("");
  const done = all.filter((f) => f.ms <= t);
  const grat = (a: number, b: number) => { const o: number[] = []; for (let v = Math.ceil(a); v <= Math.floor(b); v++) o.push(v); return o; };
  const aoi = m ? (m.coordinates as LonLat[]).map((c) => P(c[0], c[1])) : null, [ax, ay] = m ? P(...centroid(m)) : [0, 0];
  return (
    <figure className={`srp ${compact ? "compact" : ""}`} ref={box} aria-label={`Hurricane ${data[0].storms[storm].name} best track replay`}>
      <svg viewBox={`0 0 ${vw} ${vh}`} className="sr-map" role="img" aria-label={`Map: track of ${data[0].storms[storm].name} relative to the ${siteName} study area`}>
        <rect width={vw} height={vh} className="sr-sea" />
        {grat(W, E).map((lon) => <g key={"x" + lon}><line x1={P(lon, N)[0]} x2={P(lon, S)[0]} y1={0} y2={vh} className="sr-grat" /><text x={P(lon, N)[0] + 4} y={vh - 8} className="sr-gl">{Math.abs(lon)}°W</text></g>)}
        {grat(S, N).map((lat) => <g key={"y" + lat}><line y1={P(W, lat)[1]} y2={P(W, lat)[1]} x1={0} x2={vw} className="sr-grat" /><text x={6} y={P(W, lat)[1] - 4} className="sr-gl">{lat}°N</text></g>)}
        {data[1].lines.map((l, i) => <polyline key={i} className="sr-coast" points={l.filter(([x, y]) => x > W - 1 && x < E + 1 && y > S - 1 && y < N + 1).map(([x, y]) => P(x, y).map((v) => v.toFixed(1)).join(",")).join(" ")} />)}
        {aoi && <><polygon points={aoi.map((p) => p.join(",")).join(" ")} className="sr-aoi" /><text x={Math.max(...aoi.map((p) => p[0])) + 8} y={ay + 4} className="sr-aoil">{siteName} study area</text></>}
        <path d={path(all)} className="sr-track" />
        <path d={path(done) + (done.length ? `L${cx.toFixed(1)},${cy.toFixed(1)}` : "")} className="sr-done" />
        {all.map((f) => { const [x, y] = P(f.lon, f.lat); return <g key={f.t}><circle cx={x} cy={y} r={f.rec === "L" ? 5 : 3} className={`sr-fix ${f.rec === "L" ? "lf" : ""} ${f.ms <= t ? "on" : ""}`} />
          {f.rec === "L" && f.lon > W && f.lon < E && f.lat > S && f.lat < N && <text x={x + 9} y={y + 4} className="sr-fl">landfall · {+f.t.slice(8, 10)} {["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+f.t.slice(5, 7) - 1]} {f.t.slice(11, 16)} UTC · {f.kt} kt</text>}</g>; })}
        {m && dNow != null && <line x1={cx} y1={cy} x2={ax} y2={ay} className="sr-dist" />}
        <g transform={`translate(${cx},${cy})`} className="sr-eye"><circle r={16} /><circle r={4} /></g>
      </svg>
      <div className="sr-ui">
        <button className="ctl sm" onClick={() => { if (t >= w1) setT(w0); setPlay((p) => !p); }} aria-pressed={play} aria-label={play ? "Pause replay" : "Play replay"}>
          <Icon name={play ? "pause" : "play"} size={13} />{play ? "Pause" : t >= w1 ? "Replay" : "Play"}</button>
        <input type="range" min={w0} max={w1} step={600e3} value={t} onChange={(e) => { setPlay(false); setT(+e.target.value); }} aria-label="Storm time" aria-valuetext={iso(t)} />
        <span className="sr-time mono">{iso(t)}</span>
      </div>
      <dl className="sr-read">
        <div><dt>Position</dt><dd className="mono">{cur.pos[1].toFixed(2)}°N {Math.abs(cur.pos[0]).toFixed(2)}°W</dd><dd className="sr-note">{cur.exact ? "recorded fix" : `interpolated between fixes ${last.t.slice(11, 16)} and ${cur.next?.t.slice(11, 16)} UTC`}</dd></div>
        <div><dt>Last recorded fix</dt><dd className="mono">{last.kt} kt{last.mb ? ` · ${last.mb} mb` : ""}</dd><dd className="sr-note">{last.t.slice(5, 16).replace("T", " ")} UTC · {ssCategory(last.kt)}</dd></div>
        {m && dNow != null && <div><dt>Distance to study area</dt><dd className="mono">{dNow < 0.5 ? "over it" : `${dNow.toFixed(0)} km`}</dd><dd className="sr-note">closest: {best.d.toFixed(0)} km at {iso(best.t).slice(11)} ({iso(best.t).slice(5, 10)}), interpolated track</dd></div>}
      </dl>
      {!compact && <figcaption className="sr-src">Track: {data[0].source} (NOAA NHC, verbatim fixes; positions between fixes linearly interpolated). Coastline: {data[1].source}. Storm time plays at 6 hours per second.</figcaption>}
    </figure>
  );
}

function at(all: (Fix & { ms: number })[], x: number) {
  for (let i = 0; i < all.length - 1; i++) {
    const a = all[i], b = all[i + 1];
    if (x >= a.ms && x <= b.ms) { const f = (x - a.ms) / (b.ms - a.ms || 1);
      return { pos: [a.lon + (b.lon - a.lon) * f, a.lat + (b.lat - a.lat) * f] as LonLat, prev: f >= 1 ? b : a, next: b, exact: f === 0 || f === 1 }; }
  }
  const z = x < all[0].ms ? all[0] : all[all.length - 1];
  return { pos: [z.lon, z.lat] as LonLat, prev: z, next: undefined as (Fix & { ms: number }) | undefined, exact: true };
}
