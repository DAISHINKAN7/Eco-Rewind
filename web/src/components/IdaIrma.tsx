import { Link } from "react-router-dom";
import { fmt, Results } from "../lib/data";
import { deficitRange, spacePlacebo, Tally, timePlacebo, trackRho } from "../lib/claims";
import { Kind, Term } from "./ui";

type State = "holds" | "mixed" | "fails" | "na";
const stateOf = (t: Tally): State => (!t.n ? "na" : t.pass / t.n >= 0.75 ? "holds" : t.pass / t.n <= 0.25 ? "fails" : "mixed");
const MARK: Record<State, [string, string]> = { holds: ["✓", "holds"], mixed: ["~", "mixed"], fails: ["✗", "fails"], na: ["·", "not testable"] };

function Cell({ s, main, sub }: { s: State; main: string; sub?: string }) {
  return <td className={`ii-c ${s}`}><span className="ii-m" aria-hidden>{MARK[s][0]}</span><span className="ii-v"><b className="mono">{main}</b>
    <span className="ii-s">{MARK[s][1]}{sub ? ` · ${sub}` : ""}</span></span></td>;
}

/** Ida vs Irma, test by test, from the published verdicts. Counts exclude the post-hoc neighbour model (amendment A5). */
export default function IdaIrma({ r, compact = false }: { r: Results; compact?: boolean }) {
  const ev = (e: "ida" | "irma") => {
    const prim = timePlacebo(r, { event: e, stat: "primary" }), l0 = timePlacebo(r, { event: e, stat: "lead0" });
    const sp = spacePlacebo(r, e, "lead 0"), rho = trackRho(r, e, "track_km");
    const d0 = deficitRange(r, e, "lead 0"), d13 = deficitRange(r, e, "leads 1-3", undefined, true);
    const pos = d0.rows.filter((a) => a.deficit > 0).length;
    return { prim, l0, sp, rho, d0, d13, pos };
  };
  const I = ev("ida"), R = ev("irma");
  const rhoState = (x: typeof I.rho): State => (!x.n ? "na" : x.median < -0.2 && x.clearNegative / x.n >= 0.75 ? "holds" : x.median > 0 ? "fails" : "mixed");
  const rows: { k: string; term?: string; crit: string; ida: JSX.Element; irma: JSX.Element }[] = [
    { k: "Placebo in time · quarters 1–3", term: "placeboTime", crit: "Pre-registered primary test. Event deficit (mean of quarters 1–3) above the 95th percentile of fake-landfall deficits, and placebo coverage ≥ 0.80.",
      ida: <Cell s={stateOf(I.prim)} main={`${I.prim.pass} / ${I.prim.n}`} sub="models × resolutions" />, irma: <Cell s={stateOf(R.prim)} main={`${R.prim.pass} / ${R.prim.n}`} sub="models" /> },
    { k: "Placebo in time · just after landfall", term: "lead", crit: "Secondary analysis (amendment A2/A3): the same rule on the post-landfall composite.",
      ida: <Cell s={stateOf(I.l0)} main={`${I.l0.pass} / ${I.l0.n}`} sub="models × resolutions" />, irma: <Cell s={stateOf(R.l0)} main={`${R.l0.pass} / ${R.l0.n}`} sub="models" /> },
    { k: "Placebo in space · least-exposed blocks", term: "placeboSpace", crit: "Pre-registered: deficit in the 20 % of blocks farthest from the coast lies inside the model's own placebo range (just after landfall).",
      ida: <Cell s={stateOf(I.sp)} main={`${I.sp.pass} / ${I.sp.n}`} sub={I.sp.unjudged ? `${I.sp.unjudged} without placebo range` : undefined} />,
      irma: <Cell s={stateOf(R.sp)} main={`${R.sp.pass} / ${R.sp.n}`} sub={R.sp.unjudged ? `${R.sp.unjudged} at 10 m not testable` : undefined} /> },
    { k: "Follows the storm track (NOAA HURDAT2)", term: "rho", crit: "Spearman ρ between block deficit and distance to the best track should be negative; counted when the 90 % bootstrap interval excludes zero.",
      ida: <Cell s={rhoState(I.rho)} main={`ρ ${fmt(I.rho.median, 2, true)}`} sub={`${I.rho.clearNegative}/${I.rho.n} models clearly < 0`} />,
      irma: <Cell s={rhoState(R.rho)} main={`ρ ${fmt(R.rho.median, 2, true)}`} sub={`${R.rho.clearPositive}/${R.rho.n} models clearly > 0`} /> },
    { k: "Models agree on a loss at landfall", term: "deficit", crit: "Share of model × resolution results whose landfall deficit (counterfactual − observed) is positive. Agreement alone proves nothing; it matters only with the tests above.",
      ida: <Cell s={stateOf({ pass: I.pos, n: I.d0.n })} main={`${I.pos} / ${I.d0.n}`} sub={`${fmt(I.d0.min, 3, true)} … ${fmt(I.d0.max, 3, true)}`} />,
      irma: <Cell s={stateOf({ pass: R.pos, n: R.d0.n })} main={`${R.pos} / ${R.d0.n}`} sub={`${fmt(R.d0.min, 3, true)} … ${fmt(R.d0.max, 3, true)}`} /> },
  ];
  return (
    <div className="ii">
      <div className="ii-head">
        <div className="ii-ev ok"><div className="eyebrow">Barataria Bay, Louisiana · 29 Aug 2021</div><h3>Hurricane Ida</h3>
          <p><b>Attributable just after landfall; no robust lasting deficit.</b> The landfall deficit beats calm-year placebos, is smaller in the least-exposed blocks
            and grows towards the storm's track. Over quarters 1–3 the primary test passes for only some models, and the placebo-passing models put the
            lasting deficit at {fmt(I.d13.min, 3, true)} to {fmt(I.d13.max, 3, true)} NDVI: indistinguishable from zero.</p></div>
        <div className="ii-ev bad"><div className="eyebrow">Everglades, Florida · 10 Sep 2017</div><h3>Hurricane Irma</h3>
          <p><b>Not attributable with this design.</b> Irma passes the fake-date test, but its "damage" is as large or larger in the blocks the storm
            exposed least, and it <i>increases</i> away from the storm's track. A storm signal would do the opposite. Likely causes: the whole study area was
            exposed, sparser 30 m composites, and only two placebo years.</p></div>
      </div>
      <div className="tscroll"><table className="t ii-t">
        <caption className="sr">Ida versus Irma, test by test</caption>
        <thead><tr><th scope="col">Test and criterion</th><th scope="col" className="c">Ida</th><th scope="col" className="c">Irma</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.k}><th scope="row"><b>{x.term ? <Term k={x.term}>{x.k}</Term> : x.k}</b>{!compact && <span className="ii-crit">{x.crit}</span>}</th>{x.ida}{x.irma}</tr>)}</tbody>
      </table></div>
      <div className="ii-foot">
        <Kind k="published" /> <span className="dim">Counts are model families × resolutions from the pre-registered placebo verdicts; ✓ when ≥ 75 % pass, ✗ when ≤ 25 %.
          The post-hoc neighbour-informed SimVP is excluded, as amendment A5 requires. Interpretation from reports/phase_4_report.md and phase_5_report.md.</span>
        {!compact && <p className="ii-why"><b>Why a failed case matters.</b> Irma passes the test most attribution studies would stop at. Only the space placebo and the
          independent storm-track check reveal that its signal is not storm damage. A method that could not fail Irma would not deserve trust on Ida.</p>}
        {compact && <Link className="chip" to="/evidence#ida-irma">Full comparison with criteria →</Link>}
      </div>
    </div>
  );
}
