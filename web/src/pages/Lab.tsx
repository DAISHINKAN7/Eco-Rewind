import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { downloadCard } from "../lib/resultCard";
import { Step } from "../components/Cinema";
import { MosaicScene } from "../components/Cinema2";
import { useMaps } from "../lib/data";
import { cfPath, imageKeys, layerURL } from "../lib/explore";
import { readNpy, writeNpy } from "../lib/npy";
import SceneUpload from "../components/SceneUpload";
import ForecastEngine from "../components/ForecastEngine";
import { Empty, Icon, Kind, ShareLink, Term } from "../components/ui";
import { Lines, legendItem } from "../components/charts";
import { BASE, fmt, quarterLabel, useJSON, useResults } from "../lib/data";
import { deficitColor, f16, ndviColor } from "../lib/derive";

type Meta = { model: string; site: string; track: string; cutoff: string; size: number; T_in: number; D: number;
  channels: string[]; stats: [number, number][]; n_in: number; layout: { values: number[]; masks: number[]; static: number[]; sar: number[] };
  s_in: number[]; s_out: number[]; in_keys: string[]; out_keys: (string | null)[]; leads: number[]; val_r2: number;
  patches: { id: string; label: string; thumbs: string[] }[]; note: string;
  models?: { id: string; file: string; val_r2: number | null; params: number }[]; tiles?: { id: string; row: number; col: number; cover: number }[];
  grid?: { H: number; W: number }; static_stats?: ([number, number] | null)[] };

const LAB = BASE + "lab/";
const get = (p: string) => fetch(LAB + p).then((r) => { if (!r.ok) throw new Error(`could not load ${p} (HTTP ${r.status})`); return r.arrayBuffer(); }).then(f16);
const NET: Record<string, string> = { simvp: "SimVP", convlstm: "ConvLSTM", ecotransformer: "EcoTransformer v2" };

/** Download the ONNX weights with real byte progress (when the server sends a length). */
async function fetchModel(url: string, onBytes: (got: number, total: number | null) => void): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`model file returned HTTP ${r.status}`);
  const total = +(r.headers.get("content-length") ?? 0) || null;
  if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); onBytes(b.length, b.length); return b; }
  const rd = r.body.getReader(), parts: Uint8Array[] = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes(got, total); }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** WebGPU only if an adapter is actually granted; otherwise WebAssembly on the CPU. Returns the backend really used. */
async function openSession(ort: any, bytes: Uint8Array): Promise<{ s: any; ep: "webgpu" | "wasm"; why?: string }> {
  let why = "";
  const gpu = (navigator as any).gpu;
  if (gpu) {
    try {
      const ad = await gpu.requestAdapter();
      if (ad) return { s: await ort.InferenceSession.create(bytes, { executionProviders: ["webgpu"] }), ep: "webgpu" };
      why = "WebGPU is exposed but no GPU adapter was granted";
    } catch (e: any) { why = `WebGPU failed (${e?.message ?? e})`; }
  } else why = "this browser does not expose WebGPU";
  return { s: await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] }), ep: "wasm", why };
}
type Stage = { k: string; label: string; state: "wait" | "run" | "done" | "fail"; ms?: number; note?: string };

function Canvas({ data, S, color, size = 120 }: { data: Float32Array | null; S: number; color: (v: number) => number[]; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d")!;
    if (!data) { ctx.clearRect(0, 0, c.width, c.height); return; }      // e.g. user input has no observed future
    const img = ctx.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const v = data[i];
      if (!isFinite(v)) { img.data[i * 4 + 3] = 0; continue; }
      const [r, g, b] = color(v);
      img.data.set([r, g, b, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  }, [data, S, color]);
  return <canvas ref={ref} width={S} height={S} style={{ width: size, height: size, imageRendering: "pixelated", borderRadius: 8, background: "var(--surface2)" }} />;
}

function NeuralEngine() {
  const { data: meta, loading } = useJSON<Meta>("lab/meta.json");
  const { data: res } = useResults();
  const [q, setQ] = useSearchParams();
  const initDrop = useRef<number[] | null>((q.get("drop") ?? "").split(",").filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n >= 0));
  const [pi, setPi] = useState(() => Math.max(0, parseInt(q.get("patch") ?? "0") || 0));
  const [drop, setDrop] = useState<boolean[]>([]);
  const [sarOff, setSarOff] = useState(q.get("sar") === "off");
  const [stages, setStages] = useState<Stage[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const firstRun = useRef<Record<string, boolean>>({});
  const [runInfo, setRunInfo] = useState<{ first: boolean; at: string } | null>(null);
  const [x, setX] = useState<Float32Array | null>(null);
  const [obs, setObs] = useState<Float32Array | null>(null);
  const [ref, setRef] = useState<Float32Array | null>(null);
  const [out, setOut] = useState<Float32Array | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const [backend, setBackend] = useState("");
  const [lead, setLead] = useState(() => Math.max(0, parseInt(q.get("lead") ?? "0") || 0));
  const [custom, setCustom] = useState<string | null>(null);
  const [seas, setSeas] = useState<{ s_in: number[]; s_out: number[] } | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [arch, setArch] = useState<string | null>(q.get("net"));
  const [tile, setTile] = useState<string | null>(q.get("tile"));
  const sessions = useRef<Record<string, any>>({});
  const [rawIn, setRawIn] = useState(true);
  const [upErr, setUpErr] = useState<string | null>(null);
  const sess = useRef<any>(null);

  function takeDrop(T: number) { const d = initDrop.current; initDrop.current = null; return Array.from({ length: T }, (_, i) => !!d && d.includes(i)); }
  const models = meta?.models?.length ? meta.models : meta ? [{ id: "simvp", file: "simvp.onnx", val_r2: meta.val_r2, params: 0 }] : [];
  const A = arch && models.some((x) => x.id === arch) ? arch : models[0]?.id ?? "simvp";
  useEffect(() => {
    if (!meta || tile) return;
    if (!meta.patches[pi]) { setPi(0); return; }
    const p = meta.patches[pi].id;
    setOut(null); setMs(null); setDrop(takeDrop(meta.T_in)); setStages([]); setErr(null); setCustom(null); setUpErr(null); setSeas(null); setNotes([]);
    const refFile = meta.models?.length ? `patches/${p}_ref_${A}.f16` : `patches/${p}_ref.f16`;
    Promise.all([get(`patches/${p}_x.f16`), get(`patches/${p}_obs.f16`), get(refFile).catch(() => null)]).then(([a, b, c]) => { setX(a); setObs(b); setRef(c); })
      .catch((e) => setErr(`Sample input could not be loaded: ${e.message}`));
  }, [meta, pi, A, tile]);
  useEffect(() => {
    if (!meta || !tile) return;
    if (!meta.tiles?.some((t) => t.id === tile)) { setTile(null); return; }
    setOut(null); setMs(null); setDrop(takeDrop(meta.T_in)); setStages([]); setErr(null); setCustom(null); setUpErr(null); setSeas(null); setNotes([]);
    Promise.all([get(`tiles/${tile}_x.f16`), get(`tiles/${tile}_obs.f16`)]).then(([a, b]) => { setX(a); setObs(b); setRef(null); })
      .catch((e) => setErr(`Tile input could not be loaded: ${e.message}`));
  }, [meta, tile]);
  // keep the shareable URL in sync with the experiment (uploaded data is never put in the URL)
  useEffect(() => {
    if (!meta) return;
    const n = new URLSearchParams(q);
    const put = (k: string, v: string | null) => (v == null || v === "" ? n.delete(k) : n.set(k, v));
    put("net", A); put("tile", tile); put("patch", tile ? null : String(pi)); put("sar", sarOff ? "off" : null);
    put("drop", drop.map((d, i) => (d ? i : -1)).filter((i) => i >= 0).join(",") || null); put("lead", lead ? String(lead) : null);
    if (n.toString() !== q.toString()) setQ(n, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, A, tile, pi, sarOff, drop.join(), lead]);

  if (loading) return <div className="skeleton" style={{ height: 420 }} />;
  if (!meta) return (
    <div>
      <Empty title="The neural model hasn't been exported into this deployment yet">
        The lab runs a real SimVP checkpoint exported to ONNX by <span className="mono">scripts/export_lab_model.py</span> (one ~25-minute T4 run), then built into
        the site by <span className="mono">notebooks/60_web_build_colab.ipynb</span>. Nothing on this page is simulated.
      </Empty>
    </div>);

  const S = meta.size, T = meta.T_in, CIN = meta.n_in, C = meta.channels.length, D = meta.D;
  const ndviIdx = meta.channels.indexOf("NDVI");
  const [mN, sN] = meta.stats[ndviIdx];
  const plane = (arr: Float32Array | null, d: number, ch: number, q: number) => {
    if (!arr) return null;
    const o = new Float32Array(S * S), base = (((d * C + ch) * 3) + q) * S * S;
    for (let i = 0; i < S * S; i++) o[i] = arr[base + i] * sN + mN;
    return o;
  };
  const obsPlane = (d: number) => (obs ? obs.subarray(d * S * S, (d + 1) * S * S) : null);
  const defPlane = (d: number) => {
    const p = plane(out ?? ref, d, ndviIdx, 1), o = obsPlane(d);
    if (!p || !o) return null;
    const r = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) r[i] = p[i] - o[i];
    return r;
  };
  const mean = (a: Float32Array | null) => { if (!a) return null; let s = 0, n = 0; for (const v of a) if (isFinite(v)) { s += v; n++; } return n ? s / n : null; };

  async function run() {
    if (!x) return;
    const file = models.find((m0) => m0.id === A)?.file ?? "simvp.onnx";
    const cached = !!sessions.current[A];
    const plan: Stage[] = [
      { k: "load", label: cached ? `${NET[A] ?? A} weights already in memory` : `Download ${NET[A] ?? A} weights (${file})`, state: "wait" },
      { k: "init", label: "Create the ONNX Runtime session and choose a backend", state: "wait" },
      { k: "prep", label: "Build the input tensor (apply dropped quarters / radar switch)", state: "wait" },
      { k: "run", label: "Run inference", state: "wait" },
      { k: "post", label: "Order quantiles and draw the maps", state: "wait" },
    ];
    let cur = [...plan];
    const set = (k: string, patch: Partial<Stage>) => { cur = cur.map((st) => (st.k === k ? { ...st, ...patch } : st)); setStages(cur); };
    setStages(cur); setErr(null); setBusy("running"); setOut(null);
    let stage = "load", t = performance.now();
    try {
      const ort = await import("onnxruntime-web");
      if (!cached) {
        set("load", { state: "run" });
        const bytes = await fetchModel(LAB + file, (got, total) => set("load", { note: total ? `${(got / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB` : `${(got / 1e6).toFixed(1)} MB` }));
        set("load", { state: "done", ms: performance.now() - t });
        stage = "init"; t = performance.now(); set("init", { state: "run" });
        const o = await openSession(ort, bytes);
        sessions.current[A] = o.s; firstRun.current[A] = true;
        setBackend(o.ep); setWhy(o.why ?? null);
        set("init", { state: "done", ms: performance.now() - t, note: o.ep === "webgpu" ? "WebGPU (GPU)" : "WebAssembly (CPU)" });
      } else { set("load", { state: "done", ms: 0 }); set("init", { state: "done", ms: 0, note: backend === "webgpu" ? "WebGPU (GPU)" : "WebAssembly (CPU)" }); }
      sess.current = sessions.current[A];
      stage = "prep"; t = performance.now(); set("prep", { state: "run" });
      const inp = new Float32Array(x);
      const per = CIN * S * S;
      for (let tt = 0; tt < T; tt++) {
        for (const ch of [...(drop[tt] ? meta!.layout.values : []), ...(sarOff ? meta!.layout.sar : [])]) {
          inp.fill(0, tt * per + ch * S * S, tt * per + (ch + 1) * S * S);
          const mch = meta!.layout.masks[meta!.layout.values.indexOf(ch)];
          inp.fill(0, tt * per + mch * S * S, tt * per + (mch + 1) * S * S);
        }
      }
      const all: Record<string, any> = {
        x: new ort.Tensor("float32", inp, [1, T, CIN, S, S]),
        s_in: new ort.Tensor("int64", BigInt64Array.from((seas?.s_in ?? meta!.s_in).map(BigInt)), [1, T]),
        s_out: new ort.Tensor("int64", BigInt64Array.from((seas?.s_out ?? meta!.s_out).map(BigInt)), [1, D]),
      };
      const feeds = Object.fromEntries((sess.current.inputNames as string[]).map((k) => [k, all[k]]));   // exporters drop unused inputs
      set("prep", { state: "done", ms: performance.now() - t, note: `(1, ${T}, ${CIN}, ${S}, ${S})` });
      stage = "run"; t = performance.now(); set("run", { state: "run" });
      const r0 = await sess.current.run(feeds);
      const dt = performance.now() - t;
      const first = !!firstRun.current[A]; firstRun.current[A] = false;
      set("run", { state: "done", ms: dt, note: first ? "first run: includes one-off backend warm-up" : undefined });
      stage = "post"; t = performance.now(); set("post", { state: "run" });
      const y = (r0.y ?? Object.values(r0)[0]).data as Float32Array;
      const sorted = new Float32Array(y.length);
      for (let d = 0; d < D; d++) for (let c = 0; c < C; c++) for (let i = 0; i < S * S; i++) {
        const b = ((d * C + c) * 3) * S * S + i, v = [y[b], y[b + S * S], y[b + 2 * S * S]].sort((p, q2) => p - q2);
        sorted[b] = v[0]; sorted[b + S * S] = v[1]; sorted[b + 2 * S * S] = v[2];
      }
      setMs(dt); setOut(sorted); setRunInfo({ first, at: new Date().toISOString() });
      set("post", { state: "done", ms: performance.now() - t });
    } catch (e: any) {
      set(stage, { state: "fail", note: e?.message ?? String(e) });
      setErr(stage === "load" ? `The model file could not be downloaded (${e?.message ?? e}). Check your connection and try again; the rest of the page still works.`
        : stage === "init" ? `ONNX Runtime could not start on this device (${e?.message ?? e}). Your browser may not support WebAssembly SIMD or WebGPU; try a current Chrome, Edge, Firefox or Safari.`
        : `Inference failed (${e?.message ?? e}). No result is shown; the published reference output is unaffected.`);
    } finally { setBusy(null); }
  }

  const VALS = meta.layout.values, MASKS = meta.layout.masks, STAT = meta.layout.static;
  const ss: [number, number][] | undefined = (meta as any).static_stats;
  /** model units -> physical units (NaN where the validity mask is 0) */
  const toRaw = (a: Float32Array) => {
    const r = new Float32Array(a), per = CIN * S * S;
    for (let t = 0; t < T; t++) VALS.forEach((ch, ci) => {
      const [m0, s0] = meta.stats[ci];
      for (let i = 0; i < S * S; i++) { const o = t * per + ch * S * S + i, mk = a[t * per + MASKS[ci] * S * S + i]; r[o] = mk > 0.5 ? a[o] * s0 + m0 : NaN; }
    });
    if (ss) for (let t = 0; t < T; t++) STAT.forEach((ch, k) => { if (!ss[k]) return; for (let i = 0; i < S * S; i++) { const o = t * per + ch * S * S + i; r[o] = r[o] * ss[k][1] + ss[k][0]; } });
    return r;
  };
  /** physical units -> model units, building masks from NaN and filling gaps with 0 (the per-season mean in model units is ~0) */
  const fromRaw = (a: Float32Array) => {
    const r = new Float32Array(a), per = CIN * S * S;
    for (let t = 0; t < T; t++) VALS.forEach((ch, ci) => {
      const [m0, s0] = meta.stats[ci];
      for (let i = 0; i < S * S; i++) { const o = t * per + ch * S * S + i, v = a[o], ok = isFinite(v); r[o] = ok ? (v - m0) / s0 : 0; r[t * per + MASKS[ci] * S * S + i] = ok ? 1 : 0; }
    });
    for (let t = 0; t < T; t++) STAT.forEach((ch, k) => { for (let i = 0; i < S * S; i++) { const o = t * per + ch * S * S + i; let v = a[o];
      if (ss?.[k]) v = (v - ss[k][0]) / ss[k][1]; r[o] = isFinite(v) ? Math.max(-10, Math.min(10, v)) : 0; } });
    return r;
  };
  const save = (name: string, blob: Blob) => { const u = URL.createObjectURL(blob), el = document.createElement("a"); el.href = u; el.download = name; el.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  async function upload(f: File) {
    try {
      const { data, shape } = readNpy(await f.arrayBuffer());
      const sh = shape.length === 5 && shape[0] === 1 ? shape.slice(1) : shape;
      if (sh.join() !== [T, CIN, S, S].join()) throw new Error(`shape (${shape.join(", ")}) does not match (${T}, ${CIN}, ${S}, ${S})`);
      if (!rawIn && Array.from(data.subarray(0, 4096)).some((v) => !isFinite(v))) throw new Error("model-unit input must not contain NaN; tick 'physical units' to let the page build the masks");
      setX(rawIn ? fromRaw(data) : data); setObs(null); setRef(null); setOut(null); setMs(null); setCustom(f.name); setUpErr(null); setDrop(Array(T).fill(false)); setSeas(null); setNotes([]);
    } catch (e: any) { setUpErr(e.message ?? String(e)); }
  }

  const modified = drop.some(Boolean) || sarOff;
  const pubSkill = res?.leaderboard.find((l) => l.model === A && l.site === meta.site && l.track === meta.track);
  const exportCard = () => downloadCard({
    title: `${NET[A] ?? A} forecast, ${custom ? "uploaded input" : tile ? `study-area tile ${tile.slice(1).replace("_", ", ")}` : patch.label}`,
    subtitle: `Storm-free NDVI forecast for ${quarterLabel(meta.out_keys[lead] ?? "")}, computed in the browser from fixed ONNX weights.`,
    kind: "Illustrative single run",
    config: [["Network", `${NET[A] ?? A} · ${meta.site === "mississippi" ? "Louisiana" : "Everglades"} ${meta.track === "A" ? "10 m" : "30 m HLS"} · ${meta.cutoff} cutoff · fold ${(meta as any).fold ?? 0} · seed 0`],
      ["Input", custom ? `uploaded: ${custom}` : tile ? `tile ${tile}` : `sample ${patch.id} (${patch.label})`], ["Quarters", `${meta.in_keys[0]} – ${meta.in_keys[T - 1]} (${T})`],
      ["Edits", [drop.some(Boolean) ? `dropped ${drop.map((d, i) => (d ? meta.in_keys[i] : null)).filter(Boolean).join(", ")}` : "", sarOff ? "radar off" : ""].filter(Boolean).join("; ") || "none"],
      ["Execution", out ? `${backend === "webgpu" ? "WebGPU" : "WebAssembly (CPU)"} · ${ms?.toFixed(0)} ms on this device${runInfo?.first ? " (first run, includes warm-up)" : ""}` : "not run: showing the precomputed PyTorch reference"]],
    result: [["Lead", `${lead === 0 ? "lead 0 (post-landfall composite)" : `+${meta.leads[lead]} quarters`} · ${quarterLabel(meta.out_keys[lead] ?? "")}`],
      ["Patch-mean counterfactual NDVI (median)", fmt(mean(plane(out ?? ref, lead, ndviIdx, 1)), 3)],
      ["q10 – q90", `${fmt(mean(plane(out ?? ref, lead, ndviIdx, 0)), 3)} – ${fmt(mean(plane(out ?? ref, lead, ndviIdx, 2)), 3)}`],
      ...(obs ? [["Patch-mean observed NDVI", fmt(mean(obsPlane(lead)), 3)] as [string, string], ["Patch-mean deficit (cf − observed)", `${fmt(mean(defPlane(lead)), 3, true)} NDVI`] as [string, string]] : [["Observed", "not available for uploaded input"] as [string, string]]),
      ...(maxDiff != null ? [["Agreement with PyTorch reference", `max |Δ| ${maxDiff.toFixed(4)} NDVI`] as [string, string]] : [])],
    caveats: ["One network, one fold, one seed: illustrative. Published results come from the 5-fold, multi-seed evaluation (Evidence page).",
      `This run's validation R² is ${fmt(models.find((m0) => m0.id === A)?.val_r2 ?? meta.val_r2, 3)}; the published test R² for this model at this site and resolution is ${fmt(pubSkill?.NDVI, 3)}.`,
      "q10–q90 are the network's raw quantiles, not the split-conformal 90 % interval used in the published evaluation.",
      "A positive deficit means the patch was less green than forecast; it is not by itself evidence of storm damage."],
    link: location.href,
  }, `ecorewind_lab_${A}_${tile ?? patch.id}_L${lead}.png`);
  const maxDiff = out && ref && !modified ? out.reduce((m, v, i) => Math.max(m, Math.abs(v - ref[i])), 0) * sN : null;
  const chart = {
    x: meta.out_keys.map((k, d) => (k ? k.replace("_POST", "*") : `L${d}`)),
    cf: meta.leads.map((_, d) => mean(plane(out ?? ref, d, ndviIdx, 1))),
    lo: meta.leads.map((_, d) => mean(plane(out ?? ref, d, ndviIdx, 0))),
    hi: meta.leads.map((_, d) => mean(plane(out ?? ref, d, ndviIdx, 2))),
    ob: meta.leads.map((_, d) => mean(obsPlane(d))),
  };
  const patch = meta.patches[pi] ?? meta.patches[0];
  return (
    <div className="lab5">
      <section className="lab5-st" aria-labelledby="st1"><header><span className="mono">01</span><h3 id="st1">Configure</h3><p>Network, location, inputs and what-if edits. Everything here is encoded in the shareable link, except uploaded data.</p></header>
        <div className="lab5-config">
        <div className="card">
          {models.length > 1 && <><div className="group-label" style={{ marginTop: 0 }}>Network</div>
            <div className="arch-pick">{models.map((x) => <button key={x.id} className={x.id === A ? "on" : ""} onClick={() => { setArch(x.id); setOut(null); setMs(null); }}>
              <b>{x.id === "ecotransformer" ? "EcoTransformer" : x.id === "convlstm" ? "ConvLSTM" : "SimVP"}</b>
              <span className="mono">{x.params ? `${(x.params / 1e6).toFixed(2)} M params` : ""}{x.val_r2 != null ? ` · val R² ${x.val_r2.toFixed(2)}` : ""}</span></button>)}</div></>}
          {meta.tiles && meta.tiles.length > 0 && meta.grid && <><div className="group-label">Anywhere in the study area</div>
            <div className="tile-map" style={{ aspectRatio: `${meta.grid.W} / ${meta.grid.H}` }}>
              <img src={`${BASE}layers/${meta.site}_${meta.track}/obs_rgb_${meta.in_keys[meta.in_keys.length - 1]}.png`} alt="" style={{ filter: "url(#tc)" }} onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
              {meta.tiles.map((t) => <button key={t.id} className={t.id === tile ? "on" : ""} title={`tile ${t.row},${t.col} · ${Math.round(t.cover * 100)} % wetland`}
                style={{ left: `${(t.col / meta.grid!.W) * 100}%`, top: `${(t.row / meta.grid!.H) * 100}%`, width: `${(S / meta.grid!.W) * 100}%`, height: `${(S / meta.grid!.H) * 100}%` }}
                onClick={() => setTile(t.id)} />)}
            </div>
            <div className="dim" style={{ fontSize: 11.5, margin: "6px 0 4px" }}>{meta.tiles.length} tiles · click one to run the network there{tile ? <> · <button className="link" onClick={() => setTile(null)}>back to samples</button></> : ""}</div></>}
          <div className="group-label">Sample region</div>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {meta.patches.map((p, i) => <button key={p.id} onClick={() => { setTile(null); setPi(i); }} className={`pill${i === pi && !tile && !custom ? " on" : ""}`} style={{ flexDirection: "column", alignItems: "stretch", padding: 6 }}>
              <img src={LAB + "patches/" + p.thumbs[p.thumbs.length - 1]} alt="" style={{ width: "100%", borderRadius: 6 }} />
              <span style={{ fontSize: 11.5 }}>{p.label}</span></button>)}
          </div>
          <div className="group-label">What-if</div>
          <label style={{ display: "flex", gap: 8, fontSize: 13, alignItems: "center" }}><input type="checkbox" checked={sarOff} onChange={(e) => setSarOff(e.target.checked)} /> Radar (Sentinel-1) off</label>
          <p className="dim" style={{ fontSize: 12 }}>Dropped quarters and radar are zeroed with validity 0, exactly how the model sees clouds in training.</p>
          <div className="group-label">Your own satellite scenes</div>
          <SceneUpload meta={meta} onBuild={(b) => { setX(fromRaw(b.x)); setObs(null); setRef(null); setOut(null); setMs(null); setCustom(b.label); setSeas({ s_in: b.s_in, s_out: b.s_out }); setNotes(b.notes); setUpErr(null); setDrop(Array(T).fill(false)); }} />
          <div className="group-label">Your own tensor (.npy)</div>
          <label className="btn" style={{ width: "100%", justifyContent: "center" }}>Upload .npy<input type="file" accept=".npy" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} /></label>
          <label style={{ display: "flex", gap: 8, fontSize: 12.5, alignItems: "center", marginTop: 8 }}><input type="checkbox" checked={rawIn} onChange={(e) => setRawIn(e.target.checked)} /> physical units (NaN = cloud)</label>
          {custom && <div className="fe-msg ok" style={{ marginTop: 8 }}>Running on <b>{custom}</b></div>}
          {upErr && <div className="fe-msg bad" style={{ marginTop: 8 }}>{upErr}</div>}
          <div className="group-label">Templates (this patch)</div>
          <button className="btn" style={{ width: "100%", justifyContent: "center", marginBottom: 6 }} disabled={!x} onClick={() => x && save(`ecorewind_${patch.id}_physical.npy`, writeNpy(toRaw(x), [T, CIN, S, S]))}>Physical units .npy</button>
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={!x} onClick={() => x && save(`ecorewind_${patch.id}_model.npy`, writeNpy(x, [T, CIN, S, S]))}>Model units .npy</button>
        </div>
          <div className="lab5-inputs">
          <div className="card">
            <div className="card-head"><h3>Input · last {T} quarters before landfall</h3><span className="muted" style={{ fontSize: 12.5 }}>{custom ? `your input: ${custom}` : tile ? `tile ${tile.slice(1).replace("_", ", ")} · click a quarter to drop it` : `${patch.label} · click a quarter to drop it`}</span></div>
            <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
              {(tile || custom ? meta.in_keys.map((k) => "") : patch.thumbs).map((t, i) => tile || custom ? <button key={i} onClick={() => setDrop((d) => d.map((v, j) => (j === i ? !v : v)))} className="q-chip" style={{ opacity: drop[i] ? 0.3 : 1 }}>
                <Canvas data={x ? (() => { const o = new Float32Array(S * S), b = (i * CIN + VALS[0]) * S * S; for (let k = 0; k < S * S; k++) o[k] = x[b + k] * meta.stats[0][1] + meta.stats[0][0]; return o; })() : null} S={S} color={ndviColor} size={92} />
                <div className="mono dim" style={{ fontSize: 10.5 }}>{meta.in_keys[i]}{drop[i] ? " · dropped" : ""}</div></button> : ( <button key={t} onClick={() => setDrop((d) => d.map((v, j) => (j === i ? !v : v)))} style={{ border: 0, background: "none", padding: 0, cursor: "pointer", textAlign: "center" }}>
                <img src={LAB + "patches/" + t} alt={meta.in_keys[i]} style={{ width: 92, height: 92, borderRadius: 8, opacity: drop[i] ? 0.18 : 1, outline: drop[i] ? "2px dashed var(--fail)" : "none" }} />
                <div className="mono dim" style={{ fontSize: 10.5 }}>{meta.in_keys[i]}{drop[i] ? " · dropped" : ""}</div></button>))}
            </div>
          </div>
          </div>
        </div>
      </section>
      <section className="lab5-st" aria-labelledby="st2"><header><span className="mono">02</span><h3 id="st2">Execute</h3><p>Real work only: each stage appears when it starts and reports its own time. Nothing is simulated.</p></header>
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 16, flexWrap: "wrap" }}>
              <button className="btn primary" onClick={run} disabled={!!busy || !x} aria-describedby="run-status">{busy ? "Running…" : `Run ${NET[A] ?? A}`} <Icon name="arrow" size={15} /></button>
              {ms != null && <span className="chip mono" title="Wall-clock inference time in this browser on this device; not a research benchmark">{backend === "webgpu" ? "WebGPU" : "WebAssembly · CPU"} · {ms.toFixed(0)} ms{runInfo?.first ? " · first run" : ""}</span>}
              <button className="btn sm" onClick={exportCard} disabled={!x || (!out && !ref)}><Icon name="download" size={14} />Export result card</button>
              <ShareLink label="Copy experiment link" />
              <div id="run-status" className="stages" aria-live="polite">{stages.map((st) => <div key={st.k} className={`stage ${st.state}`}>
                <span className="stage-m" aria-hidden>{st.state === "done" ? "✓" : st.state === "fail" ? "✗" : st.state === "run" ? "…" : "·"}</span>
                <span>{st.label}{st.note ? <span className="dim"> · {st.note}</span> : null}</span>
                <span className="mono dim">{st.ms != null && st.state === "done" && st.ms > 0 ? `${st.ms.toFixed(0)} ms` : ""}</span></div>)}</div>
              {why && backend === "wasm" && <div className="fe-msg" style={{ width: "100%" }}>Running on the CPU with WebAssembly: {why}. Results are identical; only speed differs.</div>}
              {err && <div className="fe-msg bad" role="alert" style={{ width: "100%" }}>{err}</div>}
              {notes.length > 0 && <div className="fe-msg" style={{ width: "100%" }}>{notes.map((n) => <div key={n}>{n}</div>)}</div>}
              {maxDiff != null && <span className={`badge ${maxDiff < 0.02 ? "pass" : "fail"}`}>matches PyTorch reference · max |Δ| {maxDiff.toFixed(4)} NDVI</span>}
              {!out && ref && <span className="dim" style={{ fontSize: 12.5 }}><Kind k="precomputed">Precomputed reference</Kind> Showing the PyTorch output saved at export time until you run the network here.</span>}
            </div>
      </section>
      <section className="lab5-st" aria-labelledby="st3"><header><span className="mono">03</span><h3 id="st3">Inspect</h3><p>The storm-free forecast, the observation and their difference, per lead quarter.</p></header>
        <div className="lab5-inspect">
          <div className="card">
            <div className="card-head"><h3>Output · storm-free forecast</h3>
              <div className="seg">{meta.leads.map((l, d) => <button key={d} className={lead === d ? "on" : ""} onClick={() => setLead(d)}>{l === 0 ? "lead 0" : `+${l}`}</button>)}</div></div>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              {[["Counterfactual (median)", plane(out ?? ref, lead, ndviIdx, 1), ndviColor],
                ["Observed (with storm)", obsPlane(lead), ndviColor],
                ["Deficit = counterfactual − observed", defPlane(lead), deficitColor],
                ["Uncertainty q10", plane(out ?? ref, lead, ndviIdx, 0), ndviColor],
                ["Uncertainty q90", plane(out ?? ref, lead, ndviIdx, 2), ndviColor]].map(([label, d, col]) => (
                <div key={label as string}><Canvas data={d as Float32Array | null} S={S} color={col as (v: number) => number[]} size={150} />
                  <div className="muted" style={{ fontSize: 12 }}>{label as string}</div></div>))}
            </div>
            <div className="mono dim" style={{ fontSize: 11.5, marginTop: 8 }}>{quarterLabel(meta.out_keys[lead] ?? "")} · patch mean deficit {fmt(mean(defPlane(lead)), 3, true)} NDVI</div>
          </div>
          <div className="card">
            <h3>Patch mean over the forecast horizon</h3>
            <Lines x={chart.x} series={[{ name: "obs", color: "var(--observed)", values: chart.ob },
              { name: "cf", color: "var(--cf)", values: chart.cf, band: [chart.lo, chart.hi], dash: true }]} height={220} />
            <div>{legendItem("Observed", "var(--observed)")}{legendItem("Counterfactual median + q10–q90", "var(--cf)")}</div>
            <p className="note" style={{ marginTop: 12 }}>{`Illustrative single run: ${meta.site === "mississippi" ? "Louisiana" : "Everglades"} ${meta.track === "A" ? "10 m" : "30 m"}, ${meta.cutoff} cutoff, fold ${(meta as any).fold ?? 0}, seed 0.`} The band is the network's raw q10–q90, not the split-conformal interval of the published evaluation. Published numbers come from all folds and seeds, not from this model.</p>
          </div>
        </div>
      </section>
      <section className="lab5-st interp" aria-labelledby="st4"><header><span className="mono">04</span><h3 id="st4">Interpret</h3><p>What this result is, and what it is not.</p></header>
        <div className="lab-ctx">
          <div><span className="lab-ctx-k mono">Network in this lab</span><b>{NET[A] ?? A}</b><span>{meta.site === "mississippi" ? "Louisiana" : "Everglades"} · {meta.track === "A" ? "10 m Sentinel-2" : "30 m HLS"} · {meta.cutoff} cutoff · fold {(meta as any).fold ?? 0} · seed 0</span></div>
          <div><span className="lab-ctx-k mono">This run's validation R²</span><b className="mono">{fmt(models.find((m0) => m0.id === A)?.val_r2 ?? meta.val_r2, 3)}</b><span>calibration-fold pixels, pre-cutoff target pairs; one training run</span></div>
          <div><span className="lab-ctx-k mono">Published test R², same site & resolution</span><b className="mono">{fmt(pubSkill?.NDVI, 3)}</b><span>{pubSkill ? "held-out blocks, storm-free windows, all folds and seeds" : "not available"}</span></div>
          <Kind k="illustrative" />
        </div>
        <p className="dim lab-ctx-note">The two R² values measure different things: the network fits the pre-storm years well, but forecasting later calm quarters on unseen blocks at 30 m is much harder.
          Use the Lab to see how the method works, not to reproduce the published numbers.</p>
        <ul className="lab5-cav"><li>One network, one fold, one seed: an illustration of the method, not a research estimate.</li><li>q10–q90 are the network's raw quantiles, not the split-conformal intervals of the published evaluation.</li><li>A positive deficit means less green than forecast; it is not by itself evidence of storm damage.</li><li>Timings describe this device and this run, not a benchmark.</li></ul>
      </section>
          <details className="guide card">
            <summary>Input specification · what the {meta.n_in} channels are · bring your own patch</summary>
            <div className="chan-story">
              <div><b className="mono">12</b><span>channels in the data cube: 6 reflectance bands, NDVI, NDWI, NDMI, VV, VH, VH/VV <span className="mono dim">src/ecorewind/data/masks.py</span></span></div>
              <div><b className="mono">5</b><span>of them are model values: NDVI, NDMI, NDWI, VV, VH, each robust-normalised (median / IQR of training pixels); gaps filled with that pixel's same-season mean</span></div>
              <div><b className="mono">+5</b><span>validity masks, one per value channel: 1 = observed, 0 = cloud, gap or missing radar (the filled values are flagged, never hidden)</span></div>
              <div><b className="mono">+8</b><span>static layers: elevation, distance to coast, and six ESA WorldCover land-cover fractions <span className="mono dim">trainer.py · STATIC</span></span></div>
              <div><b className="mono">= {meta.n_in}</b><span>input channels per quarter, tensor <span className="mono">({T}, {CIN}, {S}, {S})</span>. ConvLSTM and SimVP append 4 season planes internally (22 channels inside the network); you never supply those.</span></div>
            </div>
            <div className="guide-grid">
              <div><h5>Array</h5><ul>
                <li><b>.npy</b>, float16/32/64, C order, shape <span className="mono">({T}, {CIN}, {S}, {S})</span> = (quarters, channels, rows, cols); a leading batch axis of 1 is accepted.</li>
                <li>{T} <b>consecutive</b> quarterly composites, oldest first, ending the quarter <b>before</b> the event. The network forecasts the next {D} quarters.</li>
                <li>{S} × {S} pixels at the model's resolution ({meta.track === "A" ? "10 m" : "30 m"}, so {S * (meta.track === "A" ? 10 : 30) / 1000} km across).</li>
                <li>Season order is taken from the model's training cutoff: the inputs are treated as {meta.in_keys[0]} … {meta.in_keys[T - 1]} (quarter-of-year matters, the year does not).</li></ul></div>
              <div><h5>Physical units (recommended)</h5><ul>
                <li>Channels 0–2: NDVI, NDMI, NDWI as plain indices in [−1, 1]. Channels 3–4: Sentinel-1 VV and VH backscatter in <b>dB</b>.</li>
                <li>Use <span className="mono">NaN</span> for clouds or missing radar: the page writes the validity masks (channels 5–9) for you.</li>
                <li>Channels 10–17: elevation (m), distance to coast (m), and fractions 0–1 of tree, grass, water, herbaceous wetland, mangrove, other land cover.</li>
                <li>Easiest start: download the physical-units template for a sample patch, edit it in NumPy, upload it back.</li></ul></div>
            </div>
            <table className="t spec-t"><thead><tr><th className="n">Ch</th><th>Name</th><th>Physical unit</th><th>Model unit</th></tr></thead><tbody>
              {meta.channels.map((c, i) => <tr key={c}><td className="n mono">{VALS[i]}</td><td>{c}</td><td>{i < 3 ? "index, −1 … 1" : "dB"}</td><td className="mono">(x − {meta.stats[i][0].toFixed(3)}) / {meta.stats[i][1].toFixed(3)}, gaps 0</td></tr>)}
              {meta.channels.map((c, i) => <tr key={c + "m"}><td className="n mono">{MASKS[i]}</td><td>{c} valid</td><td>1 = observed, 0 = cloud / missing</td><td className="mono">same</td></tr>)}
              {["elevation_m", "coast_dist_m", "lc_tree", "lc_grass", "lc_water", "lc_herb_wetland", "lc_mangrove", "lc_other"].map((c, k) => <tr key={c}><td className="n mono">{STAT[k]}</td><td>{c}</td>
                <td>{c.startsWith("lc_") ? "fraction 0 … 1" : c.endsWith("_m") ? "metres" : ""}</td>
                <td className="mono">{c.startsWith("lc_") ? "same, clipped ±10" : ss?.[k] ? `(x − ${ss[k][0].toFixed(1)}) / ${ss[k][1].toFixed(1)}` : "robust z-score (constants in newer exports)"}</td></tr>)}
            </tbody></table>
          </details>
    </div>
  );
}

export default function Lab() {
  return (
    <div className="lab6">
      <header className="env-night lab6-head">
        <div className="frame wide">
          <p className="t-label label-rule">Lab · the instrument</p>
          <h1 className="t-display">Run the models <em>yourself.</em></h1>
          <p className="t-lede">A trained network, executed on this device, and four statistical baselines that refit as you edit their input. The weights,
            inputs and reference outputs are fixed files; the forecasts are computed here, and every result says which is which.</p>
          <dl className="prov-key">
            <div><dt><Kind k="precomputed" /></dt><dd>satellite composites, sampled pixel histories, network weights, sample tensors, the PyTorch reference output</dd></div>
            <div><dt><Kind k="browser" /></dt><dd>every baseline refit, residual band, deficit and chart</dd></div>
            <div><dt><Kind k="inference" /></dt><dd>the network forecast after you press Run (WebGPU, or WebAssembly on the CPU)</dd></div>
            <div><dt><Kind k="synthetic" /></dt><dd>the bundled example GeoTIFFs: invented data that shows the input format</dd></div>
          </dl>
        </div>
      </header>
      <LabScene />
      <section className="env-night lab6-sec" id="ne">
        <div className="frame wide">
          <div className="lab6-h"><span className="t-label">Instrument A</span><h2 className="t-title">Neural engine · <em>a trained network on your device</em></h2>
            <p className="t-body">Input: the last eight quarters of a 64 × 64-pixel patch, 18 channels. Output: a storm-free forecast for the post-landfall composite and the eight quarters after the cutoff.</p></div>
          <NeuralEngine />
        </div>
      </section>
      <section className="env-paper lab6-sec" id="fe">
        <div className="frame wide">
          <div className="lab6-h"><span className="t-label">Instrument B</span><h2 className="t-title">Statistical engine · <em>any pixel, any series</em></h2>
            <p className="t-body">Browser ports of four of the six baselines (persistence, climatology, harmonic with and without trend). On unedited pixels they match the
              published Python forecasts to within 0.0004 NDVI. Synthetic control and LightGBM need the training folds and are not ported.</p></div>
          <ForecastEngine />
          <p className="dim" style={{ fontSize: 12.5, marginTop: 30 }}>Training times are in <Link to="/models">Models</Link> and the compute log in <Link to="/reports">Reports</Link>.</p>
        </div>
      </section>
    </div>
  );
}

function LabScene() {
  const { data: maps } = useMaps();
  const m = maps?.mississippi_B;
  if (!m || !m.layers[cfPath("simvp", "ida", "cf_ndvi", 0)]) return null;
  const pre = imageKeys(m).filter((k) => k < "2021Q3").slice(-1)[0];
  const U = { src: layerURL("mississippi_B", `obs_rgb_${pre}.png`), filter: "url(#tc) saturate(.3) brightness(.4)" };
  const steps: Step[] = [
    { shot: { src: layerURL("mississippi_B", `obs_rgb_${pre}.png`), filter: "url(#tc)" }, tag: "obs", hud: `Input · last quarter ${pre}`, kicker: "What the network does", title: <>Eight quarters <em>in.</em></>, body: "18 channels each: greenness, moisture, water, radar, validity masks and terrain. 30 m HLS, Louisiana." },
    { shot: { src: layerURL("mississippi_B", cfPath("simvp", "ida", "cf_ndvi", 0)), under: U }, fx: "iris", tag: "mdl", hud: "SimVP · storm-free forecast", title: <>A storm-free marsh <em>out.</em></>, body: "Forecast with a q10–q90 range for every pixel and every lead quarter." },
    { shot: { src: layerURL("mississippi_B", cfPath("simvp", "ida", "deficit", 0)), under: U }, fx: "scan", tag: "drv", hud: "Forecast − observed", title: <>Then the <em>difference.</em></>, body: "Below, run the same kind of network on your own device, change its inputs, and watch the forecast move." },
  ];
  return <MosaicScene id="lab-scene" steps={steps} height={100} />;
}
