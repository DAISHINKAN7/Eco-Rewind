import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Kind, Term } from "../components/ui";
import IdaIrma from "../components/IdaIrma";
import { coverageRange, deficitRange, isHeadlineModel, modelCounts, spacePlacebo, timePlacebo, trackRho } from "../lib/claims";
import { Forest, PlaceboStrip } from "../components/charts";
import { fmt, pct, Results, useMaps, useResults } from "../lib/data";
import { meta, sortModels } from "../lib/models";
import { imageKeys, layerURL, usePixels } from "../lib/explore";
import { Seg } from "../components/ui";
import { CountUp } from "../lib/fx";
import { Step } from "../components/Cinema";
import { RadarScene } from "../components/Cinema2";
import { SplitScene } from "../components/Cinema3";
import { cfPath } from "../lib/explore";

const COMBOS: [string, string, string][] = [["mississippi", "A", "ida"], ["mississippi", "B", "ida"], ["everglades", "B", "irma"], ["everglades", "A", "irma"]];
const NAME = (s: string, t: string) => `${s === "mississippi" ? "Ida · Louisiana" : "Irma · Everglades"} · ${t === "A" ? "10 m" : "30 m"}`;
const SECTIONS: [string, string, string][] = [["wall", "Primary vs secondary", "The result"], ["ida-irma", "Ida vs Irma", "The result"],
  ["design", "Spatial validation", "How it is set up"], ["inspect", "Placebo inspector", "The tests"], ["time", "Placebo in time", "The tests"],
  ["space", "Placebo in space", "The tests"], ["track", "Storm-track evidence", "The tests"], ["calib", "Uncertainty", "Robustness"], ["spread", "Model spread", "Robustness"],
  ["limits", "Negative results", "What weakens it"], ["carbon", "Carbon (illustrative)", "What weakens it"]];
const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : NaN);

export default function Evidence() {
  const { data: r } = useResults();
  const loc = useLocation();
  const [active, setActive] = useState("wall");
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: "-40% 0px -55% 0px" });
    SECTIONS.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [r]);
  useEffect(() => { if (r && loc.hash) setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ block: "start" }), 60); }, [r, loc.hash]);
  if (!r) return <div className="page wrap" aria-busy="true"><div className="skeleton" style={{ height: 500 }} /></div>;
  const [c0, c1] = coverageRange(r);
  return (
    <div className="ev5">
      <h1 className="sr">Evidence: we tried to break our own result</h1>
      <FakeStorms r={r} />
      <EvidenceWall r={r} c0={c0} c1={c1} />
      <IdaIrmaScene r={r} />
      <div className="env-paper ev5-body">
        <div className="frame wide">
          <div className="ev6-acc-h"><p className="t-label label-rule">The details</p><h2 className="t-title">Open any test. <em>Every rule, every number.</em></h2></div>
          <div className="ev6-acc">
            {([["ida-irma", "Ida vs Irma, test by test", <Sec key="a" id="ida-irma" n={1} title="Ida vs Irma: the same protocol, two outcomes" lead={<>The comparison supports one claim (a measurable deficit just after Ida's landfall in this marsh) and cannot establish any lasting damage, any carbon loss, or anything about wetlands elsewhere.</>}><IdaIrma r={r} /></Sec>],
              ["inspect", "Placebo inspector: why each test passed or failed", <PlaceboInspector key="b" r={r} />],
              ["design", "Spatial validation and the real fold map", <DesignSection key="c" r={r} />],
              ["time", "Placebo in time, every model", <TimeSection key="d" r={r} />],
              ["space", "Placebo in space, every model", <SpaceSection key="e" r={r} />],
              ["track", "Storm-track evidence (HURDAT2)", <TrackSection key="f" r={r} />],
              ["calib", "Uncertainty and interval coverage", <CalibSection key="g" r={r} />],
              ["spread", "How much the answer depends on the model", <SpreadSection key="h" r={r} />],
              ["carbon", "Carbon (illustrative only)", <CarbonSection key="i" r={r} />]] as [string, string, React.ReactNode][]).map(([id, label, body], k) =>
              <details key={id} className="ev6-d" open={loc.hash === `#${id}` || undefined}><summary><span className="mono">{String(k + 1).padStart(2, "0")}</span>{label}</summary><div className="ev6-in">{body}</div></details>)}
          </div>
        </div>
      </div>
      <div className="env-night lim5"><div className="frame wide"><LimitsSection r={r} /></div></div>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- fake storms, on screen */
function FakeStorms({ r }: { r: Results }) {
  const { data: maps } = useMaps();
  const m = maps?.mississippi_B;
  if (!m) return <section className="env-night wall5"><div className="frame wide"><h1 className="t-display">We tried to <em>break</em> our own result.</h1></div></section>;
  const mid = m.layers[cfPath("simvp", "ida_placebo_2018", "deficit", 0)] ? "simvp" : m.models[0];
  const pre = imageKeys(m).filter((k) => k < "2021Q3").slice(-1)[0];
  const U = (y: string) => ({ src: layerURL("mississippi_B", `obs_rgb_${imageKeys(m).filter((k) => k < y).slice(-1)[0] ?? pre}.png`), filter: "url(#tc) saturate(.3) brightness(.38)" });
  const sh = (cut: string, y: string) => ({ src: layerURL("mississippi_B", cfPath(mid, cut, "deficit", 0)), under: U(y) });
  const v0 = r.verdict.find((v) => v.model === mid && v.site === "mississippi" && v.track === "B" && v.stat === "lead0");
  const i0 = timePlacebo(r, { event: "ida", stat: "lead0" }), iP = timePlacebo(r, { event: "ida", stat: "primary" });
  const steps: Step[] = [
    { shot: sh("ida", "2021Q3"), tag: "drv", hud: "Ida · 29 Aug 2021 · 30 m", kicker: "Evidence · the investigation", title: <>We tried to <em>break</em> our own result.</>, body: `${meta(mid).name}'s damage map just after Ida. Orange is less green than expected. Now: the same model, the same marsh, in years with no hurricane at all.` },
    { shot: sh("ida_placebo_2018", "2018Q3"), fx: "wipe", tag: "drv", hud: "Fake landfall · 29 Aug 2018", title: <>2018. <em>No storm.</em></>, body: "Whatever it calls damage here is model error.", stamp: { text: "CALM YEAR", tone: "neutral" } },
    { shot: sh("ida_placebo_2016", "2016Q3"), fx: "wipe", tag: "drv", hud: "Fake landfall · 29 Aug 2016", title: <>2016. <em>No storm.</em></>, stamp: { text: "CALM YEAR", tone: "neutral" } },
    { shot: sh("ida_placebo_2015", "2015Q3"), fx: "wipe", tag: "drv", hud: "Fake landfall · 29 Aug 2015", title: <>2015. <em>No storm.</em></>, stamp: { text: "CALM YEAR", tone: "neutral" } },
    { shot: sh("ida", "2021Q3"), fx: "iris", tag: "drv", hud: "Ida · the real storm", title: <>The real storm <em>beats every fake one</em>, at landfall.</>,
      big: { value: `${i0.pass}/${i0.n}`, label: "model tests pass just after landfall" }, body: `In the pre-registered window, quarters 1–3, only ${iP.pass}/${iP.n} do.${v0 ? ` ${meta(mid).name} here: event ${fmt(v0.event_median, 3, true)} vs calm-year 95th percentile ${fmt(v0.placebo_p95, 3, true)}.` : ""}`, stamp: { text: "PASS", tone: "pass" } },
  ];
  return <RadarScene id="fake" steps={steps} />;
}

function IdaIrmaScene({ r }: { r: Results }) {
  const { data: maps } = useMaps();
  const a = maps?.mississippi_A, f = maps?.everglades_B;
  if (!a || !f) return null;
  const pa = imageKeys(a).filter((k) => k < "2021Q3").slice(-1)[0], pf = imageKeys(f).filter((k) => k < "2017Q3").slice(-1)[0];
  const sI = spacePlacebo(r, "ida"), sR = spacePlacebo(r, "irma"), rI = trackRho(r, "ida"), rR = trackRho(r, "irma");
  const g = "url(#tc) saturate(.3) brightness(.4)";
  return <SplitScene id="ida-irma-scene" kicker="Where the storm went" title={<>Two storms, one test. <em>Does the damage follow the track?</em></>}
    left={{ shot: { src: layerURL("mississippi_A", cfPath("simvp", "ida", "deficit", 0)), under: { src: layerURL("mississippi_A", `obs_rgb_${pa}.png`), filter: g } }, tag: "drv",
      label: "Ida · Barataria Bay · 10 m", big: fmt(rI.median, 2, true), bigLabel: "ρ with distance to the track",
      line: `Larger close to Ida's path, smaller where it barely reached (${sI.pass}/${sI.n} quiet in the least-exposed blocks).`, stamp: { text: "CONSISTENT", tone: "pass" } }}
    right={{ shot: { src: layerURL("everglades_B", cfPath("simvp", "irma", "deficit", 0)), under: { src: layerURL("everglades_B", `obs_rgb_${pf}.png`), filter: g } }, tag: "drv",
      label: "Irma · Everglades · 30 m", big: fmt(rR.median, 2, true), bigLabel: "ρ: grows away from the track",
      line: `As large where the storm barely reached (${sR.pass}/${sR.n} quiet). Not storm damage; reported as a negative result.`, stamp: { text: "REJECTED", tone: "fail" } }} />;
}

/* ---------------------------------------------------------------------------------------------- the wall */
function EvidenceWall({ r, c0, c1 }: { r: Results; c0: number; c1: number }) {
  const P = timePlacebo(r, { stat: "primary" }), S = timePlacebo(r, { stat: "lead0" });
  const iP = timePlacebo(r, { event: "ida", stat: "primary" }), i0 = timePlacebo(r, { event: "ida", stat: "lead0" });
  const post = r.verdict.filter((v) => !isHeadlineModel(v.model));
  const groups = [["mississippi", "A"], ["mississippi", "B"], ["everglades", "B"]] as const;
  const block = (rows: typeof P.rows) => <div className="wall5-groups">{groups.map(([s, t]) => { const g = sortModels([...new Set(rows.filter((x) => x.site === s && x.track === t).map((x) => x.model))]);
    return g.length ? <div key={s + t} className="wall5-g"><span className="t-label">{NAME(s, t)}</span><div className="wall5-cells">{g.map((mid) => { const v = rows.find((x) => x.model === mid && x.site === s && x.track === t)!;
      return <span key={mid} className={`wall5-c ${v.pass ? "p" : "f"}`} title={`${meta(mid).name}: event ${fmt(v.event_median, 3, true)} vs placebo p95 ${fmt(v.placebo_p95, 3, true)} · coverage ${v.coverage.toFixed(3)} → ${v.pass ? "PASS" : "FAIL"}`}>
        <i aria-hidden>{v.pass ? "" : "×"}</i><span>{meta(mid).short}</span></span>; })}</div></div> : null; })}</div>;
  return (
    <section id="wall" className="env-night wall5">
      <div className="frame wide">
        <p className="t-label label-rule">Every fake-hurricane test</p>
        <h2 className="t-title">One square per model. <em>Filled passes.</em></h2>
        <div className="wall5-rows">
          <div className="wall5-row">
            <div className="wall5-h"><span className="t-label">Pre-registered primary · mean deficit, quarters 1–3</span><b className="t-num"><CountUp to={P.pass} /><span>/{P.n}</span></b>
              <span>Ida {iP.pass}/{iP.n} · Irma {P.pass - iP.pass}/{P.n - iP.n}</span></div>
            {block(P.rows)}
          </div>
          <div className="wall5-row">
            <div className="wall5-h"><span className="t-label">Secondary · just after landfall (A2, A3)</span><b className="t-num"><CountUp to={S.pass} /><span>/{S.n}</span></b>
              <span>Ida {i0.pass}/{i0.n} · Irma {S.pass - i0.pass}/{S.n - i0.n}</span></div>
            {block(S.rows)}
          </div>
        </div>
        <div className="wall5-key"><span><i className="wall5-c p" /> deficit above the placebo 95th percentile and placebo coverage ≥ 0.80</span><span><i className="wall5-c f"><i>×</i></i> fails one of the two</span>
          <span>Coverage of the 90 % intervals: {fmt(c0, 3)}–{fmt(c1, 3)}</span>
          {post.length > 0 && <span className="dim">Post-hoc neighbour model, excluded (A5): {post.filter((v) => v.pass).length}/{post.length} pass</span>}</div>
        <p className="wall5-read">The primary and secondary windows give different answers, and the difference is the finding: Ida's signal is immediate, not lasting.
          The secondary result is shown beside the primary one, never in its place.</p>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------------------------- placebo inspector */
function PlaceboInspector({ r }: { r: Results }) {
  const combos = COMBOS.filter(([s, t]) => r.verdict.some((v) => v.site === s && v.track === t));
  const [ci, setCi] = useState(0);
  const [stat, setStat] = useState<"primary" | "lead0">("primary");
  const [s, t] = combos[ci];
  const rows = r.verdict.filter((v) => v.site === s && v.track === t && v.stat === stat);
  const ms = sortModels(rows.map((v) => v.model));
  const [mid, setMid] = useState("simvp");
  const v = rows.find((x) => x.model === mid) ?? rows.find((x) => x.model === ms[0]);
  if (!v) return null;
  const lo = Math.min(v.placebo_min, v.event_min, v.event_median, 0) - 0.01, hi = Math.max(v.placebo_max, v.event_median, 0) + 0.01, X = (x: number) => ((x - lo) / (hi - lo)) * 100;
  const exceeds = v.event_median > v.placebo_p95, cov = v.coverage >= 0.8;
  return <Sec id="inspect" n={4} title="Placebo inspector: why did this test pass or fail?" lead={<>Choose a model, a site and a window. The pre-registered rule has two parts, and both must hold.</>}>
    <div className="pi">
      <div className="pi-ctl">
        <select className="select" value={ci} onChange={(e) => setCi(+e.target.value)} aria-label="Site and resolution">{combos.map(([a, b], i) => <option key={i} value={i}>{NAME(a, b)}</option>)}</select>
        <Seg value={stat} onChange={setStat} options={[["primary", "Quarters 1–3 · primary"], ["lead0", "Landfall · secondary"]]} />
        <select className="select" value={v.model} onChange={(e) => setMid(e.target.value)} aria-label="Model">{ms.map((x) => <option key={x} value={x}>{meta(x).name}{isHeadlineModel(x) ? "" : " (post hoc)"}</option>)}</select>
      </div>
      <figure className="pi-fig">
        <div className="pi-axis" role="img" aria-label={`Placebo deficits from ${fmt(v.placebo_min, 3, true)} to ${fmt(v.placebo_max, 3, true)}, 95th percentile ${fmt(v.placebo_p95, 3, true)}; event median ${fmt(v.event_median, 3, true)}`}>
          <span className="pi-zero" style={{ left: `${X(0)}%` }}><em>0</em></span>
          <span className="pi-range" style={{ left: `${X(v.placebo_min)}%`, width: `${X(v.placebo_max) - X(v.placebo_min)}%` }} />
          <span className="pi-p95" style={{ left: `${X(v.placebo_p95)}%` }}><em>p95 {fmt(v.placebo_p95, 3, true)}</em></span>
          <span className="pi-ev" style={{ left: `${X(v.event_median)}%` }}><em>storm {fmt(v.event_median, 3, true)}</em></span>
          <span className="pi-evmin" style={{ left: `${X(v.event_min)}%` }} title={`lowest event fold ${fmt(v.event_min, 3, true)}`} />
        </div>
        <figcaption className="dim">NDVI deficit (counterfactual − observed). Band: the {v.n_placebo} placebo values (fake landfalls × folds × seeds); line: their 95th percentile;
          dot: median of the {v.n_event} storm values; small tick: the lowest storm value.</figcaption>
      </figure>
      <ol className="pi-rule">
        <li className={exceeds ? "ok" : "no"}><b>{exceeds ? "✓" : "✗"} Storm median above the placebo 95th percentile</b><span>{fmt(v.event_median, 3, true)} {exceeds ? ">" : "≤"} {fmt(v.placebo_p95, 3, true)} · {pct(v.frac_above)} of storm folds above it</span></li>
        <li className={cov ? "ok" : "no"}><b>{cov ? "✓" : "✗"} 90 % intervals cover ≥ 80 % of placebo truth</b><span>coverage {v.coverage.toFixed(3)}</span></li>
        <li className={v.pass ? "ok verdict" : "no verdict"}><b>Verdict: {v.pass ? "PASS" : "FAIL"}</b><span>{v.pass ? (v.event_median < 0.01 ? "It passes with a near-zero deficit, because the calm-year placebos sit below zero. Read with caution." : "The storm deficit clears every part of the rule.")
          : exceeds ? "The interval coverage criterion fails." : "Calm years produce deficits as large as the storm's."}</span></li>
      </ol>
      {s === "mississippi" && t === "A" && <p className="dim pi-note">Louisiana 10 m has one placebo window, so the 95th percentile sits close to the placebo maximum (amendment A4 caveat).</p>}
    </div>
  </Sec>;
}

/* ---------------------------------------------------------------------------------------------- real folds */
function FoldMap() {
  const { data: maps } = useMaps();
  const { data: px } = usePixels("mississippi_A");
  const m = maps?.mississippi_A;
  const under = m ? imageKeys(m).filter((k) => k < "2021Q3").slice(-1)[0] : null;
  const counts = useMemo(() => (px ? [0, 1, 2, 3, 4].map((f) => px.fold.filter((x) => x === f).length) : []), [px]);
  if (!m || !px) return <div className="sr-empty" aria-busy="true">Loading the sampled pixels…</div>;
  const [H, W] = m.shape;
  return <figure className="fold">
    <div className="fold-map">{under && <img src={layerURL("mississippi_A", `obs_rgb_${under}.png`)} alt="" style={{ filter: "url(#tc) saturate(.3) brightness(.6)" }} />}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Fold assignment of 3,000 sampled pixels, Louisiana 10 m">
        {px.r.map((r0, i) => <circle key={i} cx={px.c[i]} cy={r0} r={W / 220} className={`fd f${px.fold[i]}`} />)}</svg>
      <span className="tag tl obs-t">Actual split · sampled pixels</span></div>
    <figcaption><div className="fold-key">{counts.map((n, f) => <span key={f}><i className={`fd f${f}`} />fold {f + 1} · {n}</span>)}</div>
      The 3,000 pixels published for the site, coloured by the fold that holds them out. Clusters are whole 3.84 km blocks; empty strips between blocks are the
      640 m buffers and non-wetland areas. This is the real assignment, not a diagram.</figcaption>
  </figure>;
}
function ConceptSplit() {
  const cells = Array.from({ length: 144 }, (_, i) => i);
  return <figure className="concept">
    <div className="concept-pair">
      <div><span className="t-label">Random pixels (v1)</span><div className="cg">{cells.map((i) => <i key={i} className={(i * 7919) % 5 === 0 ? "t" : ""} />)}</div></div>
      <div><span className="t-label">Spatial blocks (v2)</span><div className="cg">{cells.map((i) => { const b = Math.floor((i % 12) / 4) + 3 * Math.floor(i / 48); return <i key={i} className={b === 1 || b === 5 ? "t" : ""} />; })}</div></div>
    </div>
    <figcaption><span className="tag-in drv-t">Conceptual illustration</span> Orange = test. With random pixels, every test pixel has training neighbours a few metres away, so a model scores well by copying them.</figcaption>
  </figure>;
}
const Sec = ({ id, n, title, lead, children }: { id: string; n: number; title: string; lead: React.ReactNode; children: React.ReactNode }) => (
  <section id={id} className="ev-sec"><div className="ev-sec-h"><span className="sh-k">§ {n}</span><h2>{title}</h2><p className="muted">{lead}</p></div>{children}</section>
);

function TimeSection({ r }: { r: Results }) {
  const [stat, setStat] = useState<"lead0" | "primary">("primary");
  const models = sortModels([...new Set(r.verdict.map((v) => v.model))]);
  const combos = COMBOS.filter(([s, t]) => r.verdict.some((v) => v.site === s && v.track === t));
  return <Sec id="time" n={5} title="Placebo in time: fake hurricanes" lead={<>Each model is re-run with landfall moved to calm years with no storm within 200 km (checked against HURDAT2).
    It passes only if its real-storm deficit beats the 95th percentile of its own placebo deficits.</>}>
    <Seg value={stat} onChange={setStat} options={[["primary", "Quarters 1–3 · pre-registered primary"], ["lead0", "Just after landfall · secondary (A2)"]]} />
    <div className="figs" style={{ marginTop: 16 }}>
      <figure className="fig wide"><figcaption><span className="sh-k">Fig. 1</span><h3>Verdict matrix</h3><p>Cell = verdict and the share of folds whose event deficit exceeds the placebo 95th percentile.</p></figcaption>
        <div className="tscroll"><table className="t vm">
          <thead><tr><th>Model</th>{combos.map(([s, t]) => <th key={s + t} className="c">{NAME(s, t)}</th>)}</tr></thead>
          <tbody>{models.map((m) => <tr key={m} className={isHeadlineModel(m) ? "" : "posthoc"}><td><span className="dot" style={{ background: meta(m).color }} />{meta(m).name}{isHeadlineModel(m) ? "" : <span className="dim"> · post hoc, not in headline counts</span>}</td>
            {combos.map(([s, t]) => { const v = r.verdict.find((x) => x.model === m && x.site === s && x.track === t && x.stat === stat);
              return <td key={s + t} className="c">{v ? <span className={`vcell ${v.pass ? "p" : "f"}`}><b>{v.pass ? "PASS" : "FAIL"}</b><i className="mono">{pct(v.frac_above)}</i></span> : <span className="dim">—</span>}</td>; })}</tr>)}</tbody></table></div>
      </figure>
      {combos.slice(0, 3).map(([s, t], i) => {
        const rows = r.verdict.filter((v) => v.site === s && v.track === t && v.stat === stat);
        return <figure className="fig" key={s + t}><figcaption><span className="sh-k">Fig. {2 + i}</span><h3>{NAME(s, t)}</h3>
          <p>Shaded: range of placebo deficits; tick: their 95th percentile; dot: event median (outline = verdict).</p></figcaption>
          <PlaceboStrip width={520} rows={rows.map((v) => ({ label: meta(v.model).short, pmin: v.placebo_min, pmax: v.placebo_max, p95: v.placebo_p95, ev: v.event_median, evmin: v.event_min, pass: v.pass }))} />
        </figure>;
      })}
      <figure className="fig"><figcaption><span className="sh-k">Reading it</span><h3>What passes, and why</h3></figcaption>
        <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.65, margin: 0 }}>{stat === "lead0"
          ? "Just after landfall, Ida's deficit clears the calm-year placebos for every model on both resolutions. This is the project's robust finding, but it is a secondary analysis: the post-landfall composite covers about one month, the matched placebo composites the same days (amendment A3)."
          : "Over quarters 1–3, most passes come with an event deficit near zero: they pass because calm-year placebos are biased negative, and with only 1–3 placebo years the 95th percentile is essentially the placebo maximum. Read them with caution."}</p>
      </figure>
    </div>
  </Sec>;
}

function SpaceSection({ r }: { r: Results }) {
  const combos = COMBOS.filter(([s, t, e]) => r.space.some((x) => x.site === s && x.track === t && x.event === e));
  const byEv = (e: string) => spacePlacebo(r, e, "lead 0");
  return <Sec id="space" n={6} title="Placebo in space: the least-exposed blocks" lead={<>Storm damage should be close to zero where the storm hit least. The pre-registered check takes the 20 % of blocks farthest
    from the coast (an outcome-independent proxy) and asks whether the deficit there lies inside the same model's placebo range. Each line joins a model's deficit over
    all blocks (left) to its deficit in those least-exposed blocks (right).</>}>
    <div className="figs">{combos.map(([s, t, e], i) => {
      const all = byEv(e).rows.filter((x) => x.site === s && x.track === t);
      const rows = all;
      const judged = rows.filter((x) => x.judged), ok = judged.filter((x) => x.pass).length;
      const vals = rows.flatMap((x) => [x.all, x.inland]), lo = Math.min(0, ...vals), hi = Math.max(...vals);
      const Y = (v: number) => 14 + (1 - (v - lo) / (hi - lo || 1)) * 200;
      const col = (x: typeof rows[0]) => (!x.judged ? "var(--dim)" : x.pass ? "var(--pass)" : "var(--fail)");
      return <figure className="fig" key={s + t}><figcaption><span className="sh-k">Fig. {5 + i}</span><h3>{NAME(s, t)}</h3>
        <p>{judged.length ? <><b>{ok}/{judged.length}</b> models: least-exposed deficit inside the placebo range.</> : <>No placebo windows at this resolution (record too short), so the rule cannot be applied; lines shown for information.</>}</p></figcaption>
        <svg viewBox="0 0 420 240" className="slope" role="img" aria-label={`${NAME(s, t)}: deficit over all blocks versus least-exposed blocks`}>
          <line x1={110} x2={110} y1={10} y2={218} stroke="var(--line)" /><line x1={310} x2={310} y1={10} y2={218} stroke="var(--line)" />
          {lo < 0 && <line x1={110} x2={310} y1={Y(0)} y2={Y(0)} stroke="var(--dim)" strokeDasharray="3 4" />}
          {rows.map((x) => <g key={x.model}>
            <line x1={110} x2={310} y1={Y(x.all)} y2={Y(x.inland)} stroke={col(x)} strokeWidth={1.5} strokeDasharray={x.judged ? undefined : "3 3"} />
            <circle cx={110} cy={Y(x.all)} r={3} fill="var(--mark)" /><circle cx={310} cy={Y(x.inland)} r={3.5} fill={col(x)} /></g>)}
          {(() => {
            const ls = rows.map((x) => ({ m: x.model, y: Y(x.inland), x })).sort((a, b) => a.y - b.y);
            for (let k = 1; k < ls.length; k++) ls[k].y = Math.max(ls[k].y, ls[k - 1].y + 11);
            const over = ls.length ? ls[ls.length - 1].y - 222 : 0;
            if (over > 0) ls.forEach((l) => (l.y -= over));
            return ls.map((l) => <text key={l.m} x={322} y={l.y + 3.5} style={{ fontSize: 9.5, fill: col(l.x) }}>{meta(l.m).short}{l.x.judged ? (l.x.pass ? " ✓" : " ✗") : ""}</text>);
          })()}
          <text x={110} y={236} textAnchor="middle">all blocks</text><text x={310} y={236} textAnchor="middle">least-exposed 20 %</text>
          <text x={102} y={Y(hi) + 4} textAnchor="end">{fmt(hi, 2, true)}</text><text x={102} y={Y(lo) + 4} textAnchor="end">{fmt(lo, 2, true)}</text>
        </svg>
        <p className="dim fig-unit">NDVI deficit (counterfactual − observed) just after landfall. ✓ inside the model's placebo range, ✗ outside.</p>
      </figure>;
    })}</div>
  </Sec>;
}

function DesignSectionOld({ r }: { r: Results }) {
  const mc = modelCounts(r);
  return <Sec id="design" n={1} title="Validation design: what keeps the scores honest" lead={<>Before any test can mean anything, the evaluation must not leak. These choices are in the code and configs, not just in the text.</>}>
    <div className="design">
      <div className="design-fig" aria-hidden><div className="dgrid">{Array.from({ length: 96 }, (_, i) => { const r0 = Math.floor(i / 12), c = i % 12, b = Math.floor(r0 / 2) * 6 + Math.floor(c / 2);
        const f = (b * 7 + 3) % 5; return <span key={i} className={`f${f}`} />; })}</div><span className="mono dim">5 folds of 3.84 km blocks; dark lines = 640 m buffers</span></div>
      <dl className="design-l">
        <div><dt><Term k="blocking">Spatial blocks</Term></dt><dd>3.84 km squares (384 px at 10 m, 128 px at 30 m) assigned whole to one of 5 folds, stratified by wetland share and a damage proxy. <span className="mono dim">configs/phase1.yaml</span></dd></div>
        <div><dt><Term k="buffer">Buffers</Term></dt><dd>640 m strips around test and calibration blocks are excluded from training, so no training pixel is within 640 m of a scored pixel. <span className="mono dim">src/ecorewind/data/blocks.py</span></dd></div>
        <div><dt>Three roles per split</dt><dd>Test fold k is scored; fold k+1 calibrates the intervals; the rest train. Normalisation statistics come from training pixels only. <span className="mono dim">src/ecorewind/eval/split.py</span></dd></div>
        <div><dt><Term k="leakage">The leak this replaces</Term></dt><dd>EcoRewind v1 split pixels at random and reported R² 0.901. That figure is documented in the project brief; the v1 runs are not part of this repository and it is not reproduced here.</dd></div>
        <div><dt>Same harness for all</dt><dd>{mc.total} trained models ({mc.primary} primary, {mc.total - mc.primary} variants) share one pixel table, one fold split, one metric suite. <span className="mono dim">tests/ (55 tests; 8 need PyTorch)</span></dd></div>
      </dl>
    </div>
  </Sec>;
}

function LimitsSection({ r }: { r: Results }) {
  const lasting = deficitRange(r, "ida", "leads 1-3", "A");
  const passing = deficitRange(r, "ida", "leads 1-3", "A", true);
  const items: [string, React.ReactNode][] = [
    ["No robust lasting damage", <>Over quarters 1–3 Ida's verdict depends on the model: all models span {fmt(lasting.min, 3, true)} to {fmt(lasting.max, 3, true)} NDVI, placebo-passing ones {fmt(passing.min, 3, true)} to {fmt(passing.max, 3, true)}. Passing medians are near zero and pass partly because calm-year placebos are biased negative.</>],
    ["Irma is a negative result", <>It passes in time but fails in space and against the storm track. Plausible causes: the whole study area was exposed, sparse 30 m composites, two placebo years. No Irma number should be read as storm damage.</>],
    ["Few placebo years", <>Louisiana 10 m has one placebo window, so its 95th percentile is essentially the placebo maximum (amendment A4 caveat). Verdicts there are fragile.</>],
    ["Lead 0 is a partial quarter", <>The post-landfall composite covers about one month; placebos were re-exported over the same days (A3), but calibration at lead 0 is approximate.</>],
    ["Deep models add nothing to the verdict", <>No deep network beats the best baseline, and they pass and fail like the baselines. Transfer between sites fails outright.</>],
    ["NDVI is a proxy", <>It measures greenness, not biomass, carbon or soil loss. The 10 m series is top-of-atmosphere reflectance, which compresses NDVI.</>],
    ["Discarded: v1's pixel-random evaluation", <>v1 reported R² 0.901 from a split that leaked neighbouring pixels. It was discarded, with v1's broken radar export and misplaced Louisiana study area (project brief).</>],
    ["Discarded: three v1 architectures", <>UNet-Mamba, UNet-PatchTST and UNet-Temporal from v1 were not re-run in v2 (project brief); they appear only in a negative-results note.</>],
    ["Unresolved: donor selection", <>Synthetic control picks donor blocks with an NDVI-drop proxy, an outcome-based quantity: the same property amendment A4 rejected as circular for the space placebo.</>],
    ["Synthetic control sees post-storm donors", <>By design it uses post-landfall observations of less-exposed donor pixels (selected with an NDVI-drop proxy); if donors were also affected, its deficit is biased towards zero.</>],
  ];
  return <Sec id="limits" n={8} title="Negative findings and limitations" lead={<>What weakens the conclusions, stated as plainly as what supports them. From reports/phase_4_report.md and phase_5_report.md.</>}>
    <ol className="limits">{items.map(([k, v]) => <li key={k}><b>{k}</b><p>{v}</p></li>)}</ol>
  </Sec>;
}

function TrackSection({ r }: { r: Results }) {
  const cols: [string, string, string, number][] = [];
  for (const [s, t, e] of COMBOS) for (const [cv, l, want] of [["track_km", "track", -1], ["coast_m", "coast", -1], ["wind_kt", "wind", 1]] as const)
    if (r.external.some((x) => x.site === s && x.track === t && x.event === e && x.covariate === cv)) cols.push([`${s}|${t}|${e}`, cv, l, want]);
  const models = sortModels([...new Set(r.external.map((x) => x.model))]);
  const groups = [...new Set(cols.map((c) => c[0]))];
  const cell = (g: string, cv: string, m: string) => { const [s, t, e] = g.split("|"); return r.external.find((x) => x.site === s && x.track === t && x.event === e && x.covariate === cv && x.model === m && x.map === "lead 0"); };
  return <Sec id="track" n={7} title="Independent evidence: NOAA HURDAT2" lead={<>Spearman ρ across spatial blocks between the attributed deficit and three independent measures of exposure: distance to the storm's best track
    and to the coast (damage should fall with distance, ρ &lt; 0), and peak wind (ρ &gt; 0). Bracketed: 90 % block-bootstrap interval.</>}>
    <figure className="fig wide"><figcaption><span className="sh-k">Fig. 9</span><h3>Correlation matrix, just after landfall</h3>
      <p>Filled cell: expected sign with an interval excluding zero. Red outline: the opposite sign. Shade ∝ |ρ|.</p></figcaption>
      <div className="tscroll"><table className="t hm">
        <thead><tr><th rowSpan={2}>Model</th>{groups.map((g) => { const [s, t] = g.split("|"); return <th key={g} colSpan={cols.filter((c) => c[0] === g).length} className="c grp">{NAME(s, t)}</th>; })}</tr>
          <tr>{cols.map(([g, , l, want]) => <th key={g + l} className="c">{l} {want < 0 ? "(−)" : "(+)"}</th>)}</tr></thead>
        <tbody>{models.map((m) => <tr key={m}><td><span className="dot" style={{ background: meta(m).color }} />{meta(m).short}</td>
          {cols.map(([g, cv, , want]) => { const x = cell(g, cv, m); if (!x) return <td key={g + cv} className="c dim">·</td>;
            const good = Math.sign(x.rho) === want && Math.sign(x.lo) === Math.sign(x.hi), bad = Math.sign(x.rho) === -want && Math.sign(x.lo) === Math.sign(x.hi);
            return <td key={g + cv} className={`c hmc ${good ? "good" : bad ? "bad" : ""}`} style={{ ["--a" as string]: Math.abs(x.rho) }} title={`ρ ${fmt(x.rho, 2, true)} [${fmt(x.lo, 2, true)}, ${fmt(x.hi, 2, true)}] · ${x.blocks} blocks`}>
              <span className="mono">{fmt(x.rho, 2, true)}</span></td>; })}</tr>)}</tbody></table></div>
    </figure>
  </Sec>;
}

function SpreadSection({ r }: { r: Results }) {
  return <Sec id="spread" n={9} title="Model spread: how much does the answer depend on the model?" lead={<>Each panel ranks every model's attributed deficit. Faded rows fail the placebo test. Dropping them collapses the disagreement:
    this is the cautionary half of the study.</>}>
    <div className="figs">{[["ida", "mississippi", "A"], ["ida", "mississippi", "B"], ["irma", "everglades", "B"]].flatMap(([e, s, t]) => ["lead 0", "leads 1-3"].map((st, j) => {
      const rows = r.attribution.filter((a) => a.event === e && a.site === s && a.track === t && a.stat === st).sort((a, b) => a.deficit - b.deficit);
      if (!rows.length) return null;
      const all = rows.map((a) => a.deficit), pass = rows.filter((a) => a.placebo === "pass").map((a) => a.deficit);
      const span = (x: number[]) => (x.length ? Math.max(...x) - Math.min(...x) : null);
      return <figure className="fig" key={e + t + st}><figcaption><span className="sh-k">{NAME(s, t)}</span><h3>{st === "lead 0" ? "Just after landfall" : "Quarters 1–3"}</h3>
        <p>Spread: all models <b className="mono">{fmt(span(all), 3)}</b> → placebo-passing <b className="mono">{fmt(span(pass), 3)}</b> NDVI.</p></figcaption>
        <Forest width={520} rows={rows.map((a) => ({ label: meta(a.model).short, v: a.deficit, color: a.placebo === "fail" ? "var(--mark3)" : "var(--mark)", faded: a.placebo === "fail" }))} />
      </figure>;
    })).filter(Boolean)}</div>
  </Sec>;
}

function CalibSection({ r }: { r: Results }) {
  const rows = sortModels([...new Set(r.verdict.map((v) => v.model))]).map((m) => ({ m, c: r.verdict.filter((v) => v.model === m).map((v) => v.coverage) }));
  const X = (v: number) => ((v - 0.8) / 0.15) * 100;
  return <Sec id="calib" n={8} title="Uncertainty: are the 90 % intervals honest?" lead={<><Term k="conformal">Split-conformal</Term> intervals calibrated on placebo (storm-free) windows of the calibration fold only. Each mark is the achieved coverage of one
    model × site × window; the line is the nominal 90 %. Coverage describes forecast error in calm conditions, not certainty about storm damage.</>}>
    <figure className="fig" style={{ border: "1px solid var(--line)" }}>
      <div className="calib">{rows.map(({ m, c }) => <div key={m} className="calib-row"><span className="cmp-l">{meta(m).short}</span>
        <span className="calib-track"><span className="calib-nom" style={{ left: `${X(0.9)}%` }} />{c.map((v, i) => <span key={i} className="calib-dot" style={{ left: `${X(v)}%` }} title={v.toFixed(3)} />)}</span>
        <span className="mono cmp-v">{mean(c).toFixed(3)}</span></div>)}
        <div className="seed-axis"><span>0.80</span><span>achieved coverage · nominal 0.90</span><span>0.95</span></div></div>
    </figure>
  </Sec>;
}

function CarbonSection({ r }: { r: Results }) {
  return <Sec id="carbon" n={11} title="Carbon: an illustration, not a result" lead={<>Relative NDVI loss × wetland area is computed from the runs. The tonnes-of-carbon column multiplies by literature carbon densities that are
    still placeholders ({r.carbon.verified ? "verified" : "unverified"}, configs/carbon.yaml). Irma rows are shown for completeness but are not credible.</>}>
    <div className="card pad0"><table className="t">
      <thead><tr><th>Site · resolution</th><th>Event</th><th>Model</th><th className="n">Deficit</th><th className="n">Relative loss</th><th className="n">Area (ha)</th><th className="n">t C (low – high)</th></tr></thead>
      <tbody>{r.carbon.rows.map((c, i) => <tr key={i} style={{ opacity: c.event === "irma" ? 0.45 : 1 }}><td>{c.site === "mississippi" ? "Louisiana" : "Everglades"} · {c.track === "A" ? "10 m" : "30 m"}</td>
        <td>{c.event === "ida" ? "Ida" : "Irma"}</td><td>{meta(c.model).short}</td>
        <td className="n mono">{fmt(c.deficit, 3, true)}</td><td className="n mono">{pct(c.relative_loss, 1)}</td><td className="n mono">{c.area_ha?.toLocaleString()}</td>
        <td className="n mono" style={{ color: r.carbon.verified ? "var(--text)" : "var(--dim)" }}>{c.tC_low?.toLocaleString()} – {c.tC_high?.toLocaleString()}</td></tr>)}</tbody></table></div>
    <p className="dim" style={{ fontSize: 12.5, marginTop: 14 }}>Explore the maps behind every number in the <Link to="/explore">studio</Link>.</p>
  </Sec>;
}

function DesignSection({ r }: { r: Results }) {
  const mc = modelCounts(r);
  return <Sec id="design" n={3} title="Spatial validation: what keeps the scores honest" lead={<>Neighbouring marsh pixels are nearly identical. If test pixels sit next to training pixels, a model can score well by
    copying them (<Term k="leakage">spatial leakage</Term>). Every score on this site comes from held-out blocks.</>}>
    <div className="design5"><FoldMap /><div className="stack">
      <ConceptSplit />
      <dl className="design-l">
        <div><dt><Term k="blocking">Blocks and buffers</Term></dt><dd>3.84 km squares (384 px at 10 m, 128 px at 30 m), assigned whole to one of 5 folds; 640 m buffers excluded from training. <span className="mono dim">configs/phase1.yaml</span></dd></div>
        <div><dt>Three roles per split</dt><dd>Fold k is scored, fold k+1 calibrates the intervals, the rest train; normalisation uses training pixels only. <span className="mono dim">src/ecorewind/eval/split.py</span></dd></div>
        <div><dt>The result this replaced</dt><dd>EcoRewind v1 split pixels at random and reported R² 0.901. That figure is documented in the project brief; the v1 runs are not in this repository, so it is not reproduced here.
          With blocks, the best test R² is {fmt(Math.max(...r.leaderboard.filter((l) => l.site === "mississippi" && l.track === "A").map((l) => l.NDVI)), 3)} (Louisiana 10 m).</dd></div>
        <div><dt>One harness</dt><dd>{mc.total} trained models ({mc.primary} primary, {mc.total - mc.primary} variants) share the pixel table, folds and metrics. <span className="mono dim">tests/ (55; 8 need PyTorch)</span></dd></div>
      </dl></div></div>
  </Sec>;
}
