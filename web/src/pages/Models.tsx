import { ReactNode, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Empty, Icon, Seg, Term, Verdict } from "../components/ui";
import { Bars, Scatter, TimeChart, ValueBars, legendItem } from "../components/charts";
import { colorOf, fmt, modelName, Registry, Results, TRACKS, useJSON, useMaps, useResults } from "../lib/data";
import { modelCounts } from "../lib/claims";
import { Coverflow } from "../components/Cinema2";
import { cfPath } from "../lib/explore";
import { attrOf, cutoffLabel, isPlacebo, leadKey, skillOf, verdictOf } from "../lib/derive";
import { imageKeys, layerURL, sampleDeficits, skillAny, usePixels } from "../lib/explore";
import { FAM_LABEL, FAM_ORDER, famOf, meta, MODEL_META } from "../lib/models";

export const ABOUT: Record<string, { idea: string; how: string; arch?: string[] }> = {
  persistence: { idea: "The last observed value carries forward.", how: "Forecast = most recent valid pre-cutoff value per pixel. The floor every model must beat." },
  climatology: { idea: "Each pixel's seasonal average.", how: "Mean of all pre-cutoff observations of the same calendar quarter. Strong because wetlands are highly seasonal." },
  harmonic: { idea: "CCDC-style harmonic regression with a trend.", how: "Huber-robust fit of mean + linear trend + annual and semi-annual cosines; the trend extrapolates poorly from short records." },
  harmonic_notrend: { idea: "Harmonic regression without the trend (amendment A1).", how: "Same robust harmonic fit, trend term dropped. Added before Phase 3 because the trended version under-performed climatology." },
  synth_control: { idea: "Difference-in-differences against unaffected neighbours.", how: "Each pixel's pre-storm offset from matched, least-exposed donor blocks of the same land cover, applied to the donors' observed post-cutoff values. Sees post-storm neighbour data, which is why it is hard to beat." },
  lgbm: { idea: "Gradient-boosted trees on lags.", how: "LightGBM quantile regression (q10/q50/q90) on 4 lags of every channel, season, horizon, static context and 3×3/7×7 neighbourhood means." },
  convlstm: { idea: "Convolutional LSTM over the 8-quarter input.", how: "2-layer ConvLSTM (hidden 32) → conv head emitting all horizons × channels × 3 quantiles. v1 continuity baseline.",
    arch: ["8 quarters × 18 ch (+4 season planes)", "ConvLSTM ×2", "conv head", "D × 5 × 3 quantiles"] },
  simvp: { idea: "SimVP: simple, strong spatiotemporal predictor.", how: "Per-frame conv encoder (↓4), gated spatiotemporal translator (gSTA ×4) over stacked time, conv decoder with a skip, quantile heads per horizon.",
    arch: ["8 quarters × 18 ch (+4 season planes)", "conv encoder ↓4", "gSTA translator ×4", "decoder ↑4 + skip", "q10 / q50 / q90"] },
  ecotransformer: { idea: "EcoTransformer v2: SAR-gated factorised attention.", how: "Optical and radar patch embeddings fused by a learned SAR gate, static context added, factorised time/space attention ×4, learned horizon queries with quarter-of-year embedding, quantile heads.",
    arch: ["8 quarters × 18 ch, 8×8 patches", "SAR gate", "time ⟂ space attention ×4", "horizon queries", "quantile heads"] },
};

const FAM_Q: Record<string, string> = {
  baseline: "The question: how far do simple, transparent forecasts get? Every claim is measured against the strongest of these (amendment A1 made that bar stricter).",
  deep: "The question: do spatiotemporal networks forecast the storm-free marsh better than the baselines? Pre-registered answer: report it plainly either way. They do not.",
  ablation: "The question: which ingredient of EcoTransformer v2 matters (radar, masks, statics, history length, smoothness)? Judged on validation R² only; no ablation changes the published models.",
  transfer: "The question: does a network trained on one wetland work on the other? Answer: no. Test R² falls below zero.",
  experimental: "The question: does conditioning on inland donor pixels help? Declared after results were seen, so it is reported separately and never counted in a verdict.",
};

function Status({ m }: { m: Registry }) {
  if (m.family === "experimental") return <span className="badge exp">{m.status === "done" ? "experimental · post hoc" : "experimental · planned"}</span>;
  return m.status === "done" ? <span className="badge pass">done</span> : m.status === "running" ? <span className="badge exp">running</span> : <span className="badge plan">planned</span>;
}

type Cell = { v: number; src: "leaderboard" | "phase5" } | null;
const SITES3: [string, string, string][] = [["mississippi", "A", "Louisiana · 10 m"], ["mississippi", "B", "Louisiana · 30 m"], ["everglades", "B", "Everglades · 30 m"]];

function SkillCell({ c }: { c: Cell }) {
  if (!c) return <td className="n dim">—</td>;
  const w = Math.max(0, Math.min(1, c.v / 0.85));
  return <td className="n skill">
    <span className="skill-bar"><span style={{ width: `${w * 100}%`, background: c.v < 0 ? "var(--fail)" : c.src === "phase5" ? "rgba(var(--accent-rgb),.45)" : "var(--cf)" }} /></span>
    <span className={c.src === "phase5" ? "p5" : ""}>{c.v.toFixed(3)}{c.src === "phase5" ? "†" : ""}</span>
  </td>;
}

export default function Models() {
  const { data: r } = useResults();
  const { data: maps } = useMaps();
  const [sort, setSort] = useState<"LA10" | "LA30" | "FL30" | "rmse">("LA10");
  if (!r) return <div className="page wrap" aria-busy="true"><div className="skeleton" style={{ height: 500 }} /></div>;
  const mc = modelCounts(r);
  const mapped = maps ? new Set(Object.values(maps).flatMap((x) => x.models)) : new Set<string>();
  const done = r.registry.filter((m) => m.status === "done").map((m) => m.id).filter((id) => MODEL_META[id]);
  const primary = done.filter((id) => ["baseline", "deep"].includes(famOf(id)));
  const variants = done.filter((id) => !primary.includes(id));
  const sk = (id: string, s: string, t: string) => r.leaderboard.find((l) => l.model === id && l.site === s && l.track === t);
  const key = (id: string) => sort === "LA10" ? sk(id, "mississippi", "A")?.NDVI : sort === "LA30" ? sk(id, "mississippi", "B")?.NDVI : sort === "FL30" ? sk(id, "everglades", "B")?.NDVI : -(sk(id, "mississippi", "A")?.rmse ?? 9);
  const ranked = [...primary].sort((a, b) => (key(b) ?? -9) - (key(a) ?? -9));
  const p5 = (id: string, f: "val_r2" | "test_r2") => { const x = r.phase5.filter((y) => String(y.model).replace(/_s\d+$/, "") === id && y.site === "everglades" && y[f] != null).map((y) => +y[f]); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
  const p5any = (id: string, f: "val_r2" | "test_r2") => { const x = r.phase5.filter((y) => String(y.model).replace(/_s\d+$/, "") === id && y[f] != null).map((y) => +y[f]); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
  return (
    <div className="mo6">
      <header className="env-night mo6-head">
        <div className="frame wide">
          <p className="t-label label-rule">Models · the catalogue</p>
          <h1 className="t-display">{mc.total} trained models, <em>one benchmark.</em></h1>
          <div className="mo6-count">
            <div><b className="t-num">{mc.primary}</b><span>primary models<br />{mc.baseline} baselines · {mc.deep} networks</span></div>
            <div><b className="t-num">{mc.total - mc.primary}</b><span>variants<br />{mc.ablation} ablations · {mc.transfer} transfers · {mc.experimental} post hoc</span></div>
            <div><b className="t-num">{mapped.size}</b><span>with published maps<br />{maps ? Object.entries(maps).map(([k, v]) => `${v.models.length} ${k.startsWith("miss") ? "LA" : "FL"} ${k.endsWith("A") ? "10 m" : "30 m"}`).join(" · ") : ""}</span></div>
            <div><b className="t-num">0</b><span>networks that beat<br />the best baseline</span></div>
          </div>
          <p className="t-lede">Every model forecasts the same pixels on held-out spatial blocks. Skill is NDVI <Term k="r2">R²</Term> on the test folds in storm-free
            windows. Validation R² (calibration fold, pre-cutoff pairs) is shown only where it is the pre-registered criterion, and never mixed with test R².</p>
        </div>
      </header>

      {maps?.mississippi_A && <ModelWorlds r={r} m={maps.mississippi_A} ids={primary} />}
      <section className="env-night mo6-spec">
        <div className="frame wide">
          <p className="t-label">The nine primary models · deficit just after Ida's landfall, Louisiana 10 m</p>
          <div className="mo6-plates">{primary.sort((a, b) => FAM_ORDER.indexOf(famOf(a)) - FAM_ORDER.indexOf(famOf(b))).map((id) => {
            const tests = r.verdict.filter((v) => v.model === id), a0 = attrOf(r, "mississippi", "A", "ida", id, "lead 0");
            const has = maps?.mississippi_A?.layers[`${id}/ida/deficit_L0.png`];
            return <Link key={id} to={`/models/${id}`} className={`mo6-plate ${famOf(id)}`}>
              <div className="mo6-img mdl">{has ? <><img src={layerURL("mississippi_A", `${id}/ida/deficit_L0.png`)} alt={`${meta(id).name} deficit map`} loading="lazy" />
                <img className="rev" src={layerURL("mississippi_A", `${id}/ida/cf_ndvi_L0.png`)} alt="" loading="lazy" /><span className="tag tl drv-t">Derived</span><span className="mo6-rw mono">◀◀ no-storm world</span></>
                : <span className="mo6-na">no map published</span>}</div>
              <div className="mo6-txt"><span className="t-label">{famOf(id) === "deep" ? "Network" : "Baseline"}</span><h3>{meta(id).name}</h3>
                <p>{ABOUT[id]?.idea ?? meta(id).blurb}</p>
                <dl className="mo6-r2">{([["LA 10 m", "mississippi", "A"], ["LA 30 m", "mississippi", "B"], ["FL 30 m", "everglades", "B"]] as const).map(([l, s, t]) => { const v = sk(id, s, t)?.NDVI;
                  return <div key={l}><dt className="mono">{l}</dt><dd><i style={{ width: `${Math.max(0, Math.min(1, (v ?? 0) / 0.8)) * 100}%` }} className={v != null && v < 0 ? "neg" : ""} /><span className="mono">{v != null ? v.toFixed(3) : "—"}</span></dd></div>; })}</dl>
                <div className="mo6-foot"><span className="mono">deficit {fmt(a0?.deficit, 3, true)}</span>
                  <span className="mo6-tests" title="placebo-in-time verdicts">{tests.map((v, k) => <i key={k} className={v.pass ? "p" : "f"} />)}</span></div></div>
            </Link>; })}</div>
          <p className="dim mo6-note">Bars: test NDVI R² (held-out blocks, storm-free windows), scaled to 0.8. Squares: placebo-in-time verdicts (filled = pass) across sites, resolutions and windows.</p>
        </div>
      </section>

      <section className="env-paper mo6-mx">
        <div className="frame wide">
          <div className="mo6-mx-h"><div><p className="t-label label-rule">Comparison · test split only</p><h2 className="t-title">Simple beat <em>sophisticated.</em></h2></div>
            <div className="ctl-group" role="group" aria-label="Sort by">{([["LA10", "R² LA 10 m"], ["LA30", "R² LA 30 m"], ["FL30", "R² FL 30 m"], ["rmse", "RMSE LA 10 m"]] as const).map(([k, l]) =>
              <button key={k} className="ctl sm" aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}</div></div>
          <div className="tscroll"><table className="mo6-t">
            <caption className="sr">Test-split metrics of the nine primary models</caption>
            <thead><tr><th scope="col">Model</th><th scope="col">Family</th><th scope="col" className="n">R² LA 10 m</th><th scope="col" className="n">R² LA 30 m</th><th scope="col" className="n">R² FL 30 m</th>
              <th scope="col" className="n">RMSE LA 10 m</th><th scope="col" className="n">90 % coverage LA 10 m</th><th scope="col" className="n">Params</th><th scope="col" className="n">Placebo (primary)</th></tr></thead>
            <tbody>{ranked.map((id, k) => { const a = sk(id, "mississippi", "A"), pv = r.verdict.filter((v) => v.model === id && v.stat === "primary"), reg = r.registry.find((x) => x.id === id);
              return <tr key={id} className={k === 0 ? "top" : ""}><th scope="row"><Link to={`/models/${id}`}>{meta(id).name}</Link>{reg?.uses_post_cutoff_info ? <span className="dim"> · sees post-storm donors</span> : null}</th>
                <td>{famOf(id) === "deep" ? "network" : "baseline"}</td>
                {(["A", "B"] as const).map((t) => <td key={t} className="n mono">{fmt(sk(id, "mississippi", t)?.NDVI, 3)}</td>)}
                <td className="n mono">{fmt(sk(id, "everglades", "B")?.NDVI, 3)}</td><td className="n mono">{fmt(a?.rmse, 4)}</td><td className="n mono">{fmt(a?.coverage, 3)}</td>
                <td className="n mono">{reg?.params ? `${(reg.params / 1e6).toFixed(2)} M` : "—"}</td><td className="n mono">{pv.filter((v) => v.pass).length}/{pv.length}</td></tr>; })}</tbody></table></div>
          <p className="t-body mo6-mx-note">Synthetic control uses post-landfall observations of less-exposed donor pixels by design; every other model forecasts from pre-storm history only.
            Its donors are chosen with an NDVI-drop proxy, an outcome-based quantity (see <Link to="/evidence#limits">limitations</Link>).</p>
        </div>
      </section>

      <section className="env-night mo6-var">
        <div className="frame wide">
          <p className="t-label label-rule">The ten variants · each answers one question</p>
          <div className="mo6-q">{(["ablation", "transfer", "experimental"] as const).map((f) => { const ids = variants.filter((id) => famOf(id) === f); if (!ids.length) return null;
            return <div key={f} className="mo6-qg"><h3 className="t-head">{FAM_LABEL[f]}</h3><p className="t-body">{FAM_Q[f]}</p>
              <ol>{ids.map((id) => { const par = meta(id).parent, dv = par ? (p5(id, "val_r2") ?? 0) - (p5(par, "val_r2") ?? 0) : null, tr2 = p5any(id, "test_r2");
                return <li key={id}><Link to={`/models/${id}`}><b>{meta(id).short}</b><span>{VARIANT_NOTE[id] ?? meta(id).blurb}</span>
                  <span className="mono mo6-dv">{dv != null && f !== "experimental" ? `Δ val ${fmt(dv, 3, true)}` : ""}</span><span className="mono dim">{tr2 != null ? `test ${fmt(tr2, 3)}` : ""}</span></Link></li>; })}</ol></div>; })}</div>
          <p className="dim mo6-note">Δ val: validation NDVI R² minus the parent's (Everglades 30 m; the pre-registered ablation criterion). Test: Phase 5 test R², for information; transfer values are on the target site.
            Regenerated tables: <span className="mono">reports/phase_5_gpu_results.md</span>.</p>
        </div>
      </section>
    </div>
  );
}

function ModelWorlds({ r, m, ids }: { r: Results; m: { layers: Record<string, boolean>; keys: string[] } & any; ids: string[] }) {
  const pre = imageKeys(m).filter((k: string) => k < "2021Q3").slice(-1)[0];
  const U = { src: layerURL("mississippi_A", `obs_rgb_${pre}.png`), filter: "url(#tc) saturate(.3) brightness(.38)" };
  const order = ["persistence", "climatology", "harmonic", "harmonic_notrend", "lgbm", "synth_control", "convlstm", "simvp", "ecotransformer", "simvp__nbr"].filter((id) => m.layers[cfPath(id, "ida", "cf_ndvi", 0)]);
  return <Coverflow id="worlds" kicker="Ten models · ten storm-free worlds" title={<>Same marsh, same moment. <em>Ten different counterfactuals.</em></>}
    cards={order.map((id) => { const sk = r.leaderboard.find((l) => l.model === id && l.site === "mississippi" && l.track === "A");
      return { shot: { src: layerURL("mississippi_A", cfPath(id, "ida", "cf_ndvi", 0)), under: U }, title: meta(id).name,
        sub: `${FAM_LABEL[famOf(id) as keyof typeof FAM_LABEL]}${ids.includes(id) ? "" : " · variant"} · no-storm NDVI just after landfall`,
        big: sk ? sk.NDVI.toFixed(3) : undefined, bigLabel: sk ? "test R²" : undefined, href: `#/models/${id}` }; })} />;
}

function ModelCard({ m, r }: { m: Registry; r: Results }) {
  const base = m.id.replace(/__.*$/, "").replace(/_(off|concat)$/, "");
  const sk = skillOf(r, m.id, "mississippi", "A") ?? skillOf(r, m.id, "everglades", "B");
  const p5 = r.phase5.filter((x) => (x.model ?? "").replace(/_s\d+$/, "") === m.id || x.label?.startsWith(m.name));
  const planned = m.status !== "done";
  return (
    <Link to={`/models/${m.id}`} className="card" style={{ color: "var(--text)", borderStyle: planned ? "dashed" : "solid", opacity: planned ? 0.75 : 1 }}>
      <div className="card-head"><span><span className="dot" style={{ background: meta(m.id).color }} /><b>{m.name}</b></span><Status m={m} /></div>
      <div className="muted" style={{ fontSize: 13, minHeight: 40 }}>{ABOUT[m.id]?.idea ?? (MODEL_META[m.id] ? `${MODEL_META[m.id].blurb}${m.parent ? ` · variant of ${modelName(m.parent)}` : ""}.` : "Reserved slot.")}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        {m.params && <span className="chip">{(m.params / 1e6).toFixed(2)} M params</span>}
        {m.uses_post_cutoff_info && <span className="chip" style={{ color: "var(--warn)" }}>sees post-storm neighbours</span>}
        {!m.preregistered && <span className="chip" style={{ color: "var(--warn)" }}>post hoc</span>}
        {sk && <span className="chip mono">R² {sk.NDVI.toFixed(3)}</span>}
        {p5.length > 0 && p5[0].val_r2 != null && <span className="chip mono">val R² {(+p5[0].val_r2).toFixed(3)}</span>}
        {m.lab_exportable && <span className="chip" style={{ color: "var(--cf)" }}>in the live lab</span>}
      </div>
    </Link>
  );
}

const SITE4: [string, string, string][] = [["mississippi", "A", "Louisiana · 10 m"], ["mississippi", "B", "Louisiana · 30 m"], ["everglades", "B", "Everglades · 30 m"], ["everglades", "A", "Everglades · 10 m"]];
const comparatorOf = (id: string) => meta(id).parent ?? (famOf(id) === "deep" ? "synth_control" : id === "climatology" ? "harmonic_notrend" : "climatology");
type Curve = { site: string; track: string; model: string; cutoff: string; fold: number; val_r2: (number | null)[]; best: number };

const Fig = ({ n, title, cap, children, wide }: { n: number; title: string; cap?: ReactNode; children: ReactNode; wide?: boolean }) => (
  <figure className={`fig ${wide ? "wide" : ""}`}><figcaption><span className="sh-k">Fig. {n}</span><h3>{title}</h3>{cap && <p>{cap}</p>}</figcaption>{children}</figure>
);

function SkillCompare({ r, id, other }: { r: Results; id: string; other: string }) {
  const rows = SITE4.map(([s, t, l]) => ({ l, a: skillAny(r, id, s, t), b: skillAny(r, other, s, t) })).filter((x) => x.a || x.b);
  const lo = Math.min(-0.1, ...rows.flatMap((x) => [x.a?.v ?? 0, x.b?.v ?? 0])), hi = Math.max(0.9, ...rows.flatMap((x) => [x.a?.v ?? 0, x.b?.v ?? 0]));
  const X = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return <div className="cmp">{rows.map((x) => <div key={x.l} className="cmp-row"><span className="cmp-l">{x.l}</span>
    <span className="cmp-track"><span className="cmp-zero" style={{ left: `${X(0)}%` }} />
      {x.b && <span className="cmp-bar b" style={{ left: `${Math.min(X(0), X(x.b.v))}%`, width: `${Math.abs(X(x.b.v) - X(0))}%` }} />}
      {x.a && <span className="cmp-bar a" style={{ left: `${Math.min(X(0), X(x.a.v))}%`, width: `${Math.abs(X(x.a.v) - X(0))}%`, background: meta(id).color }} />}</span>
    <span className="mono cmp-v">{x.a ? x.a.v.toFixed(3) : "—"}<span className="dim"> / {x.b ? x.b.v.toFixed(3) : "—"}</span></span></div>)}
    <div className="cmp-key"><span><i style={{ background: meta(id).color }} />{meta(id).short}</span><span><i className="b" />{meta(other).short}</span>
      <span className="dim">NDVI R², held-out blocks{rows.some((x) => x.a?.src === "phase5" || x.b?.src === "phase5") ? " · variants: Phase 5 test R²" : ""}</span></div></div>;
}

function SeedPlot({ r, id, other }: { r: Results; id: string; other: string }) {
  const rows = (mid: string) => r.phase5.filter((x) => String(x.model).replace(/_s\d+$/, "") === mid);
  const A = rows(id), B = rows(other);
  const sites = [...new Set([...A, ...B].map((x) => `${x.site}|${x.track}`))];
  if (!A.length) return <p className="dim">No GPU runs for this model.</p>;
  const all = [...A, ...B].map((x) => +x.val_r2), lo = Math.min(...all) - 0.03, hi = Math.max(...all) + 0.03, X = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return <div className="seeds">{sites.map((k) => { const [s, t] = k.split("|"), a = A.filter((x) => x.site === s && x.track === t), b = B.filter((x) => x.site === s && x.track === t);
    return <div key={k} className="seed-row"><span className="cmp-l">{s === "mississippi" ? "Louisiana" : "Everglades"} · {t === "A" ? "10 m" : "30 m"}</span>
      <span className="seed-track">{b.map((x, i) => <span key={"b" + i} className="seed b" style={{ left: `${X(+x.val_r2)}%` }} title={`${meta(other).short} seed ${x.seed}: ${(+x.val_r2).toFixed(3)}`} />)}
        {a.map((x, i) => <span key={"a" + i} className="seed a" style={{ left: `${X(+x.val_r2)}%`, background: meta(id).color }} title={`${meta(id).short} seed ${x.seed}: ${(+x.val_r2).toFixed(3)}`} />)}</span>
      <span className="mono cmp-v">{a.length ? (a.reduce((q, x) => q + +x.val_r2, 0) / a.length).toFixed(3) : "—"}<span className="dim"> / {b.length ? (b.reduce((q, x) => q + +x.val_r2, 0) / b.length).toFixed(3) : "—"}</span></span></div>; })}
    <div className="seed-axis"><span>{lo.toFixed(2)}</span><span>validation NDVI R² · one mark per seed</span><span>{hi.toFixed(2)}</span></div></div>;
}

function CurveCompare({ curves, id, other }: { curves: Curve[]; id: string; other: string }) {
  const sites = [...new Set(curves.filter((c) => c.model.replace(/_s\d+$/, "") === id).map((c) => `${c.site}|${c.track}`))];
  const [k, setK] = useState(sites[0] ?? "");
  const [s, t] = (k || sites[0] || "|").split("|");
  const mine = curves.filter((c) => c.model.replace(/_s\d+$/, "") === id && c.site === s && c.track === t);
  const theirs = curves.filter((c) => c.model.replace(/_s\d+$/, "") === other && c.site === s && c.track === t);
  if (!mine.length) return <p className="dim">No training curves for this model.</p>;
  const n = Math.max(...[...mine, ...theirs].map((c) => c.val_r2.length));
  const med = (cs: Curve[]) => Array.from({ length: n }, (_, e) => { const v = cs.map((c) => c.val_r2[e]).filter((x): x is number => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; });
  const clip = (v: number | null) => (v == null ? null : Math.max(-0.2, v));
  return <>
    {sites.length > 1 && <div style={{ marginBottom: 10 }}><Seg value={k || sites[0]} onChange={setK} options={sites.map((x) => [x, x.replace("mississippi|", "Louisiana · ").replace("everglades|", "Everglades · ").replace("· A", "· 10 m").replace("· B", "· 30 m")] as [string, string])} /></div>}
    <TimeChart x={Array.from({ length: n }, (_, i) => String(i + 1))} height={260} ymin={-0.2} ymax={1} width={760} focus={id}
      series={[...theirs.map((c, i) => ({ id: "t" + i, name: meta(other).short, color: "var(--mark3)", values: c.val_r2.map(clip), width: 0.8, opacity: 0.5 })),
        ...mine.map((c, i) => ({ id: "m" + i, name: `${meta(id).short} · ${c.cutoff} k${c.fold}`, color: meta(id).color, values: c.val_r2.map(clip), width: 0.8, opacity: 0.45 })),
        ...(theirs.length ? [{ id: "tm", name: `${meta(other).short} median`, color: "var(--mark2)", values: med(theirs).map(clip), width: 2.2, dash: true }] : []),
        { id, name: `${meta(id).short} median`, color: meta(id).color, values: med(mine).map(clip), width: 2.6 }]} />
    <div className="cmp-key"><span><i style={{ background: meta(id).color }} />{meta(id).short} · {mine.length} trainings</span>{theirs.length > 0 && <span><i className="b" />{meta(other).short} · {theirs.length}</span>}<span className="dim">epoch → validation NDVI R²; thick = median</span></div>
  </>;
}

function DeficitLeads({ id, other }: { id: string; other: string }) {
  const { data: maps } = useMaps();
  const sts = maps ? Object.keys(maps).filter((st) => maps[st].models.includes(id)) : [];
  const [st, setSt] = useState<string | null>(null);
  const S = st && sts.includes(st) ? st : sts.find((x) => x === "everglades_B") ?? sts[0] ?? null;
  const { data: px, loading } = usePixels(S);
  if (!sts.length) return <p className="dim">No pixel samples for this model.</p>;
  const m = maps![S!], cuts = Object.keys(m.cutoffs).sort((a, b) => +isPlacebo(a) - +isPlacebo(b));
  const series = cuts.flatMap((c) => {
    const d = sampleDeficits(px, c), leads = m.cutoffs[c].leads;
    const row = (mid: string, col: string, w: number) => d[mid] ? [{ id: mid + c, name: `${meta(mid).short} · ${isPlacebo(c) ? "placebo " + c.match(/\d{4}/)?.[0] : "storm"}`, color: col,
      values: leads.map((l) => { const j = d[mid].leads.indexOf(l); return j >= 0 ? d[mid].mean[j] : null; }), width: w, dash: isPlacebo(c), dots: !isPlacebo(c) }] : [];
    return [...row(other, "var(--mark3)", 1.4), ...row(id, isPlacebo(c) ? "var(--placebo)" : meta(id).color, isPlacebo(c) ? 1.4 : 2.6)];
  });
  const L = Math.max(...cuts.map((c) => m.cutoffs[c].leads.length));
  return <>
    {sts.length > 1 && <div style={{ marginBottom: 10 }}><Seg value={S!} onChange={setSt} options={sts.map((x) => [x, x.replace("mississippi_", "Louisiana · ").replace("everglades_", "Everglades · ").replace("· A", "· 10 m").replace("· B", "· 30 m")] as [string, string])} /></div>}
    {loading ? <div className="skeleton" style={{ height: 240 }} /> : <TimeChart x={Array.from({ length: L }, (_, i) => (i === 0 ? "landfall" : `+${i}q`))} height={250} width={760} series={series} focus={id + cuts[0]} />}
    <div className="cmp-key"><span><i style={{ background: meta(id).color }} />{meta(id).short} · storm (solid) · placebo years (dashed)</span><span><i className="b" />{meta(other).short}</span>
      <span className="dim">mean counterfactual − observed NDVI over 3000 sampled pixels; placebo lines should sit at 0</span></div>
  </>;
}

export function ModelDetail() {
  const { id = "" } = useParams();
  const { data: r } = useResults();
  const { data: curves } = useJSON<Curve[]>("training/curves.json");
  const m = r?.registry.find((x) => x.id === id);
  const about = ABOUT[id];
  if (!r) return <div className="page wrap"><div className="skeleton" style={{ height: 500 }} /></div>;
  if (!m && !about && !MODEL_META[id]) return <div className="page wrap"><Empty title="Unknown model">No model called “{id}”. <Link to="/models">Back to the zoo</Link>.</Empty></div>;
  const mm = meta(id), other = comparatorOf(id), isVariant = !!mm.parent;
  const kids = r.registry.filter((x) => x.parent === id);
  const p5 = r.phase5.filter((x) => String(x.model).replace(/_s\d+$/, "") === id);
  const gpuH = p5.reduce((a, x) => a + (+x.minutes || 0), 0) / 60;
  const tests = r.verdict.filter((v) => v.model === id);
  const params = m?.params ?? null;
  const best = SITE4.map(([s, t]) => skillAny(r, id, s, t)).filter(Boolean)[0];
  let fig = 0;
  return (
    <div className="page wrap md">
      <Link to="/models" className="chip">← Model zoo</Link>
      <header className="md-head">
        <div className="eyebrow">{FAM_LABEL[mm.fam]}{mm.parent ? ` · variant of ${meta(mm.parent).name}` : ""}</div>
        <h1><span className="md-dot" style={{ background: mm.color }} />{mm.name}</h1>
        <p className="md-lead">{isVariant ? VARIANT_NOTE[id] ?? mm.blurb : about?.idea ?? mm.blurb}</p>
        <div className="md-kpis">
          <div><b>{best ? best.v.toFixed(3) : "—"}</b><span>{best?.src === "phase5" ? "test NDVI R² (Phase 5)" : "NDVI R², held-out blocks"}</span></div>
          <div><b>{tests.length ? `${tests.filter((t) => t.pass).length}/${tests.length}` : "—"}</b><span>{tests.length ? "placebo tests passed" : "not in the pre-registered test"}</span></div>
          <div><b>{p5.length ? (p5.reduce((a, x) => a + +x.val_r2, 0) / p5.length).toFixed(3) : "—"}</b><span>validation R², mean of {p5.length || 0} runs</span></div>
          <div><b>{gpuH ? `${gpuH.toFixed(1)} h` : "CPU"}</b><span>{gpuH ? "T4 GPU time" : "no GPU needed"}</span></div>
          <div><b>{params ? `${(params / 1e6).toFixed(2)} M` : mm.fam === "baseline" ? "—" : "≈ parent"}</b><span>parameters</span></div>
        </div>
      </header>

      {about && <section className="md-sec"><div className="md-how"><div><span className="sh-k">How it works</span><p>{about.how}</p></div>
        {about.arch && <div className="arch-flow">{about.arch.map((x, i) => <span key={x} className="arch-step"><i>{String(i + 1).padStart(2, "0")}</i>{x}</span>)}</div>}</div></section>}

      <section className="md-sec">
        <div className="md-sec-h"><h2>{isVariant ? `Against its parent, ${meta(other).name}` : `Against ${meta(other).name}`}</h2>
          <p className="muted">{isVariant ? "Every chart overlays the variant on the model it was derived from, same data, same folds." : `Compared with ${famOf(id) === "deep" ? "the strongest baseline" : "a reference baseline"} on the same pixels and folds.`}</p></div>
        <div className="figs">
          <Fig n={++fig} title="Skill by site and resolution" cap="Bars from zero; negative R² means worse than predicting the mean."><SkillCompare r={r} id={id} other={other} /></Fig>
          {p5.length > 0 && <Fig n={++fig} title="Validation R², seed by seed" cap="Each mark is one training run (all folds pooled)."><SeedPlot r={r} id={id} other={other} /></Fig>}
          {curves && famOf(id) !== "baseline" && <Fig n={++fig} title="Training curves" cap="Validation NDVI R² per epoch for every cutoff × fold × seed. Early stopping keeps the best epoch." wide><CurveCompare curves={curves} id={id} other={other} /></Fig>}
          <Fig n={++fig} title="Damage over time, storm vs calm years" cap="A trustworthy model shows a deficit after the storm and flat lines in the placebo years." wide><DeficitLeads id={id} other={other} /></Fig>
        </div>
      </section>

      {tests.length > 0 && <section className="md-sec">
        <div className="md-sec-h"><h2>Attribution and placebo verdicts</h2></div>
        <div className="card pad0"><table className="t md-t">
          <thead><tr><th>Site · resolution</th><th>Event</th><th className="n">Deficit at landfall</th><th className="c">Verdict</th><th className="n">Deficit, quarters 1–3</th><th className="c">Verdict</th></tr></thead>
          <tbody>{SITE4.map(([s, t, l]) => {
            const e = s === "mississippi" ? "ida" : "irma", a0 = attrOf(r, s, t, e, id, "lead 0"), a1 = attrOf(r, s, t, e, id, "leads 1-3");
            if (!a0 && !a1) return null;
            return <tr key={s + t}><td>{l}</td><td>{e === "ida" ? "Ida 2021" : "Irma 2017"}</td>
              <td className="n mono">{fmt(a0?.deficit, 3, true)}</td><td className="c"><Verdict pass={verdictOf(r, s, t, id, "lead0")?.pass} /></td>
              <td className="n mono">{fmt(a1?.deficit, 3, true)}</td><td className="c"><Verdict pass={verdictOf(r, s, t, id, "primary")?.pass} /></td></tr>;
          })}</tbody></table></div>
      </section>}

      {!isVariant && famOf(id) !== "experimental" && SITE4.some(([s, t]) => skillOf(r, id, s, t)) && <section className="md-sec">
        <div className="md-sec-h"><h2>Skill per channel</h2><p className="muted">NDVI, moisture (NDMI) and water (NDWI) indices on undisturbed placebo windows.</p></div>
        <div className="card"><Bars groups={["NDVI", "NDMI", "NDWI"]} max={1} min={0}
          series={SITE4.slice(0, 3).map(([s, t], i) => { const k = skillOf(r, id, s, t); return { name: `${s} ${t}`, color: ["var(--mark)", "var(--mark2)", "var(--mark3)"][i], values: [k?.NDVI ?? null, k?.NDMI ?? null, k?.NDWI ?? null] }; })} />
          <div>{SITE4.slice(0, 3).map(([, , l], i) => legendItem(l, ["var(--mark)", "var(--mark2)", "var(--mark3)"][i]))}</div></div>
      </section>}

      <section className="md-sec"><ModelMaps id={id} other={other} /></section>

      {kids.length > 0 && <section className="md-sec"><div className="md-sec-h"><h2>Variants</h2></div>
        <div className="grid g3">{kids.map((k) => <ModelCard key={k.id} m={k} r={r} />)}</div></section>}
      <p className="dim" style={{ marginTop: 28, fontSize: 12 }}><Icon name="info" size={12} /> Source: runs {m?.run_prefix ?? "—"}, data build {r.generated}.</p>
    </div>
  );
}

const VARIANT_NOTE: Record<string, string> = {
  ecotransformer_off: "Same network with the Sentinel-1 radar branch removed: does radar help see through clouds?",
  ecotransformer_concat: "Radar and optical stacked into one input instead of the learned gate.",
  ecotransformer__smooth: "Adds a penalty on quarter-to-quarter jumps in the forecast.",
  ecotransformer__nostatic: "Terrain and land-cover layers zeroed: how much does geography help?",
  ecotransformer__nomask: "Validity masks zeroed: the network can no longer tell clouds from data.",
  ecotransformer__tin4: "Sees one year of history instead of two.",
  ecotransformer__tin12: "Sees three years of history instead of two.",
  simvp__xfer: "Trained only on the other site, then applied here unchanged.",
  ecotransformer__xfer: "Trained only on the other site, then applied here unchanged.",
  simvp__nbr: "Also sees post-storm observations of unaffected inland neighbours (amendment A5, post hoc).",
};

/** This model's real damage maps: every site/resolution and every cutoff (event + placebo years), just after landfall. */
function ModelMaps({ id, other }: { id: string; other?: string }) {
  const { data: maps } = useMaps();
  if (!maps) return null;
  const sets = Object.entries(maps).flatMap(([st, m]) => Object.keys(m.cutoffs).sort((a, b) => +isPlacebo(a) - +isPlacebo(b) || a.localeCompare(b))
    .filter((c) => m.layers[`${id}/${c}/deficit_L0.png`]).map((c) => ({ st, m, c })));
  if (!sets.length) return null;
  return <div className="card" style={{ marginTop: 18 }}>
    <div className="card-head"><h3>Damage maps · just after landfall{other ? ` · ${meta(id).short} above, ${meta(other).short} below` : ""}</h3><span className="muted" style={{ fontSize: 12.5 }}>Placebo maps should be blank: no storm happened.</span></div>
    <div className="wall" style={{ marginTop: 0 }}>
      {sets.map(({ st, m, c }) => {
        const [site, track] = st.split("_"), under = imageKeys(m).filter((k) => k < leadKey(c, 0)).slice(-1)[0];
        return <Link key={st + c} className="wall-tile" to={`/explore?site=${site}&track=${track}&cut=${c}&mode=compare&kind=deficit&model=${id}&b=${id}`}>
          <div className="wall-img">
            {under && <img src={layerURL(st, `obs_rgb_${under}.png`)} alt="" loading="lazy" style={{ filter: "url(#tc) saturate(.6) brightness(.55)" }} />}
            <img src={layerURL(st, `${id}/${c}/deficit_L0.png`)} alt="" loading="lazy" />
          </div>
          {other && m.layers[`${other}/${c}/deficit_L0.png`] && <div className="wall-img pair">
            {under && <img src={layerURL(st, `obs_rgb_${under}.png`)} alt="" loading="lazy" style={{ filter: "url(#tc) saturate(.6) brightness(.55)" }} />}
            <img src={layerURL(st, `${other}/${c}/deficit_L0.png`)} alt="" loading="lazy" /></div>}
          <div className="wall-cap"><span className="wall-name">{site === "mississippi" ? "Louisiana" : "Everglades"} · {track === "A" ? "10 m" : "30 m"}</span></div>
          <div className="wall-sub" style={{ color: isPlacebo(c) ? "var(--placebo)" : "var(--dmg1)" }}>{cutoffLabel(c)}</div>
        </Link>;
      })}
    </div>
  </div>;
}
