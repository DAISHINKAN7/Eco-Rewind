// Story: the investigation as a documentary. Every image is a project composite or model output; every number comes
// from results.json through lib/claims.ts; the storm tracks are NOAA HURDAT2.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Forest } from "../components/charts";
import StormReplay from "../components/StormReplay";
import ChapterNav from "../components/ChapterNav";
import { Step } from "../components/Cinema";
import { BlindsScene, ReelFilm } from "../components/Cinema3";
import { quarterLabel } from "../lib/data";
import { Term } from "../components/ui";
import { fmt, MapSite, useMaps, useResults } from "../lib/data";
import { cfPath, imageKeys, layerURL } from "../lib/explore";
import { deficitRange, modelCounts, spacePlacebo, timePlacebo, trackRho } from "../lib/claims";
import { meta } from "../lib/models";

const TC = "url(#tc)", DIM = "url(#tc) saturate(.35) brightness(.42)";
const CH: [string, string][] = [["s-storms", "Two storms"], ["s-leak", "A result too good"], ["s-models", "Simple beat fancy"], ["s-survived", "What survived"],
  ["s-failed", "What didn't"], ["s-matters", "Why it matters"]];

export default function Story() {
  const { data: r } = useResults();
  const { data: maps } = useMaps();
  const la = maps?.mississippi_A, fl = maps?.everglades_B;
  const pre = (m?: MapSite, before = "2021Q3") => (m ? imageKeys(m).filter((k) => k < before).slice(-1)[0] : null);
  const [storm, setStorm] = useState<"ida" | "irma">("ida");
  const mc = r ? modelCounts(r) : null;
  const top = r ? [...r.leaderboard].filter((l) => l.site === "mississippi" && l.track === "A").sort((a, b) => b.NDVI - a.NDVI) : [];
  const ida0 = r ? deficitRange(r, "ida", "lead 0", "A") : null, i13 = r ? deficitRange(r, "ida", "leads 1-3", "A") : null, i13p = r ? deficitRange(r, "ida", "leads 1-3", "A", true) : null;
  const iP = r ? timePlacebo(r, { event: "ida", stat: "primary" }) : null, i0 = r ? timePlacebo(r, { event: "ida", stat: "lead0" }) : null;
  const rP = r ? timePlacebo(r, { event: "irma", stat: "primary" }) : null, sR = r ? spacePlacebo(r, "irma") : null, rhoR = r ? trackRho(r, "irma") : null, rhoI = r ? trackRho(r, "ida") : null;
  const laPre = pre(la), flPre = pre(fl, "2017Q3");
  return (
    <div className="st6">
      <header id="s-open" className="st6-open">
        {laPre && <img src={layerURL("mississippi_A", `obs_rgb_${laPre}.png`)} alt="Barataria Bay before Hurricane Ida, Sentinel-2 composite" style={{ filter: TC }} />}
        <div className="st6-open-in frame wide">
          <p className="t-label label-rule">The story</p>
          <h1 className="t-display">How we rewound two hurricanes, <em>and tried to prove ourselves wrong.</em></h1>
          <p className="t-lede">Coastal wetlands store carbon and blunt storm surge. Hurricanes damage them, but by how much? To know what a storm did, you need
            to know what would have happened without it.</p>
        </div>
        <span className="st6-cap coord">Barataria Bay, Louisiana · Sentinel-2 composite {laPre} · 29.45°N 90.70°W</span>
      </header>
      <ChapterNav items={CH} startAfter="s-open" />

      {fl && <ReelFilm id="s-film" kicker="2013 – 2023 · Everglades, Florida" title={<>Ten years of the Everglades, <em>Irma in the middle.</em></>}
        frames={imageKeys(fl).map((k) => ({ src: layerURL("everglades_B", `obs_rgb_${k}.png`), filter: TC }))} labels={imageKeys(fl).map((k) => quarterLabel(k))}
        event={imageKeys(fl).findIndex((k) => k > "2017Q3")} eventLabel="Irma" perFrame={8} coords="Everglades · 25.30°N 80.80°W · HLS 30 m" />}
      <section id="s-storms" className="sec env-navy st6-storms">
        <div className="frame wide">
          <div className="st6-h"><p className="t-label label-rule">01 · Two storms</p><h2 className="t-title">Ida, 2021. Irma, <em>2017.</em></h2>
            <p className="t-body">Two Category 4 landfalls, two wetlands. Ida came ashore at Port Fourchon, Louisiana, and tracked north past Barataria Bay. Irma struck the
              Florida Keys at Category 4 and Marco Island at Category 3, then ran up the peninsula past the Everglades study area.</p>
            <div className="ctl-group" role="group" aria-label="Storm"><button className="ctl sm" aria-pressed={storm === "ida"} onClick={() => setStorm("ida")}>Ida · Barataria Bay</button>
              <button className="ctl sm" aria-pressed={storm === "irma"} onClick={() => setStorm("irma")}>Irma · Everglades</button></div></div>
          <StormReplay key={storm} storm={storm} m={storm === "ida" ? la : fl} siteName={storm === "ida" ? "Barataria Bay" : "Everglades"} />
        </div>
      </section>

      <section id="s-leak" className="sec env-paper st6-leak">
        <div className="frame split">
          <div className="stack"><p className="t-label label-rule">02 · A result too good</p>
            <h2 className="t-title">R² 0.901 looked remarkable. <em>It was a leak.</em></h2></div>
          <div className="stack t-body">
            <p>The first EcoRewind split pixels at random, so every test pixel had training pixels next door, and a model could score well by copying its
              neighbours. The radar export was broken and the Louisiana study area was in the wrong place. The project threw it away.</p>
            <p>Version 2 holds out whole 3.84 km blocks with 640 m buffers (<Term k="leakage">spatial leakage</Term>), wrote its tests down before running them
              (<Term k="prereg">pre-registration</Term>), and logged every later change as a dated amendment. The best honest test R² is {top[0] ? top[0].NDVI.toFixed(3) : "…"}.</p>
            <p className="dim" style={{ fontSize: 13 }}>v1's 0.901 is documented in the project brief; the v1 runs are not in this repository.</p>
          </div>
        </div>
      </section>

      <section id="s-models" className="sec env-night st6-models">
        <div className="frame wide split rev">
          <div className="st6-race">{top.map((l) => <div key={l.model} className={["convlstm", "simvp", "ecotransformer"].includes(l.model) ? "deep" : ""}>
            <span>{meta(l.model).name}</span><i style={{ width: `${Math.max(0, l.NDVI) / 0.8 * 100}%` }} /><b className="mono">{l.NDVI.toFixed(3)}</b></div>)}
            <p className="dim">Test NDVI R², Louisiana 10 m, held-out blocks in storm-free windows. Networks in ochre.</p></div>
          <div className="stack"><p className="t-label label-rule">03 · Simple beat fancy</p>
            <h2 className="t-title">{mc ? mc.total : "…"} models. <em>None of the networks wins.</em></h2>
            <p className="t-body">Six statistical baselines, three deep networks and ten variants, all on identical pixels and folds. The networks learn real
              structure, but synthetic control and the seasonal baselines forecast the storm-free marsh at least as well. That is a useful answer for anyone about
              to spend GPU money on this problem.</p><Link className="ctl sm" to="/models">The catalogue →</Link></div>
        </div>
      </section>

      {la && laPre && <BlindsScene id="s-survived" steps={[
        { shot: { src: layerURL("mississippi_A", `obs_rgb_${laPre}.png`), filter: TC }, tag: "obs", hud: `Barataria Bay · ${laPre}`, kicker: "04 · What survived", title: <>Before <em>Ida.</em></> },
        { shot: { src: layerURL("mississippi_A", "observed/ida/ndvi_L0.png"), under: { src: layerURL("mississippi_A", `obs_rgb_${laPre}.png`), filter: DIM } }, fx: "scan", tag: "obs", hud: "Observed · Sep 2021", title: <>After. <em>What the satellite saw.</em></> },
        { shot: { src: layerURL("mississippi_A", cfPath("simvp", "ida", "cf_ndvi", 0)), under: { src: layerURL("mississippi_A", `obs_rgb_${laPre}.png`), filter: DIM } }, fx: "iris", tag: "mdl", hud: "◀◀ rewind · SimVP no-storm forecast", title: <>Rewind. <em>The marsh without Ida.</em></> },
        { shot: { src: layerURL("mississippi_A", cfPath("simvp", "ida", "deficit", 0)), under: { src: layerURL("mississippi_A", `obs_rgb_${laPre}.png`), filter: DIM } }, fx: "wipe", tag: "drv", hud: "Deficit · forecast − observed",
          title: <>Ida's mark, right after landfall, <em>holds up.</em></>, big: { value: ida0 ? `${fmt(ida0.min, 3, true)} … ${fmt(ida0.max, 3, true)}` : "…", label: "NDVI loss across models · 10 m" },
          body: `It beats every calm-year placebo for ${i0 ? `${i0.pass} of ${i0.n}` : ""} model tests just after landfall and follows the storm track (ρ ${fmt(rhoI?.median, 2, true)}).`, stamp: { text: "HOLDS", tone: "pass" } },
      ] as Step[]} coords="29.35–29.55°N · 90.58–90.82°W" />}

      {r && <section id="s-failed" className="sec env-paper st6-failed">
        <div className="frame wide split">
          <div className="stack"><p className="t-label label-rule">05 · What didn't</p>
            <h2 className="t-title">No lasting damage. <em>Irma fails.</em></h2>
            <p className="t-body">In the pre-registered window, quarters 1–3, Ida passes for only {iP?.pass} of {iP?.n} model tests, and the verdict depends on the model: from
              {i13 ? ` ${fmt(i13.min, 3, true)} to ${fmt(i13.max, 3, true)}` : ""} NDVI across all of them, but {i13p ? `${fmt(i13p.min, 3, true)} to ${fmt(i13p.max, 3, true)}` : ""} for those that pass. Close to zero.</p>
            <p className="t-body">Irma passes the fake-storm test ({rP?.pass}/{rP?.n}), but its "damage" is as large or larger in the least-exposed blocks ({sR?.pass}/{sR?.n} inside the placebo range)
              and grows away from the track (ρ {fmt(rhoR?.median, 2, true)}). It is not storm damage, and the project says so.</p></div>
          <figure className="st6-forest"><Forest width={560} rows={(i13?.rows ?? []).sort((a, b) => a.deficit - b.deficit).map((a) => ({ label: meta(a.model).short, v: a.deficit,
            color: a.placebo === "fail" ? "#b9ad97" : "#171b20", faded: a.placebo === "fail" }))} />
            <figcaption className="dim">Ida, Louisiana 10 m, quarters 1–3: each model's deficit. Faded rows fail the placebo test.</figcaption></figure>
        </div>
      </section>}

      <section id="s-matters" className="sec env-navy st6-matters">
        <div className="frame">
          <p className="t-label label-rule">06 · Why it matters</p>
          <p className="st6-pull">A single model with no placebo test would have reported Irma damage with confidence, and overstated Ida's lasting loss.</p>
          <p className="t-lede">The same protocol (block folds, pre-registration, placebos in time and space, many models) applies to any satellite damage claim.</p>
          {fl && flPre && <p className="dim" style={{ fontSize: 13 }}>Everglades composite shown in the replay: {flPre}.</p>}
          <div className="st6-cta"><Link className="ctl primary round" to="/explore">Open the atlas</Link><Link className="ctl round" to="/evidence">Inspect every test</Link><Link className="ctl round" to="/lab">Run a model</Link></div>
        </div>
      </section>
    </div>
  );
}
