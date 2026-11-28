import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Lens from "../components/Lens";
import HeroRewind, { HeroData } from "../components/HeroRewind";
import { ScrollFilm, ScrollScene, Step } from "../components/Cinema";
import { DotDiptych, Spotlight } from "../components/Cinema2";
import { verdictOf } from "../lib/derive";
import StormReplay from "../components/StormReplay";
import ChapterNav from "../components/ChapterNav";
import IdaIrma from "../components/IdaIrma";
import { Kind, Term } from "../components/ui";
import { fmt, MapSite, quarterLabel, Results, useMaps, useResults } from "../lib/data";
import { cfPath, imageKeys, layerURL, pixelSeries, usePixels } from "../lib/explore";
import { layerSrc, scaleBar } from "../lib/geo";
import { deficitRange, modelCounts, spacePlacebo, timePlacebo, trackRho } from "../lib/claims";
import { meta } from "../lib/models";
import { gradientCSS } from "../lib/raster";

type HdSite = MapSite & { hd?: Record<string, number[]> };
const ST = "mississippi_A", TC = "url(#tc)", DIM = "url(#tc) saturate(.35) brightness(.4)";
const CHAPTERS: [string, string][] = [["c-landscape", "The record"], ["c-reconstruction", "The rewind"], ["c-lens", "The lens"], ["c-question", "The question"],
  ["c-verdicts", "The verdicts"], ["c-evidence", "The evidence"], ["c-investigation", "Investigate"]];

export default function Home() {
  const { data: r } = useResults();
  const { data: maps, loading } = useMaps();
  const m = maps?.[ST] as HdSite | undefined;
  const fl = maps?.everglades_B;
  const keys = m ? imageKeys(m) : [];
  const preKey = keys.filter((k) => k < "2021Q3").slice(-1)[0];
  const heroModel = m && m.models.includes("simvp") ? "simvp" : m?.models[0];
  const hv = heroModel ? verdictOf(r, "mississippi", "A", heroModel, "lead0") : undefined;
  const hero: HeroData | null = m && heroModel && preKey ? {
    rgb: layerURL(ST, `obs_rgb_${preKey}.png`), damage: layerURL(ST, cfPath(heroModel, "ida", "deficit", 0)), cf: layerURL(ST, cfPath(heroModel, "ida", "cf_ndvi", 0)),
    obs: layerURL(ST, "observed/ida/ndvi_L0.png"), corners: m.coordinates, model: meta(heroModel).name,
    deficit: r?.attribution.find((a) => a.event === "ida" && a.track === "A" && a.stat === "lead 0" && a.model === heroModel)?.deficit ?? null,
    passes: hv ? (hv.pass ? "In this landfall window (a secondary analysis) it passes the placebo test: the same model finds less damage on every fake landfall date." : "It fails the placebo test in this window.") : "",
    nModels: r ? modelCounts(r).total : 19, nTests: r?.verdict.length ?? 0 } : null;
  const post = keys.findIndex((k) => k > "2021Q3");
  return (
    <div className="home4 home5">
      <div id="hero"><HeroRewind data={hero} /></div>
      {!m && !loading && <div className="h4-wait" style={{ margin: 40 }}>Satellite imagery is unavailable: the map index (maps.json) could not be loaded.</div>}
      <ChapterNav items={CHAPTERS} startAfter="hero" />
      {m && <ScrollFilm id="c-landscape" kicker="Chapter 01 · The record" title={<>Eight years of one marsh, <em>one quarter at a time.</em></>}
        frames={keys.map((k) => ({ src: layerURL(ST, `obs_rgb_${k}.png`), filter: TC }))} labels={keys.map((k) => quarterLabel(k))} event={post >= 0 ? post : undefined}
        eventLabel="Ida" coords="Barataria Bay · 29.45°N 90.70°W · Sentinel-2 10 m" note="Every cloud-masked quarterly composite in the record. Keep scrolling: the storm arrives." />}
      {m && <Rewind m={m} r={r} />}
      {m && <Spotlight id="c-lens" kicker="Chapter 03 · Look through it" title={<>Hold the lens over the marsh. <em>See the world without Ida.</em></>}
        body="Outside the circle: the greenness the satellite measured just after landfall. Inside: SimVP's estimate of the same pixels had the storm never come. Estimated, never observed."
        base={{ src: layerURL(ST, "observed/ida/ndvi_L0.png"), under: { src: layerURL(ST, `obs_rgb_${preKey}.png`), filter: DIM } }} baseLabel="NDVI · Sep 2021"
        reveal={{ src: layerURL(ST, cfPath("simvp", "ida", "cf_ndvi", 0)), under: { src: layerURL(ST, `obs_rgb_${preKey}.png`), filter: DIM } }} revealLabel="no-storm world" />}
      <Question />
      {m && fl && r && <DotDiptych id="c-verdicts" kicker="Chapter 05 · The verdicts" title={<>Same method, two storms. <em>Only one holds.</em></>}
        left={{ src: layerURL(ST, cfPath("simvp", "ida", "deficit", 0)), name: "Ida · Barataria Bay · 10 m", stat: `${timePlacebo(r, { event: "ida", stat: "lead0" }).pass}/${timePlacebo(r, { event: "ida", stat: "lead0" }).n}`,
          label: "beat fake hurricanes at landfall", stamp: { text: "HOLDS", tone: "pass" } }}
        right={{ src: layerURL("everglades_B", cfPath("simvp", "irma", "deficit", 0)), name: "Irma · Everglades · 30 m", stat: `ρ ${fmt(trackRho(r, "irma").median, 2, true)}`,
          label: "damage grows away from the track", stamp: { text: "REJECTED", tone: "fail" } }} />}
      {r && <Evidence r={r} />}
      <Investigation r={r} />
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ the rewind, as a scene */
function Rewind({ m, r }: { m: HdSite; r: Results | null }) {
  const pre = imageKeys(m).filter((k) => k < "2021Q3").slice(-1)[0];
  const d = (id: string) => r?.attribution.find((a) => a.event === "ida" && a.track === "A" && a.stat === "lead 0" && a.model === id)?.deficit;
  const U = { src: layerURL(ST, `obs_rgb_${pre}.png`), filter: DIM };
  const steps: Step[] = [
    { shot: { src: layerURL(ST, `obs_rgb_${pre}.png`), filter: TC }, tag: "obs", hud: `${quarterLabel(pre)} · before`, kicker: "Chapter 02 · The rewind", title: <>The marsh, <em>before.</em></>, body: "Barataria Bay the quarter before Ida, from Sentinel-2." },
    { shot: { src: layerURL(ST, "observed/ida/ndvi_L0.png"), under: U }, fx: "scan", tag: "obs", hud: "Sep 2021 · just after landfall", title: <>What the satellite <em>saw</em> after.</>, body: "Greenness (NDVI) of every scored wetland pixel in the weeks after landfall." },
    { shot: { src: layerURL(ST, cfPath("simvp", "ida", "cf_ndvi", 0)), under: U }, fx: "iris", tag: "mdl", hud: "SimVP · no-storm forecast", title: <>What it would have been, <em>without Ida.</em></>, body: "A network that only saw the years before the storm forecasts each pixel forward. Never observed: estimated." },
    { shot: { src: layerURL(ST, cfPath("simvp", "ida", "deficit", 0)), under: U }, fx: "wipe", tag: "drv", hud: "Deficit = forecast − observed", title: <>The gap is the <em>damage estimate.</em></>, big: { value: fmt(d("simvp"), 3, true), label: "NDVI, area mean · SimVP" }, body: "Orange: less green than expected." },
    { shot: { src: layerURL(ST, cfPath("synth_control", "ida", "deficit", 0)), under: U }, fx: "wipe", tag: "drv", hud: "Synthetic control · deficit", title: <>Another model, <em>another answer.</em></>, big: { value: fmt(d("synth_control"), 3, true), label: "NDVI · synthetic control" }, body: "Ten models, ten estimates. Which ones deserve belief is what the tests decide." },
  ];
  return <ScrollScene id="c-reconstruction" steps={steps} coords="29.35–29.55°N · 90.58–90.82°W" />;
}

function Hero({ m, r, failed }: { m?: HdSite; r: Results | null; failed?: boolean }) {
  const [mode, setMode] = useState<"time" | "model">("time");
  const keys = m ? imageKeys(m) : [];
  const before = keys.includes("2021Q2") ? "2021Q2" : keys.filter((k) => k < "2021Q3").slice(-1)[0];
  const after = keys.includes("2021Q4") ? "2021Q4" : keys.find((k) => k > "2021Q3");
  const sb = m ? scaleBar(m) : null;
  const S = (f: string) => (m ? layerSrc(m, ST, f) : null);
  const b = before ? S(`obs_rgb_${before}.png`) : null, a = after ? S(`obs_rgb_${after}.png`) : null;
  const cf = S(cfPath("simvp", "ida", "cf_ndvi", 0)), ob = S("observed/ida/ndvi_L0.png");
  const maxW = Math.max(b?.maxW ?? 745, a?.maxW ?? 745);
  const mc = r ? modelCounts(r) : null;
  return (
    <section id="hero" className="h4 env-night" aria-label="The research question">
      <div className="h4-grid frame wide">
        <div className="h4-copy">
          <p className="t-label label-rule">Hurricane Ida · Barataria Bay, Louisiana · 29 Aug 2021</p>
          <h1 className="t-display">What would these wetlands look like if the hurricane had <em>never happened?</em></h1>
          <p className="t-lede">Satellites recorded the marsh before and after Ida. EcoRewind estimates a third picture that nobody could photograph,
            then tries to prove that estimate wrong.</p>
          <div className="h4-cta">
            <button className="ctl primary round" onClick={() => document.getElementById("c-event")?.scrollIntoView({ behavior: "smooth" })}>Follow the investigation</button>
            <Link className="ctl round ghost" to="/explore">Open the atlas →</Link>
          </div>
          <dl className="h4-meta">
            <div><dt className="t-label">Landfall</dt><dd>Category 4, Port Fourchon<br /><span className="mono">16:55 UTC · 130 kt · 931 mb</span></dd></div>
            <div><dt className="t-label">Record</dt><dd>{keys.length || "—"} quarterly composites<br /><span className="mono">{keys[0] ?? ""} – {keys[keys.length - 1] ?? ""}</span></dd></div>
            <div><dt className="t-label">Models</dt><dd>{mc ? `${mc.total} trained` : "—"}<br /><span className="mono">{mc ? `${mc.primary} primary · ${mc.total - mc.primary} variants` : ""}</span></dd></div>
          </dl>
        </div>
        <figure className="h4-plate" style={{ maxWidth: `min(100%, ${Math.round(maxW * 1.2)}px)` }}>
          <div className="h4-modes ctl-group" role="group" aria-label="What the lens compares">
            <button className="ctl sm" aria-pressed={mode === "time"} onClick={() => setMode("time")}>Before · after</button>
            <button className="ctl sm" aria-pressed={mode === "model"} onClick={() => setMode("model")}>Model · observed</button>
          </div>
          <div className="h4-lens">
            {mode === "time" && b && a && <Lens eager slant={0.06} initial={0.52} sizes="(min-width: 1100px) 55vw, 100vw"
              left={{ ...b, kind: "obs", label: quarterLabel(before!), filter: TC, alt: `Sentinel-2 true colour, ${before}` }}
              right={{ ...a, kind: "obs", label: quarterLabel(after!), filter: TC, alt: `Sentinel-2 true colour, ${after}` }} />}
            {mode === "model" && cf && ob && b && <Lens slant={0.06} initial={0.5} sizes="(min-width: 1100px) 55vw, 100vw" under={{ ...b, filter: DIM }}
              left={{ ...cf, kind: "mdl", label: "SimVP · no-storm forecast", alt: "SimVP counterfactual NDVI just after landfall" }}
              right={{ ...ob, kind: "obs", label: "Observed · Sep 2021", alt: "Observed NDVI just after landfall" }} />}
            {!m && <div className="h4-wait" aria-busy={!failed}>{failed ? "Satellite imagery is unavailable: the map index (maps.json) could not be loaded." : "Loading Sentinel-2 composites…"}</div>}
          </div>
          <figcaption>
            <span className="mono">29.35–29.55°N · 90.58–90.82°W</span>
            {sb && <span className="h4-sb mono"><i style={{ width: `${Math.max(36, sb.frac * 260)}px` }} />{sb.bar} km</span>}
            <span>{mode === "time" ? "Sentinel-2 10 m top-of-atmosphere composites: the quarter before and the first full quarter after landfall. The seasons differ, so not all change is the storm."
              : "NDVI. Left: a model's estimate of the storm-free marsh, which was never observed. Right: what the satellite recorded. Each pixel is predicted by a model that never trained on its block."}</span>
            {b && !b.hd && <span className="dim">Shown at the standard web export ({b.maxW} px). Full 10 m imagery appears when the data build runs with <span className="mono">--hd</span>.</span>}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------------ 01 event */
function Event({ m }: { m?: MapSite }) {
  return (
    <section id="c-event" className="sec env-navy c4-event">
      <div className="frame wide split">
        <div className="stack">
          <p className="t-label label-rule">Chapter 01 · The event</p>
          <h2 className="t-title">A Category 4 storm crosses the <em>Barataria basin.</em></h2>
          <p className="t-body">Ida intensified over the Gulf and came ashore at Port Fourchon at 16:55 UTC on 29 August 2021 with 130-knot winds, then
            tracked north past the study area. The replay plots NOAA's best-track fixes exactly as recorded. Between fixes the position is interpolated,
            and the panel says so.</p>
          <p className="t-body dim" style={{ fontSize: 14 }}>The study area covers 22 km of <i>Spartina</i> salt marsh, open water and bayou ridges, mapped every
            quarter from 2015 to 2023 by Sentinel-2 (10 m) and from 2013 by Landsat/Sentinel-2 HLS (30 m).</p>
        </div>
        <StormReplay storm="ida" m={m} siteName="Barataria Bay" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------------ 02 landscape */
function Landscape({ m }: { m: HdSite }) {
  const keys = imageKeys(m);
  const q4 = keys.filter((k) => k.endsWith("Q4"));
  const a = q4.includes("2021Q4") ? "2021Q4" : q4[q4.length - 1];
  const [b, setB] = useState(q4.includes("2020Q4") ? "2020Q4" : q4[0]);
  const S = (k: string) => layerSrc(m, ST, `obs_ndvi_${k}.png`);
  return (
    <section id="c-landscape" className="sec env-night c4-land">
      <div className="frame wide">
        <div className="c4-head">
          <p className="t-label label-rule">Chapter 02 · The landscape</p>
          <h2 className="t-title">Same season, <em>different years.</em></h2>
          <p className="t-lede">Comparing autumn with autumn removes the marsh's seasonal rhythm. It does not remove ordinary year-to-year change, which the
            strip of earlier autumns makes visible. Choose any one of them to compare with the autumn after Ida.</p>
        </div>
        <div className="c4-land-grid">
          <figure className="c4-land-lens">
            <Lens initial={0.5} sizes="(min-width: 1100px) 62vw, 100vw"
              left={{ ...S(b), kind: "obs", label: quarterLabel(b), alt: `Observed NDVI ${b}` }}
              right={{ ...S(a), kind: "obs", label: `${quarterLabel(a)} · after Ida`, alt: `Observed NDVI ${a}` }} />
            <figcaption className="dim">Observed <Term k="ndvi">NDVI</Term>, Sentinel-2 10 m <Term k="toa">TOA</Term>. Brown: bare, sparse or water; green: dense vegetation.</figcaption>
          </figure>
          <ol className="c4-years" aria-label="October–December composites, every year">{q4.map((k) => <li key={k}>
            <button className={`c4-year ${k === b ? "on" : ""} ${k === a ? "after" : ""}`} disabled={k === a} onClick={() => setB(k)} aria-pressed={k === b}
              aria-label={k === a ? `${k}, after Ida (right side)` : `Compare ${k}`}>
              <img src={layerURL(ST, `obs_rgb_${k}.png`)} alt="" loading="lazy" style={{ filter: TC }} /><span className="mono">{k.slice(0, 4)}</span>{k === a && <em>after Ida</em>}</button></li>)}</ol>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------------ 03 question */
function Question() {
  const { data: px } = usePixels(ST);
  const [pick, setPick] = useState<number | null>(null);
  const model = "simvp";
  // a typical pixel, chosen by rule: SimVP lead-0 deficit closest to the median over all sampled pixels with data
  const typical = useMemo(() => {
    const c = px?.cf[model]?.ida; if (!px || !c) return null;
    const j = c.keys.findIndex((k) => k.includes("POST")), oi = px.keys.indexOf(c.keys[j]);
    const ok: [number, number][] = [];
    px.r.forEach((_, i) => { const q = c.q50[i]?.[j], o = px.observed[i]?.[oi]; if (q != null && o != null) ok.push([q - o, i]); });
    if (!ok.length) return null;
    const med = [...ok].sort((x, y) => x[0] - y[0])[ok.length >> 1][0];
    return ok.reduce((p, q) => (Math.abs(q[0] - med) < Math.abs(p[0] - med) ? q : p))[1];
  }, [px]);
  const i = pick ?? typical;
  const s = px && i != null ? pixelSeries(px, i, "ida") : null;
  return (
    <section id="c-question" className="sec env-paper c4-q">
      <div className="frame">
        <p className="t-label label-rule">Chapter 04 · The question</p>
        <p className="c4-pull">How much of that change <em>was the hurricane?</em></p>
        <div className="split even c4-q-grid">
          <div className="stack t-body">
            <p>To answer, you need the marsh as it would have been <i>without</i> Ida. That world was never observed and never can be. EcoRewind estimates it:
              models that have only seen the years before the storm forecast each pixel forward. That forecast is the <Term k="counterfactual">counterfactual</Term>.</p>
            <p>The <Term k="deficit">deficit</Term> is the counterfactual minus the observation. A positive deficit means the marsh was less green than the models
              expected. It is only as good as the forecast, so it is trusted only once it has survived tests designed to break it.</p>
          </div>
          <figure className="c4-pixel">
            {s ? <PixelChart s={s} model={model} /> : <div className="sr-empty" aria-busy="true">Loading sampled pixel histories…</div>}
            <figcaption>
              <span>One sampled wetland pixel{pick == null ? ", chosen by rule: its SimVP deficit at landfall is the median of the 3,000-pixel sample" : ", drawn at random"}.
                Dots: observed NDVI. Dashed line and band: SimVP's forecast and its q10–q90 range. Illustration, not a published estimate.</span>
              <button className="ctl sm" onClick={() => px && setPick(Math.floor(Math.random() * px.r.length))}>Show another pixel</button>
              <Kind k="precomputed" />
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

function PixelChart({ s, model }: { s: ReturnType<typeof pixelSeries>; model: string }) {
  const W = 640, H = 300, L = 40, R = 12, T = 14, B = 40;
  const n = s.keys.length, X = (i: number) => L + (i / Math.max(1, n - 1)) * (W - L - R);
  const mm = s.models[model];
  const vals = [...s.obs, ...(mm?.q10 ?? []), ...(mm?.q90 ?? [])].filter((v): v is number => v != null);
  const lo = Math.floor(Math.min(...vals) * 10) / 10, hi = Math.ceil(Math.max(...vals) * 10) / 10;
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const seg = (a: (number | null)[]) => a.reduce((p, v, i) => (v == null ? p : p + (p && a[i - 1] != null ? "L" : "M") + `${X(i).toFixed(1)},${Y(v).toFixed(1)}`), "");
  const band = mm ? mm.q10.map((v, i) => (v != null && mm.q90[i] != null ? i : -1)).filter((i) => i >= 0) : [];
  const lf = s.landfall, d = mm && lf >= 0 && mm.q50[lf] != null && s.obs[lf] != null ? mm.q50[lf]! - s.obs[lf]! : null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pxc" role="img" aria-label={`NDVI history of one pixel with the ${meta(model).name} counterfactual; deficit at landfall ${fmt(d, 3, true)}`}>
      {[lo, (lo + hi) / 2, hi].map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="pxc-g" /><text x={L - 6} y={Y(v) + 4} textAnchor="end" className="pxc-t">{v.toFixed(2)}</text></g>)}
      {s.keys.map((k, i) => k.endsWith("Q1") && <text key={k} x={X(i)} y={H - B + 16} textAnchor="middle" className="pxc-t">{k.slice(0, 4)}</text>)}
      {lf >= 0 && <><line x1={X(lf)} x2={X(lf)} y1={T} y2={H - B} className="pxc-lf" /><text x={X(lf) + 6} y={T + 10} className="pxc-lft">landfall</text></>}
      {band.length > 1 && <polygon className="pxc-band" points={[...band.map((i) => `${X(i)},${Y(mm!.q90[i]!)}`), ...band.slice().reverse().map((i) => `${X(i)},${Y(mm!.q10[i]!)}`)].join(" ")} />}
      {mm && <path d={seg(mm.q50)} className="pxc-cf" />}
      <path d={seg(s.obs)} className="pxc-obs" />
      {s.obs.map((v, i) => v != null && <circle key={i} cx={X(i)} cy={Y(v)} r={2.6} className="pxc-dot" />)}
      {d != null && <g><line x1={X(lf) + 14} x2={X(lf) + 14} y1={Y(mm!.q50[lf]!)} y2={Y(s.obs[lf]!)} className="pxc-def" />
        <text x={X(lf) + 20} y={(Y(mm!.q50[lf]!) + Y(s.obs[lf]!)) / 2 + 4} className="pxc-dt">deficit {fmt(d, 3, true)}</text></g>}
      <text x={L} y={H - 6} className="pxc-t">NDVI (unitless) · quarterly</text>
    </svg>
  );
}

/* ------------------------------------------------------------------------------------------------ 04 reconstruction */
function Reconstruction({ m, r }: { m: HdSite; r: Results | null }) {
  const under = imageKeys(m).filter((k) => k < "2021Q3").slice(-1)[0];
  const [model, setModel] = useState("simvp");
  const ids = ["synth_control", "climatology", "simvp", "convlstm"].filter((id) => m.layers[cfPath(id, "ida", "deficit", 0)]);
  const S = (f: string) => layerSrc(m, ST, f);
  const a = r?.attribution.find((x) => x.event === "ida" && x.site === "mississippi" && x.track === "A" && x.stat === "lead 0" && x.model === model);
  return (
    <section id="c-reconstruction" className="sec env-night c4-rec">
      <div className="frame wide">
        <div className="c4-rec-head">
          <div>
            <p className="t-label label-rule">Chapter 04 · The reconstruction</p>
            <h2 className="t-title">The marsh without Ida, <em>as estimated by {meta(model).name}.</em></h2>
          </div>
          <ol className="c4-steps">
            <li><b>Forecast from the past only.</b> Each model sees the quarters before landfall and predicts the next ones.</li>
            <li><b>Never on its own pixels.</b> Every pixel is predicted by a copy of the model trained without its <Term k="blocking">3.84 km block</Term>.</li>
            <li><b>With calibrated error.</b> <Term k="conformal">Split-conformal</Term> 90 % intervals, calibrated on storm-free years.</li>
          </ol>
        </div>
        <div className="c4-rec-grid">
          <figure>
            <Lens initial={0.5} sizes="(min-width: 1100px) 46vw, 100vw" under={{ ...S(`obs_rgb_${under}.png`), filter: DIM }}
              left={{ ...S(cfPath(model, "ida", "cf_ndvi", 0)), kind: "mdl", label: "no-storm forecast", alt: `${meta(model).name} counterfactual NDVI` }}
              right={{ ...S("observed/ida/ndvi_L0.png"), kind: "obs", label: "observed · Sep 2021", alt: "Observed NDVI just after landfall" }} />
            <figcaption className="dim">NDVI just after landfall. Gaps are fold buffers, non-wetland pixels and cloud.</figcaption>
          </figure>
          <figure className="c4-def mdl">
            <div className="c4-def-img">
              <img src={S(`obs_rgb_${under}.png`).src} alt="" style={{ filter: DIM }} loading="lazy" />
              <img src={S(cfPath(model, "ida", "deficit", 0)).src} alt={`${meta(model).name} deficit map just after landfall`} loading="lazy" />
              <span className="tag tl drv-t">Derived · counterfactual − observed</span>
            </div>
            <figcaption>
              <div className="ramp4"><i style={{ background: gradientCSS("deficit") }} /><span className="mono">−0.3 greener than expected</span><span className="mono">+0.3 less green</span></div>
              <span>Area mean for this model: <b className="mono">{a ? `${fmt(a.deficit, 3, true)} NDVI` : "—"}</b> (published, Louisiana 10 m, just after landfall).</span>
            </figcaption>
          </figure>
        </div>
        <div className="c4-models" role="group" aria-label="Choose the model">{ids.map((id) => <button key={id} className="ctl sm" aria-pressed={id === model} onClick={() => setModel(id)}>{meta(id).name}</button>)}
          <span className="dim">Four of the ten mapped models. All ten are in the <Link to="/explore">atlas</Link>.</span></div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------------ 05 evidence */
function Evidence({ r }: { r: Results }) {
  const P = timePlacebo(r, { stat: "primary" }), Sx = timePlacebo(r, { stat: "lead0" });
  const iP = timePlacebo(r, { event: "ida", stat: "primary" }), i0 = timePlacebo(r, { event: "ida", stat: "lead0" });
  const sI = spacePlacebo(r, "ida"), sR = spacePlacebo(r, "irma"), rI = trackRho(r, "ida"), rR = trackRho(r, "irma");
  const lasting = deficitRange(r, "ida", "leads 1-3", "A", true);
  const row = (label: string, rows: { pass: boolean; model: string; site: string; track: string }[], note: string) => <div className="ev4-row">
    <div className="ev4-l"><b>{label}</b><span>{note}</span></div>
    <div className="ev4-dots" role="img" aria-label={`${rows.filter((x) => x.pass).length} of ${rows.length} pass`}>{rows.map((x, k) =>
      <i key={k} className={x.pass ? "p" : "f"} title={`${meta(x.model).short} · ${x.site === "mississippi" ? "LA" : "FL"} ${x.track === "A" ? "10 m" : "30 m"} · ${x.pass ? "pass" : "fail"}`} />)}</div>
    <div className="ev4-n t-num">{rows.filter((x) => x.pass).length}<span>/{rows.length}</span></div></div>;
  return (
    <section id="c-evidence" className="sec env-paper c4-ev">
      <div className="frame">
        <div className="split">
          <div className="stack">
            <p className="t-label label-rule">Chapter 06 · Every test</p>
            <h2 className="t-title">A real mark at landfall. <em>No lasting one.</em> Irma does not hold up.</h2>
            <p className="t-body">Each square is one model family at one site and resolution, tested against fake hurricanes in calm years. Filled: the storm's
              deficit beats the 95th percentile of the fakes. The pre-registered test looks at quarters 1–3; the landfall window was added later as a
              secondary analysis. The two disagree.</p>
          </div>
          <div className="ev4">
            {row("Pre-registered · quarters 1–3", P.rows, "primary statistic, both storms")}
            {row("Secondary · just after landfall", Sx.rows, "amendment A2, both storms")}
            <dl className="ev4-facts">
              <div><dt>Ida, primary</dt><dd className="mono">{iP.pass}/{iP.n}</dd></div><div><dt>Ida, landfall</dt><dd className="mono">{i0.pass}/{i0.n}</dd></div>
              <div><dt>Space placebo, Ida · Irma</dt><dd className="mono">{sI.pass}/{sI.n} · {sR.pass}/{sR.n}</dd></div>
              <div><dt>ρ with track distance, Ida · Irma</dt><dd className="mono">{fmt(rI.median, 2, true)} · {fmt(rR.median, 2, true)}</dd></div>
              <div><dt>Lasting deficit, placebo-passing models</dt><dd className="mono">{fmt(lasting.min, 3, true)} … {fmt(lasting.max, 3, true)}</dd></div>
            </dl>
            <p className="dim" style={{ fontSize: 12.5 }}>Counts exclude the post-hoc neighbour model (amendment A5). Source: results.json through <span className="mono">lib/claims.ts</span>.</p>
          </div>
        </div>
        <div className="c4-ii"><IdaIrma r={r} compact /></div>
        <Link className="ctl" to="/evidence">Inspect every test →</Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------------ 06 investigation */
function Investigation({ r }: { r: Results | null }) {
  const mc = r ? modelCounts(r) : null;
  const items: [string, string, string, string][] = [
    ["/explore", "Atlas", "Every quarter, every model, every layer, on the map. Compare forecasts with observations pixel by pixel.", "Explore"],
    ["/lab", "Lab", "Refit the baselines on any series, or run a trained network on this device and inspect the result.", "Instrument"],
    ["/evidence", "Evidence", "Primary and secondary tests, placebos in time and space, uncertainty, and every negative result.", "Investigation"],
    ["/models", "Models", `${mc ? `${mc.total} trained models (${mc.primary} primary, ${mc.total - mc.primary} variants)` : "The trained models"}, each with the question it answers.`, "Catalogue"],
    ["/pipeline", "Pipeline", "From satellite composites to an 18-channel tensor to a verdict, stage by stage.", "Method"],
    ["/reports", "Reports", "Phase reports, the pre-registration and every amendment, readable in place.", "Archive"],
  ];
  return (
    <section id="c-investigation" className="sec env-navy c4-inv">
      <div className="frame">
        <p className="t-label label-rule">Chapter 06 · The investigation</p>
        <h2 className="t-title">Now <em>challenge it</em> yourself.</h2>
        <ol className="inv-list">{items.map(([to, t, d, k], i) => <li key={to}><Link to={to}>
          <span className="mono">{String(i + 1).padStart(2, "0")}</span><b>{t}</b><span className="inv-d">{d}</span><span className="t-label">{k} →</span></Link></li>)}</ol>
      </div>
    </section>
  );
}
