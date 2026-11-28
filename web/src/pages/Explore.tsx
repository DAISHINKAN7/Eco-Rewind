// The Atlas: a full-viewport Earth-observation instrument. The map is the page; everything else floats around it.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Stage, { Layer, UV, View, VIEW0, ZoomButtons } from "../components/Stage";
import QuarterRibbon from "../components/QuarterRibbon";
import { Icon, Kind, ShareLink, Term, Verdict } from "../components/ui";
import { TimeChart, ValueBars } from "../components/charts";
import { BASE, fmt, MapSite, quarterLabel, SITES, TRACKS, useMaps, useResults } from "../lib/data";
import { attrOf, cutoffLabel, isPlacebo, leadKey, verdictOf } from "../lib/derive";
import { cfPath, imageKeys, layerURL, modelsFor, nearestKey, nearestSample, pixelSeries, placeboCuts, sampleDeficits, skillAny, usePixels } from "../lib/explore";
import { FAM_LABEL, FAM_ORDER, famOf, meta, sortModels } from "../lib/models";
import { ensemble, Ens, EnsStat, gradientCSS, Kind as RKind, loadPixels, valueAt } from "../lib/raster";
import { fmtLL, scaleBar, uvToLonLat } from "../lib/geo";
import { downloadCard } from "../lib/resultCard";


type LayerId = "rgb" | "ndvi" | "obs" | "cf" | "deficit" | "width" | "sd";
type Mode = "map" | "lens" | "grid" | "ensemble";
const LAYERS: { id: LayerId; name: string; kind: "obs" | "mdl" | "drv"; unit: string; what: string; when: "any" | "lead"; r?: RKind }[] = [
  { id: "rgb", name: "True colour", kind: "obs", unit: "reflectance, display-stretched", what: "Quarterly cloud-masked median composite (Sentinel-2 TOA at 10 m; HLS at 30 m).", when: "any" },
  { id: "ndvi", name: "NDVI", kind: "obs", unit: "unitless, −1 … 1", what: "Vegetation greenness from the same composite. Brown: bare or water; green: dense vegetation.", when: "any", r: "ndvi" },
  { id: "obs", name: "Observed NDVI · evaluated pixels", kind: "obs", unit: "unitless", what: "The observations the models are scored against: wetland pixels outside fold buffers, at forecast quarters only.", when: "lead", r: "ndvi" },
  { id: "cf", name: "Counterfactual NDVI", kind: "mdl", unit: "unitless", what: "A model's estimate of the storm-free marsh. Never observed. Each pixel is predicted by a copy trained without its block.", when: "lead", r: "ndvi" },
  { id: "deficit", name: "Deficit", kind: "drv", unit: "NDVI, counterfactual − observed", what: "Positive (orange): less green than the model expected. Not by itself evidence of storm damage.", when: "lead", r: "deficit" },
  { id: "width", name: "Uncertainty · 90 % interval width", kind: "mdl", unit: "NDVI", what: "Width of the split-conformal interval, calibrated on storm-free years. Forecast error in calm conditions, not damage certainty.", when: "lead", r: "width" },
  { id: "sd", name: "Model disagreement σ", kind: "drv", unit: "NDVI", what: "Standard deviation of the deficit across all mapped models at this quarter.", when: "lead", r: "width" },
];
const L = (id: string) => LAYERS.find((l) => l.id === id) ?? LAYERS[0];
const TAGC = { obs: "obs-t", mdl: "mdl-t", drv: "drv-t" } as const;
const TAGL = { obs: "Observed", mdl: "Model output", drv: "Derived" } as const;
const DIM = "url(#tc) saturate(.45) brightness(.5)";

export default function Explore() {
  const [q, setQ] = useSearchParams();
  const set = (kv: Record<string, string | null>) => { const n = new URLSearchParams(q); for (const [k, v] of Object.entries(kv)) v == null ? n.delete(k) : n.set(k, v); setQ(n, { replace: true }); };
  const { data: r } = useResults();
  const { data: maps, loading: mapsLoading } = useMaps();
  const site = q.get("site") === "everglades" ? "everglades" : "mississippi";
  const track = q.get("track") === "A" || q.get("track") === "B" ? q.get("track")! : site === "mississippi" ? "A" : "B";
  const event = site === "mississippi" ? "ida" : "irma";
  const st = `${site}_${track}`, m = maps?.[st];
  const cuts = m ? [event, ...placeboCuts(m)].filter((c) => m.cutoffs[c]) : [event];
  const cut = cuts.includes(q.get("cut") ?? "") ? q.get("cut")! : event;
  const placebo = isPlacebo(cut);
  const mode = (["map", "lens", "grid", "ensemble"].includes(q.get("mode") ?? "") ? q.get("mode") : "map") as Mode;
  const layer = (LAYERS.some((l) => l.id === q.get("layer")) ? q.get("layer") : "deficit") as LayerId;
  const models = useMemo(() => (m ? sortModels(modelsFor(m, cut)) : []), [m, cut]);
  const model = models.includes(q.get("model") ?? "") ? q.get("model")! : models.includes("simvp") ? "simvp" : models[0] ?? "";
  const leads = m?.cutoffs[cut]?.leads ?? [];
  const fcKeys = leads.map((l) => leadKey(cut, l));
  const obsKeys = m ? imageKeys(m) : [];
  const ribbon = useMemo(() => [...new Set([...obsKeys, ...fcKeys])].sort((a, b) => a.localeCompare(b)), [obsKeys.join(), fcKeys.join()]);
  const quarter = ribbon.includes(q.get("q") ?? "") ? q.get("q")! : fcKeys[0] ?? obsKeys[obsKeys.length - 1] ?? "";
  const lead = leads[fcKeys.indexOf(quarter)];
  const hasLead = lead != null;
  const [view, setView] = useState<View>(VIEW0);
  const [cursor, setCursor] = useState<UV | null>(null);
  const pin: UV | null = (() => { const p = (q.get("pin") ?? "").split(",").map(Number); return p.length === 2 && p.every((v) => isFinite(v) && v >= 0 && v <= 1) ? [p[0], p[1]] : null; })();
  const setPin = (uv: UV | null) => set({ pin: uv ? `${uv[0].toFixed(4)},${uv[1].toFixed(4)}` : null });
  const [split, setSplit] = useState(0.5);
  const [imagery, setImagery] = useState(true);
  const [panel, setPanel] = useState<"none" | "layers" | "inspect">("none");          // mobile sheets
  const [play, setPlay] = useState(false);
  useEffect(() => { setView(VIEW0); }, [st]);
  useEffect(() => {
    if (!play) return;
    const t = setInterval(() => { const i = ribbon.indexOf(quarter); set({ q: ribbon[(i + 1) % ribbon.length] }); }, 900);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, quarter, ribbon.join()]);

  /** file for a layer at the selected quarter (null = not available, with a reason) */
  const fileOf = (id: LayerId, mid = model): { file: string | null; why?: string } => {
    if (!m) return { file: null };
    const ok = (f: string) => (m.layers[f] ? { file: f } : { file: null, why: "this layer was not exported for this setting" });
    if (id === "rgb" || id === "ndvi") return obsKeys.includes(quarter) ? ok(`obs_${id === "rgb" ? "rgb" : "ndvi"}_${quarter}.png`)
      : { file: null, why: "no regular composite for this quarter: the storm quarter is split into pre- and post-landfall partials" };
    if (!hasLead) return { file: null, why: `models forecast only the quarters after the ${placebo ? "fake landfall" : "landfall"}, ${quarterLabel(fcKeys[0] ?? "")} to ${quarterLabel(fcKeys[fcKeys.length - 1] ?? "")}` };
    if (id === "obs") return ok(`observed/${cut}/ndvi_L${lead}.png`);
    if (id === "sd") return ok(`disagreement/${cut}/sd_L${lead}.png`);
    return ok(cfPath(mid, cut, id === "cf" ? "cf_ndvi" : id === "deficit" ? "deficit" : "width", lead));
  };
  const underKey = m ? (obsKeys.includes(quarter) ? quarter : nearestKey(m, quarter)) : null;
  const under: Layer = imagery && m && underKey ? { src: layerURL(st, `obs_rgb_${underKey}.png`), filter: DIM, key: "under" } : null;
  const lay = (id: LayerId, mid = model): Layer => { const f = fileOf(id, mid).file; return f ? { src: layerURL(st, f), key: id + mid, filter: id === "rgb" ? "url(#tc)" : undefined } : null; };
  const stack = (id: LayerId, mid = model) => (id === "rgb" ? [lay("rgb", mid)] : [under, lay(id, mid)]);
  const lensA = (q.get("a") ?? "obs") as LayerId, lensB = (q.get("b") ?? "cf") as LayerId;

  // pixel read-out at the pin / cursor for every model layer of the current kind
  const probe = pin ?? cursor;
  const [bufs, setBufs] = useState<Record<string, Awaited<ReturnType<typeof loadPixels>>>>({});
  const probeFiles = useMemo(() => (probe && hasLead ? [...models.map((id) => fileOf(layer === "rgb" || layer === "ndvi" || layer === "obs" ? "deficit" : layer, id).file), fileOf("obs").file] : [])
    .filter((f): f is string => !!f), [!!probe, quarter, layer, models.join(), st]);
  useEffect(() => { let live = true; probeFiles.forEach((f) => { const u = layerURL(st, f); if (!(u in bufs)) loadPixels(u).then((p) => live && setBufs((b) => ({ ...b, [u]: p }))); }); return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probeFiles.join()]);
  const valAt = (f: string | null, k: RKind, uv: UV | null) => (f && uv ? valueAt(bufs[layerURL(st, f)] ?? null, k, uv[0], uv[1]) : null);

  const { data: px, loading: pxLoading } = usePixels(m ? st : null);
  const sdef = useMemo(() => sampleDeficits(px, cut), [px, cut]);
  const vstat = lead === 0 ? "lead0" : "primary";
  const verdict = (id: string) => verdictOf(r, site, track, id, vstat as "lead0" | "primary");
  const sb = m ? scaleBar(m) : null;
  const ll = m && cursor ? uvToLonLat(m, cursor[0], cursor[1]) : null;
  const pinLL = m && pin ? uvToLonLat(m, pin[0], pin[1]) : null;
  const meta0 = L(layer), mf = fileOf(layer);

  const exportCard = async () => {
    if (!r || !m) return;
    const stat = lead === 0 ? "lead 0" : "leads 1-3";
    const a = attrOf(r, site, track, event, model, stat), v = verdict(model), sk = skillAny(r, model, site, track);
    const f = fileOf(layer).file;
    const img: HTMLImageElement | null = f ? await new Promise((res) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = layerURL(st, f); }) : null;
    downloadCard({
      title: `${meta(model).name} · ${placebo ? cutoffLabel(cut) : `Hurricane ${SITES[site].storm}`}`,
      subtitle: `${SITES[site].name}, ${TRACKS[track]}. ${quarterLabel(quarter)}${hasLead ? `, lead ${lead}` : ""}. Layer: ${meta0.name} (${TAGL[meta0.kind]}).`,
      kind: a ? "Published result" : "Precomputed map",
      config: [["Site · event", `${SITES[site].name} · ${placebo ? cutoffLabel(cut) : `${SITES[site].storm}, ${SITES[site].landfall}`}`], ["Resolution", TRACKS[track]],
        ["Model", `${meta(model).name} (${FAM_LABEL[famOf(model) as keyof typeof FAM_LABEL]})`], ["Quarter", `${quarterLabel(quarter)}${hasLead ? ` · lead ${lead}` : ""}`], ["Layer", `${meta0.name} · ${meta0.unit}`]],
      result: [
        ...(a ? [[stat === "lead 0" ? "Attributed deficit, lead 0" : "Attributed deficit, quarters 1–3", `${fmt(a.deficit, 3, true)} NDVI (counterfactual − observed)`] as [string, string]] : []),
        ...(v ? [[`Placebo-in-time (${vstat === "lead0" ? "landfall, secondary" : "quarters 1–3, primary"})`, `${v.pass ? "PASS" : "FAIL"} · event ${fmt(v.event_median, 3, true)} vs placebo p95 ${fmt(v.placebo_p95, 3, true)}`] as [string, string]] : [["Placebo-in-time", "not tested for this model / setting"] as [string, string]]),
        ...(sk ? [["Skill", `NDVI R² ${sk.v.toFixed(3)} (${sk.src === "phase5" ? "Phase 5 test" : "held-out blocks, storm-free windows"})`] as [string, string]] : []),
        ...(pinLL ? [["Pinned location", fmtLL(pinLL)] as [string, string]] : [])],
      caveats: ["Deficit = counterfactual − observed NDVI; positive means less green than expected, not proof of storm damage.",
        ...(placebo ? ["Placebo year: no hurricane occurred, so any deficit is model error."] : []),
        ...(site === "everglades" ? ["Irma fails the pre-registered space placebo and the storm-track check: its deficits are not attributable to the storm."] : []),
        ...(famOf(model) === "experimental" ? ["Post-hoc model (amendment A5): never part of the headline verdict."] : []),
        "Counterfactual maps are model estimates, never observations."],
      image: img, imageCaption: img ? `${meta0.name}, ${quarterLabel(quarter)}.` : undefined, link: location.href,
    }, `ecorewind_${st}_${cut}_${model}_${quarter}.png`);
  };

  if (!maps && mapsLoading) return <div className="atlas atlas-empty" aria-busy="true"><p className="t-label">Loading the atlas…</p></div>;
  if (!maps) return <div className="atlas atlas-empty" role="alert"><h1 className="t-head">The map index could not be loaded.</h1>
    <p className="t-body">The atlas tried to load <span className="mono">{BASE}maps.json</span> and got nothing back.</p>
    <p className="t-body dim">Locally: put the site data in <span className="mono">web/public/data/</span> (<span className="mono">bash scripts/fetch-data.sh</span>), or set
      <span className="mono"> VITE_DATA_BASE</span> in <span className="mono">web/.env.local</span> and restart the dev server. On Vercel: set <span className="mono">VITE_DATA_BASE</span> and redeploy.</p>
    <button className="ctl" onClick={() => location.reload()}>Try again</button></div>;
  if (!m) return <div className="atlas atlas-empty"><h1 className="t-head">This map setting is not in the deployment.</h1><p className="t-body">Map layers for {st} were not published. <Link to="/explore">Reset the atlas</Link>.</p></div>;

  const legendKind: RKind | null = mode === "ensemble" ? "deficit" : meta0.r ?? null;
  return (
    <div className="atlas">
      <h1 className="sr">Atlas: {SITES[site].name}, {placebo ? cutoffLabel(cut) : `Hurricane ${SITES[site].storm}`}, {quarterLabel(quarter)}</h1>

      {/* ------------------------------------------------------------------ viewport */}
      <div className={`at-view m-${mode}`}>
        {mode === "map" && <span key={`sw${layer}${quarter}${model}${st}`} className="at-sweep" aria-hidden />}
        {mode === "map" && <Stage key={`st${layer}${quarter}${model}${st}`} layers={stack(layer)} aspect={m.shape[1] / m.shape[0]} view={view} onView={setView} cursor={cursor} onCursor={setCursor} pin={pin} onPick={setPin} className={`at-stage ${meta0.kind}`}>
          {!mf.file && <div className="at-na"><b>No {meta0.name} layer for {quarterLabel(quarter)}</b><span>{mf.why}</span></div>}</Stage>}
        {mode === "lens" && <Stage layers={stack(lensA)} right={stack(lensB)} split={split} onSplit={setSplit} aspect={m.shape[1] / m.shape[0]} view={view} onView={setView}
          cursor={cursor} onCursor={setCursor} pin={pin} onPick={setPin} className="at-stage"
          labels={[<><span className={`tag-in ${TAGC[L(lensA).kind]}`}>{TAGL[L(lensA).kind]}</span>{L(lensA).name}</>, <><span className={`tag-in ${TAGC[L(lensB).kind]}`}>{TAGL[L(lensB).kind]}</span>{L(lensB).name}</>]} />}
        {mode === "grid" && <Grid {...{ m, st, models, fileOf, under, layer, view, setView, cursor, setCursor, pin, setPin, verdict, model, setModel: (id: string) => set({ model: id }) }} />}
        {mode === "ensemble" && <Ensemble {...{ m, st, cut, lead, models, under, view, setView, cursor, setCursor, pin, setPin, verdict, hasLead }} />}

        {/* map furniture */}
        <div className="at-hud tl">
          <span className="t-label">{SITES[site].name} · {TRACKS[track]}</span>
          <b className="at-q">{quarterLabel(quarter)}{hasLead ? <span className="mono"> · lead {lead}</span> : null}</b>
          <span className="coord">{ll ? fmtLL(ll) : pinLL ? fmtLL(pinLL) : `${fmtLL(uvToLonLat(m, 0, 0), 2)} — ${fmtLL(uvToLonLat(m, 1, 1), 2)}`}</span>
          {sb && <span className="at-sb mono"><i style={{ width: `${Math.round(sb.frac * 240)}px` }} />{sb.bar} km</span>}
        </div>
        <div className="at-hud tr"><ShareLink label="Copy link" /><button className="ctl sm" onClick={exportCard} disabled={!r}><Icon name="download" size={13} />Export</button></div>
        {placebo && <div className="at-banner pl"><b>Placebo year.</b> No hurricane occurred; any deficit here is model error. That is the test.</div>}
        {!placebo && site === "everglades" && <div className="at-banner"><b>Read with caution.</b> Irma fails the space placebo and the storm-track check. <Link to="/evidence#ida-irma">Why</Link></div>}
        <div className="at-zoom"><ZoomButtons view={view} onView={setView} /></div>
      </div>

      {/* ------------------------------------------------------------------ left: catalogue */}
      <aside className={`at-panel left ${panel === "layers" ? "open" : ""}`} aria-label="Layers and settings">
        <div className="at-sec">
          <p className="t-label">Site · event</p>
          <div className="ctl-group">{(["mississippi", "everglades"] as const).map((s) => <button key={s} className="ctl sm" aria-pressed={site === s}
            onClick={() => set({ site: s, track: null, cut: null, model: null, q: null, pin: null })}>{s === "mississippi" ? "Barataria · Ida" : "Everglades · Irma"}</button>)}</div>
          <div className="at-row">
            <select className="select" value={track} aria-label="Resolution" onChange={(e) => set({ track: e.target.value, q: null, pin: null })}>
              {["A", "B"].filter((t) => maps[`${site}_${t}`]).map((t) => <option key={t} value={t}>{t === "A" ? "10 m · Sentinel-2 TOA" : "30 m · HLS"}</option>)}</select>
            <select className="select" value={cut} aria-label="Scenario" onChange={(e) => set({ cut: e.target.value, q: null })}>{cuts.map((c) => <option key={c} value={c}>{cutoffLabel(c)}</option>)}</select>
          </div>
        </div>
        <div className="at-sec">
          <p className="t-label">View</p>
          <div className="ctl-group">{(["map", "lens", "grid", "ensemble"] as Mode[]).map((x) => <button key={x} className="ctl sm" aria-pressed={mode === x} onClick={() => set({ mode: x })}>
            {x === "map" ? "Layer" : x === "lens" ? "Lens" : x === "grid" ? "All models" : "Ensemble"}</button>)}</div>
        </div>
        {mode === "lens" ? <div className="at-sec">
          <p className="t-label">Lens · compare two layers</p>
          {(["a", "b"] as const).map((side) => <label key={side} className="at-lens"><span className="mono">{side === "a" ? "Left" : "Right"}</span>
            <select className="select" value={side === "a" ? lensA : lensB} onChange={(e) => set({ [side]: e.target.value })}>{LAYERS.map((l) => <option key={l.id} value={l.id}>{l.name} · {TAGL[l.kind]}</option>)}</select></label>)}
          <p className="dim at-note">Both sides show the selected quarter and the same pixels. A model side is never an observation.</p>
        </div> : <div className="at-sec">
          <p className="t-label">Layer</p>
          <ul className="at-layers" role="radiogroup" aria-label="Map layer">{LAYERS.filter((l) => mode === "map" || (mode === "grid" && ["cf", "deficit", "width"].includes(l.id))).map((l) => {
            const f = fileOf(l.id);
            return <li key={l.id}><button role="radio" aria-checked={layer === l.id} className={`at-layer ${layer === l.id ? "on" : ""} ${f.file ? "" : "na"}`} onClick={() => set({ layer: l.id })}>
              <span className={`tag-in ${TAGC[l.kind]}`}>{TAGL[l.kind]}</span><b>{l.name}</b>
              {layer === l.id && <span className="at-what">{l.what}<span className="mono"> {l.unit}</span>{!f.file && <em> Not available now: {f.why}.</em>}</span>}</button></li>; })}</ul>
          {mode === "map" && layer !== "rgb" && <label className="at-toggle"><input type="checkbox" checked={imagery} onChange={(e) => setImagery(e.target.checked)} /> satellite image underneath</label>}
        </div>}
        <div className="at-sec">
          <p className="t-label">Model · {models.length} mapped</p>
          <select className="select wide" value={model} aria-label="Model" onChange={(e) => set({ model: e.target.value })}>
            {FAM_ORDER.map((f) => { const ids = models.filter((id) => famOf(id) === f); return ids.length ? <optgroup key={f} label={FAM_LABEL[f]}>{ids.map((id) => <option key={id} value={id}>{meta(id).name}</option>)}</optgroup> : null; })}</select>
          <p className="dim at-note">{meta(model).blurb}. <Link to={`/models/${model}`}>Model card →</Link></p>
        </div>
        <Kind k="precomputed">Precomputed maps</Kind>
      </aside>

      {/* ------------------------------------------------------------------ right: inspector */}
      <aside className={`at-panel right ${panel === "inspect" ? "open" : ""}`} aria-label="Inspector">
        <Inspector {...{ r, site, track, event, cut, lead, model, pin, pinLL, px, pxLoading, m, models, valAt, fileOf, verdict, sdef, layer, setPin }} onModel={(id: string) => set({ model: id })} />
      </aside>

      {/* ------------------------------------------------------------------ bottom: time */}
      <div className="at-time">
        <button className="ctl sm" onClick={() => setPlay((p) => !p)} aria-pressed={play} aria-label={play ? "Pause time-lapse" : "Play through every quarter"}>
          <Icon name={play ? "pause" : "play"} size={13} /></button>
        <QuarterRibbon keys={ribbon} value={quarter} onChange={(k) => { setPlay(false); set({ q: k }); }} event={leadKey(cut, 0).slice(0, 6)} forecast={fcKeys} placebo={placebo} />
        {legendKind && <div className="at-legend"><i style={{ background: gradientCSS(legendKind) }} />
          <span className="mono">{legendKind === "deficit" ? "−0.3 greener" : legendKind === "ndvi" ? "−0.2" : "0"}</span>
          <span className="mono">{legendKind === "deficit" ? "+0.3 less green" : legendKind === "ndvi" ? "1.0 NDVI" : "0.6 NDVI wide"}</span></div>}
      </div>
      <div className="at-mob" role="group" aria-label="Panels">
        <button className="ctl sm" aria-pressed={panel === "layers"} onClick={() => setPanel(panel === "layers" ? "none" : "layers")}>Layers</button>
        <button className="ctl sm" aria-pressed={panel === "inspect"} onClick={() => setPanel(panel === "inspect" ? "none" : "inspect")}>Inspect</button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- all models */
function Grid({ m, st, models, fileOf, under, layer, view, setView, cursor, setCursor, pin, setPin, verdict, model, setModel }: any) {
  const id: LayerId = ["cf", "deficit", "width"].includes(layer) ? layer : "deficit";
  return <div className="at-grid">{models.map((mid: string) => { const f = fileOf(id, mid).file, v = verdict(mid);
    return <figure key={mid} className={`at-cell ${mid === model ? "on" : ""}`}>
      <button className="at-cell-h" onClick={() => setModel(mid)} aria-pressed={mid === model}><span>{meta(mid).short}</span>{v && <Verdict pass={v.pass} label={v.pass ? "pass" : "fail"} />}</button>
      <Stage layers={[under, f ? { src: layerURL(st, f), key: mid } : null]} aspect={m.shape[1] / m.shape[0]} view={view} onView={setView} cursor={cursor} onCursor={setCursor} pin={pin} onPick={setPin} className="at-cell-s" />
      {!f && <span className="at-cell-na">no layer</span>}</figure>; })}</div>;
}

/* ---------------------------------------------------------------------------------------------- ensemble */
function Ensemble({ m, st, cut, lead, models, under, view, setView, cursor, setCursor, pin, setPin, verdict, hasLead }: any) {
  const [stat, setStat] = useState<EnsStat>("mean");
  const [only, setOnly] = useState(false);
  const [res, setRes] = useState<Ens | null>(null);
  const ids: string[] = models.filter((id: string) => m.layers[cfPath(id, cut, "deficit", lead)] && (!only || verdict(id)?.pass));
  useEffect(() => { if (!hasLead) return; let live = true; ensemble(ids.map((id) => layerURL(st, cfPath(id, cut, "deficit", lead))), stat).then((e) => live && setRes(e)); return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(), stat, st, cut, lead]);
  return <>
    <Stage layers={[under, res && hasLead ? { src: res.url, key: "ens" } : null]} aspect={m.shape[1] / m.shape[0]} view={view} onView={setView} cursor={cursor} onCursor={setCursor} pin={pin} onPick={setPin} className="at-stage drv" />
    <div className="at-ens">
      <span className="tag-in drv-t">Derived · computed in your browser</span>
      <div className="ctl-group">{(["mean", "agree", "sd"] as EnsStat[]).map((s) => <button key={s} className="ctl sm" aria-pressed={stat === s} onClick={() => setStat(s)}>{s === "mean" ? "Mean deficit" : s === "agree" ? "Agreement" : "Spread σ"}</button>)}</div>
      <label className="at-toggle"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> placebo-passing models only</label>
      {res && <p className="mono">{ids.length} models · area mean {fmt(res.meanAll, 3, true)} · agreement {res.agreeAll == null ? "—" : Math.round(res.agreeAll * 100) + " %"}</p>}
      {!hasLead && <p className="dim">Choose a forecast quarter on the timeline.</p>}
    </div>
  </>;
}

/* ---------------------------------------------------------------------------------------------- inspector */
function Inspector({ r, site, track, event, cut, lead, model, pin, pinLL, px, pxLoading, m, models, valAt, fileOf, verdict, sdef, layer, setPin, onModel }: any) {
  const placebo = isPlacebo(cut);
  const a0 = attrOf(r, site, track, event, model, "lead 0"), a13 = attrOf(r, site, track, event, model, "leads 1-3");
  const v0 = verdictOf(r, site, track, model, "lead0"), v13 = verdictOf(r, site, track, model, "primary");
  const sk = skillAny(r, model, site, track);
  const near = pin && px ? nearestSample(px, m.shape, pin) : null;
  const ps = near ? pixelSeries(px, near.i, cut) : null;
  const kindForProbe: LayerId = ["cf", "deficit", "width"].includes(layer) ? layer : "deficit";
  const rk: RKind = kindForProbe === "cf" ? "ndvi" : kindForProbe === "width" ? "width" : "deficit";
  const rows = pin && lead != null ? models.map((id: string) => ({ id, label: meta(id).short, v: valAt(fileOf(kindForProbe, id).file, rk, pin), color: id === model ? "var(--ochre)" : "var(--slate-hi)", faded: verdict(id)?.pass === false }))
    .filter((x: any) => x.v != null).sort((x: any, y: any) => y.v - x.v) : [];
  const obsV = pin && lead != null ? valAt(fileOf("obs").file, "ndvi", pin) : null;
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(pinLL ? `${pinLL[1].toFixed(5)}, ${pinLL[0].toFixed(5)}` : ""); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ } };
  const d = sdef[model];
  return <>
    <div className="at-sec">
      <p className="t-label">{placebo ? cutoffLabel(cut) : `${SITES[site].storm} · ${SITES[site].landfall}`}</p>
      <h2 className="t-head">{meta(model).name}</h2>
      <dl className="at-kv">
        <div><dt>Deficit, landfall</dt><dd className="mono">{fmt(a0?.deficit, 3, true)}</dd><dd>{v0 ? <Verdict pass={v0.pass} label={v0.pass ? "placebo pass" : "placebo fail"} /> : <span className="dim">untested</span>}</dd></div>
        <div><dt>Deficit, quarters 1–3</dt><dd className="mono">{fmt(a13?.deficit, 3, true)}</dd><dd>{v13 ? <Verdict pass={v13.pass} label={v13.pass ? "placebo pass" : "placebo fail"} /> : <span className="dim">untested</span>}</dd></div>
        <div><dt><Term k="r2">Skill (NDVI R²)</Term></dt><dd className="mono">{sk ? sk.v.toFixed(3) : "—"}</dd><dd className="dim">{sk?.src === "phase5" ? "Phase 5 test" : "test · storm-free windows"}</dd></div>
      </dl>
      <p className="dim at-note">Quarters 1–3 is the pre-registered test; landfall is secondary. Published values, {TRACKS[track]}.</p>
    </div>
    <div className="at-sec">
      <p className="t-label">This location</p>
      {!pin ? <p className="dim at-note">Click the map to read every model at a pixel and see its full history.</p> : <>
        <div className="at-ll"><span className="mono">{pinLL ? fmtLL(pinLL) : ""}</span><button className="ctl sm" onClick={copy}>{copied ? "Copied" : "Copy"}</button><button className="ctl sm ghost" onClick={() => setPin(null)}>Clear</button></div>
        {lead == null ? <p className="dim at-note">Pick a forecast quarter to read model values here.</p> : <>
          {obsV != null && <p className="at-note">Observed NDVI <b className="mono">{fmt(obsV, 3)}</b></p>}
          {rows.length ? <ValueBars rows={rows} span={rk === "deficit" ? 0.3 : undefined} /> : <p className="dim at-note">No model output at this pixel: it is not an evaluated wetland pixel, or lies in a fold buffer.</p>}</>}
        {pxLoading && <p className="dim at-note">Loading pixel histories…</p>}
        {ps && near && <><p className="t-label" style={{ marginTop: 16 }}>History · nearest sampled pixel{near.dist > 3 ? ` (${Math.round(near.dist * (m.shape[0] > 1000 ? 10 : 30))} m away)` : ""}</p>
          <TimeChart x={ps.label} marker={ps.landfall} markerLabel={placebo ? "fake landfall" : "landfall"} focus={model} onFocus={onModel} height={200} width={340}
            series={[{ id: "obs", name: "Observed", color: "var(--observed)", values: ps.obs, width: 2.2, dots: true },
              ...(ps.models[model] ? [{ id: model, name: meta(model).short, color: "var(--slate-hi)", values: ps.models[model].q50, dash: true, band: [ps.models[model].q10, ps.models[model].q90] as [(number | null)[], (number | null)[]] }] : [])]} />
          <p className="dim at-note">Solid: observed NDVI. Dashed: {meta(model).short}'s storm-free forecast with its q10–q90 band.</p></>}
      </>}
    </div>
    {d && <div className="at-sec"><p className="t-label">Mean deficit by lead · 3,000-pixel sample</p>
      <ol className="at-leads">{d.leads.map((l: number, j: number) => <li key={l} className={l === lead ? "on" : ""}><span className="mono">{l === 0 ? "L0" : `+${l}`}</span><i style={{ width: `${Math.min(100, Math.abs(d.mean[j] ?? 0) / 0.15 * 100)}%`, background: (d.mean[j] ?? 0) > 0 ? "var(--terracotta)" : "var(--slate-hi)" }} /><b className="mono">{fmt(d.mean[j], 3, true)}</b></li>)}</ol></div>}
  </>;
}
