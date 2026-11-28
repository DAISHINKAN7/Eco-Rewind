// Pipeline explorer: the implemented workflow, stage by stage, with the real data structures. Channel names, counts and
// order come from src/ecorewind/data/masks.py (cube) and src/ecorewind/models/deep/trainer.py (model input).
import { ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { fmt, Results, useMaps, useResults } from "../lib/data";
import { imageKeys, layerURL } from "../lib/explore";
import { coverageRange, modelCounts, timePlacebo } from "../lib/claims";
import { Term } from "../components/ui";
import { useProgress } from "../components/Cinema";

const GH = "https://github.com/DAISHINKAN7/EcoRewind2/blob/main/";
const CUBE = ["Blue", "Green", "Red", "NIR", "SWIR1", "SWIR2", "NDVI", "NDWI", "NDMI", "VV", "VH", "VH/VV"];
const VALUES = ["NDVI", "NDMI", "NDWI", "VV", "VH"];
const STATIC = ["elevation_m", "coast_dist_m", "lc_tree", "lc_grass", "lc_water", "lc_herb_wetland", "lc_mangrove", "lc_other"];
type Stage = { id: string; t: string; io: [string, string, string]; struct: string; code: string; note: ReactNode; vis?: "film" | "cube" | "chan" | "folds" | "zoo" | "cov" | "tests" | "out" };

export default function Pipeline() {
  const { data: r } = useResults();
  const mc = r ? modelCounts(r) : null;
  const [c0, c1] = r ? coverageRange(r) : [NaN, NaN];
  const P = r ? timePlacebo(r, { stat: "primary" }) : null;
  const STAGES: Stage[] = [
    { id: "acquire", t: "Acquire", io: ["Sentinel-2 (TOA), Landsat + Sentinel-2 HLS, Sentinel-1 GRD", "Cloud-masked quarterly medians in Google Earth Engine; the storm quarter is split into pre- and post-landfall partials", "Cloud-optimised GeoTIFFs, 10 m and 30 m, on nested UTM grids"],
      struct: "320 rasters · 96.6 EECU-hours", code: "gee/", vis: "film",
      note: <>Sentinel-2 uses Cloud Score+ ≥ 0.6 per pixel and <Term k="toa">top-of-atmosphere</Term> reflectance for the whole series (surface reflectance lacks about half the pre-2017 scenes); <Term k="hls">HLS</Term> uses Fmask; radar is a per-pixel mean in linear power.</> },
    { id: "audit", t: "Audit", io: ["Every exported file", "Checks grid identity, square pixels, every period present, valid radar, no NDVI = −1 artefacts", "A pass/fail gate before anything is built"],
      struct: "Phase 0 gate: PASS", code: "scripts/audit_exports.py",
      note: "The audit is where v1's wrong Louisiana study area, broken radar export and a synthetic Everglades quarter were caught." },
    { id: "cube", t: "Cube", io: ["Quarterly GeoTIFFs", "Stack into a time × channel × row × column array, with a validity mask per channel (an index is valid only where its inputs are)", "Zarr data cube"],
      struct: "(T, 12, H, W) · Louisiana 10 m: 33 × 12 × 2238 × 2235", code: "src/ecorewind/data/cube.py", vis: "cube",
      note: "Twelve channels: six reflectance bands, three indices and three radar channels." },
    { id: "inputs", t: "Model input", io: ["The cube, the static layers, a training mask", "Select 5 values, robust-normalise with training pixels, fill gaps with the pixel's same-season mean, add a validity mask per value and 8 static layers", "One tensor per patch"],
      struct: "(8 quarters, 18 channels, 64, 64)", code: "src/ecorewind/models/deep/trainer.py", vis: "chan",
      note: "Targets are never gap-filled: a model is only ever scored on real observations." },
    { id: "folds", t: "Spatial folds", io: ["Pixel table and block grid", "3.84 km blocks assigned whole to 5 folds, stratified by wetland share and an exposure proxy; 640 m buffers removed", "Train / calibration / test roles per split"],
      struct: "5 folds · blocks nest at 10 m and 30 m", code: "scripts/make_folds.py", vis: "folds",
      note: <>Fold k is scored, fold k+1 calibrates the intervals, the rest train. This is what replaced v1's leaky random split (<Link to="/evidence#design">evidence</Link>).</> },
    { id: "train", t: "Train", io: ["Pre-cutoff history of each split", "Six statistical baselines on CPU; three networks on Colab T4s, early-stopped on validation NDVI R²; seven ablations, two transfers, one post-hoc variant", "Forecasts with q10 / q50 / q90 per lead"],
      struct: mc ? `${mc.total} trained · ${mc.primary} primary · ${mc.total - mc.primary} variants` : "—", code: "src/ecorewind/models/", vis: "zoo",
      note: <>The pre-registration fixed T_in = 8 quarters and the stopping rule (validation R², never loss alone). See every model in <Link to="/models">Models</Link>.</> },
    { id: "calibrate", t: "Calibrate", io: ["Raw quantile forecasts", "Split-conformal widening using calibration-fold pixels in the storm-free placebo windows", "90 % prediction intervals"],
      struct: `achieved coverage ${fmt(c0, 3)}–${fmt(c1, 3)}`, code: "src/ecorewind/eval/conformal.py", vis: "cov",
      note: <><Term k="conformal">Split-conformal</Term> intervals describe forecast error in calm conditions. They do not measure certainty about storm damage.</> },
    { id: "test", t: "Test and attribute", io: ["Event and placebo forecasts", "Deficit = counterfactual − observed; placebo in time (A4 rule), placebo in space, HURDAT2 rank correlations", "Verdicts, attribution spread, external evidence"],
      struct: P ? `primary placebo test: ${P.pass}/${P.n} pass` : "—", code: "scripts/placebo_verdict.py", vis: "tests",
      note: <>Every rule was written down first; later changes are logged amendments. The verdicts are in <Link to="/evidence">Evidence</Link>.</> },
    { id: "publish", t: "Publish", io: ["Run outputs", "Colourise and downsample map layers; sample 3,000 pixels; export three networks to ONNX; build this site", "Static files: maps, samples, ONNX, results.json"],
      struct: "maps at ≤ 1100 px (optional --hd full-resolution WebP)", code: "scripts/build_web_data.py", vis: "out",
      note: "Everything on this site is generated by these scripts from the run outputs. Nothing between stages is done by hand." },
  ];
  const [i, setI] = useState(3);
  const s = STAGES[i];
  return (
    <div className="pl6">
      <header className="env-night pl6-head">
        <div className="frame wide">
          <p className="t-label label-rule">Pipeline · the method</p>
          <h1 className="t-display">From raw orbits <em>to a verdict.</em></h1>
          <p className="t-lede">Nine stages, each a script in the repository and each reproducible on free or cheap cloud compute. Choose a stage to see what goes in,
            what happens to it and what comes out.</p>
          <ol className="pl6-rail" role="tablist" aria-label="Pipeline stages">{STAGES.map((x, k) => <li key={x.id}>
            <button role="tab" aria-selected={k === i} aria-controls="pl6-panel" id={`tab-${x.id}`} className={k === i ? "on" : k < i ? "done" : ""} onClick={() => setI(k)}
              onKeyDown={(e) => { if (e.key === "ArrowRight") setI(Math.min(STAGES.length - 1, k + 1)); if (e.key === "ArrowLeft") setI(Math.max(0, k - 1)); }}>
              <span className="mono">{String(k + 1).padStart(2, "0")}</span><b>{x.t}</b></button></li>)}</ol>
        </div>
      </header>
      <CubeScene />
      <section className="env-night pl6-stage" id="pl6-panel" role="tabpanel" aria-labelledby={`tab-${s.id}`}>
        <div className="frame wide">
          <div className="pl6-top"><h2 className="t-title"><span className="mono">{String(i + 1).padStart(2, "0")}</span> {s.t}</h2>
            <a className="ctl sm" href={GH + s.code} target="_blank" rel="noreferrer">{s.code} ↗</a></div>
          <div className="pl6-io">{(["Input", "Transformation", "Output"] as const).map((h, k) => <div key={h} className={`pl6-io-c c${k}`}><span className="t-label">{h}</span><p>{s.io[k]}</p></div>)}</div>
          <p className="pl6-struct mono">{s.struct}</p>
          <div className="pl6-vis" key={s.id}>{r && <Visual kind={s.vis} r={r} />}</div>
          <p className="t-body pl6-note">{s.note}</p>
          <div className="pl6-nav"><button className="ctl sm" disabled={i === 0} onClick={() => setI(i - 1)}>← {STAGES[i - 1]?.t ?? ""}</button>
            <button className="ctl sm" disabled={i === STAGES.length - 1} onClick={() => setI(i + 1)}>{STAGES[i + 1]?.t ?? ""} →</button></div>
        </div>
      </section>
      {r && <Compute r={r} />}
    </div>
  );
}

function Visual({ kind, r }: { kind?: Stage["vis"]; r: Results }) {
  const { data: maps } = useMaps();
  const m = maps?.mississippi_A;
  if (kind === "chan") return <ChannelExplorer />;
  if (kind === "film" && m) return <div className="pl6-film">{imageKeys(m).filter((_, k) => k % 3 === 0).map((k) => <figure key={k}><img src={layerURL("mississippi_A", `obs_rgb_${k}.png`)} alt={`Composite ${k}`} loading="lazy" style={{ filter: "url(#tc)" }} /><figcaption className="mono">{k}</figcaption></figure>)}</div>;
  if (kind === "cube") return <div className="pl6-cube" aria-label="Twelve cube channels">{CUBE.map((c, k) => <span key={c} style={{ ["--k" as string]: k }}><b>{c}</b></span>)}<em className="mono">T × 12 × H × W</em></div>;
  if (kind === "folds") return <div className="pl6-roles">{["Test · fold k", "Calibration · fold k+1", "Training · the other three"].map((t, k) => <span key={t} className={`r${k}`}>{t}</span>)}<span className="r3">640 m buffer · excluded</span></div>;
  if (kind === "zoo") { const mc = modelCounts(r); return <div className="pl6-zoo">{([["Baselines", mc.baseline], ["Deep", mc.deep], ["Ablations", mc.ablation], ["Transfer", mc.transfer], ["Post hoc", mc.experimental]] as const).map(([k, n]) => <div key={k}><b className="t-num">{n}</b><span>{k}</span></div>)}</div>; }
  if (kind === "cov") return <div className="pl6-cov">{r.verdict.map((v, k) => <i key={k} style={{ left: `${((v.coverage - 0.85) / 0.08) * 100}%` }} title={v.coverage.toFixed(3)} />)}<em style={{ left: `${(0.05 / 0.08) * 100}%` }}>nominal 0.90</em><span className="mono a">0.85</span><span className="mono b">0.93</span></div>;
  if (kind === "tests") return <div className="pl6-tests">{r.verdict.map((v, k) => <i key={k} className={v.pass ? "p" : "f"} title={`${v.model} ${v.site} ${v.track} ${v.stat}: ${v.pass ? "pass" : "fail"}`} />)}<span className="dim">All {r.verdict.length} placebo-in-time verdicts, including the post-hoc model</span></div>;
  if (kind === "out") return <div className="pl6-out">{["maps.json", "layers/…/*.png", "pixels/*.json", "lab/*.onnx", "results.json", "tracks.json"].map((f) => <span key={f} className="mono">{f}</span>)}</div>;
  return null;
}

/** The actual construction of one network input from the cube, step by step. */
function ChannelExplorer() {
  const [step, setStep] = useState(4);
  const [arch, setArch] = useState<"conv" | "eco">("conv");
  const steps = ["12 cube channels", "select 5 values", "+ 5 validity masks", "+ 8 static layers", arch === "conv" ? "+ 4 season planes (inside)" : "season as embedding"];
  return <div className="chx">
    <div className="chx-ctl"><div className="ctl-group" role="group" aria-label="Construction step">{steps.map((t, k) => <button key={k} className="ctl sm" aria-pressed={step === k} onClick={() => setStep(k)}>{k + 1}. {t}</button>)}</div>
      <div className="ctl-group" role="group" aria-label="Architecture"><button className="ctl sm" aria-pressed={arch === "conv"} onClick={() => setArch("conv")}>ConvLSTM · SimVP</button>
        <button className="ctl sm" aria-pressed={arch === "eco"} onClick={() => setArch("eco")}>EcoTransformer</button></div></div>
    <div className="chx-grid">
      <div className="chx-col"><span className="t-label">Data cube · 12</span>{CUBE.map((c) => <span key={c} className={`chx-c ${step >= 1 ? (VALUES.includes(c.replace("/", "_")) || VALUES.includes(c) ? "sel" : "off") : ""}`}>{c}</span>)}</div>
      <div className="chx-arrow" aria-hidden>→</div>
      <div className="chx-col"><span className="t-label">Network input · {step >= 3 ? 18 : step === 2 ? 10 : step === 1 ? 5 : 0}{step >= 4 && arch === "conv" ? " (+4 inside = 22)" : ""}</span>
        {step >= 1 && VALUES.map((c, k) => <span key={c} className="chx-c v">{k} · {c}<em>robust z, gaps = same-season mean</em></span>)}
        {step >= 2 && VALUES.map((c, k) => <span key={c + "m"} className="chx-c m">{k + 5} · {c} valid<em>1 observed · 0 cloud / gap</em></span>)}
        {step >= 3 && STATIC.map((c, k) => <span key={c} className="chx-c s">{k + 10} · {c}<em>{c.startsWith("lc_") ? "WorldCover fraction" : "robust z, ±10"}</em></span>)}
        {step >= 4 && (arch === "conv" ? ["Q1", "Q2", "Q3", "Q4"].map((q) => <span key={q} className="chx-c q">season · {q}<em>one-hot, added inside the network</em></span>)
          : <span className="chx-c q">quarter-of-year<em>learned embedding on the time axis and horizon queries, not input channels</em></span>)}
      </div>
    </div>
    <p className="dim chx-note">Source: <span className="mono">masks.py CHANNELS</span>, <span className="mono">trainer.py OPTICAL/SAR/STATIC</span>, <span className="mono">nets.py season_planes</span>; test <span className="mono">tests/test_phase3.py</span> uses the same 18-channel layout.</p>
  </div>;
}

function Compute({ r }: { r: Results }) {
  const comp = r.compute.filter((c) => c.platform === "colab" && c.units && !isNaN(+String(c.units).replace("~", "")));
  if (!comp.length) return null;
  const u = (c: Record<string, string>) => +String(c.units).replace("~", ""), max = Math.max(...comp.map(u)), total = comp.reduce((a, c) => a + u(c), 0);
  return <section className="env-paper pl6-comp"><div className="frame wide split">
    <div className="stack"><p className="t-label label-rule">Compute budget</p><h2 className="t-title">{total.toFixed(0)} Colab compute units, <em>all logged.</em></h2>
      <p className="t-body">Per task, from <span className="mono">reports/compute_log.csv</span>. Earth Engine: {r.compute.find((c) => c.platform === "earth-engine")?.note ?? "—"}.</p></div>
    <div className="pl6-bars">{comp.map((c, k) => <div key={k}><span className="mono">{c.task}</span><i style={{ width: `${(u(c) / max) * 100}%` }} className={/t4|gpu|a100/i.test(c.hardware ?? "") ? "gpu" : ""} /><b className="mono">{u(c).toFixed(2)}</b></div>)}
      <p className="dim" style={{ fontSize: 12 }}><i className="gpu-k" /> GPU (T4) · <i className="cpu-k" /> CPU</p></div>
  </div></section>;
}

/** Real quarterly composites fly together into the data cube, then fan out into channels. Scroll-driven. */
function CubeScene() {
  const { data: maps } = useMaps();
  const m = maps?.mississippi_A;
  const [ref, p] = useProgress<HTMLElement>();
  if (!m) return null;
  const keys = imageKeys(m).filter((_, k) => k % 2 === 0).slice(0, 14);
  const a = Math.min(1, p / 0.45), b = Math.max(0, (p - 0.55) / 0.45), n = keys.length;
  return <section ref={ref} className="cube6" style={{ height: "300vh" }} aria-label="Quarterly composites stacked into a data cube">
    <div className="scene-pin">
      <div className="cube6-stage" style={{ transform: `rotateX(${58 - a * 6}deg) rotateZ(${-38 + a * 8 + b * 10}deg)` }}>
        {keys.map((k, i) => { const z = (i - n / 2) * (8 + (1 - a) * 90 + b * 26), x = (1 - a) * (i - n / 2) * 60;
          return <figure key={k} style={{ transform: `translate3d(${x}px, ${(1 - a) * (i % 3 - 1) * 70}px, ${z}px)`, opacity: 0.35 + 0.65 * (i / n) }}>
            <img src={layerURL("mississippi_A", `obs_rgb_${k}.png`)} alt="" style={{ filter: "url(#tc)" }} /><figcaption className="mono">{k}</figcaption></figure>; })}
      </div>
      <div className="scene-grade" aria-hidden /><div className="scene-grain" aria-hidden />
      <div className="cube6-cap"><p className="t-label label-rule">{b > 0.1 ? "Stage 03 · Cube" : "Stage 01 · Acquire"}</p>
        <h3>{b > 0.1 ? <>Stacked: <em>time × 12 channels × 2238 × 2235.</em></> : a < 0.95 ? <>33 quarters of orbits, <em>coming together.</em></> : <>One marsh, <em>one cube.</em></>}</h3>
        <p className="scene-body">{b > 0.1 ? "Six reflectance bands, three indices and three radar channels, each with its own validity mask." : "Cloud-masked quarterly composites from Sentinel-2, Landsat/HLS and Sentinel-1, exported from Earth Engine."}</p></div>
      <span className="tag tr obs-t scene-tag">Observed</span>
    </div>
  </section>;
}
