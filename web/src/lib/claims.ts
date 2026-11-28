// Single source of truth for every headline statistic on the site. Each function reads results.json (built from the run
// outputs by scripts/build_web_data.py) and applies the rule written in configs/preregistration.yaml, so a page can never
// show a count whose population or criterion differs from another page's.
import { Results, Verdict } from "./data";
import { famOf } from "./models";

/** Amendment A5: the neighbour-informed SimVP is exploratory (declared post hoc) and "never in the headline verdict". */
export const isHeadlineModel = (id: string) => famOf(id) !== "experimental";

export type Tally = { pass: number; n: number };
const tally = (rows: { pass: boolean }[]): Tally => ({ pass: rows.filter((x) => x.pass).length, n: rows.length });

/**
 * Placebo-in-time verdicts (scripts/placebo_verdict.py, amendment A4).
 *  primary = NDVI deficit averaged over leads 1–3 (the pre-registered statistic)
 *  lead0   = the post-landfall composite (amendment A2: a SECONDARY analysis)
 * One verdict per model family × site × resolution. Headline counts exclude the post-hoc model.
 */
export function timePlacebo(r: Results, opt: { event?: string; stat: "primary" | "lead0"; headline?: boolean; site?: string; track?: string }) {
  const rows = r.verdict.filter((v) => v.stat === opt.stat && (!opt.event || v.event === opt.event) && (!opt.site || v.site === opt.site)
    && (!opt.track || v.track === opt.track) && (opt.headline === false || isHeadlineModel(v.model)));
  return { ...tally(rows), rows };
}

/**
 * Placebo in space, as pre-registered (amendment A4): the event deficit in the least-exposed 20 % of blocks (farthest from
 * the coast) "should lie inside the placebo range" of the same model, site and resolution. lead 0 maps are compared with the
 * lead-0 placebo range, mean-over-leads maps with the primary (leads 1–3) range. Rows without a placebo verdict (Irma at
 * 10 m has no placebo windows: the record is too short) cannot be judged and are reported separately.
 */
export function spacePlacebo(r: Results, event: string, map: "lead 0" | "mean over leads" = "lead 0", headline = true) {
  const stat = map === "lead 0" ? "lead0" : "primary";
  const rows = r.space.filter((s) => s.event === event && s.map === map && (!headline || isHeadlineModel(s.model))).map((s) => {
    const v: Verdict | undefined = r.verdict.find((x) => x.site === s.site && x.track === s.track && x.model === s.model && x.stat === stat);
    const judged = !!v;
    const pass = !!v && s.inland >= v.placebo_min && s.inland <= v.placebo_max;
    return { ...s, judged, pass, pmin: v?.placebo_min ?? null, pmax: v?.placebo_max ?? null };
  });
  const judged = rows.filter((x) => x.judged);
  return { ...tally(judged), unjudged: rows.length - judged.length, rows };
}

/** Spearman ρ between block deficit and a HURDAT2 covariate, just after landfall: median and range across models. */
export function trackRho(r: Results, event: string, covariate = "track_km", track?: string) {
  const all =r.external.filter((e) => e.event === event && e.map === "lead 0" && e.covariate === covariate && (!track || e.track === track) && isHeadlineModel(e.model));
  const xs = all.map((e) => e.rho).sort((a, b) => a - b);
  const med = xs.length ? (xs.length % 2 ? xs[xs.length >> 1] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2) : NaN;
  // models whose 90 % block-bootstrap interval excludes zero on the expected (negative) side
  const clear = all.filter((e) => e.hi < 0).length;
  return { median: med, min: xs[0] ?? NaN, max: xs[xs.length - 1] ?? NaN, n: xs.length, clearNegative: clear, clearPositive: all.filter((e) => e.lo > 0).length };
}

/** Attributed NDVI deficit (counterfactual − observed) across models for one event/statistic. */
export function deficitRange(r: Results, event: string, stat: "lead 0" | "leads 1-3", track?: string, onlyPassing = false) {
  const rows = r.attribution.filter((a) => a.event === event && a.stat === stat && (!track || a.track === track) && isHeadlineModel(a.model)
    && (!onlyPassing || a.placebo === "pass"));
  const xs = rows.map((a) => a.deficit);
  return { min: xs.length ? Math.min(...xs) : NaN, max: xs.length ? Math.max(...xs) : NaN, n: xs.length, rows };
}

/** Model counts by role, from the registry (status "done" = trained and evaluated). */
export function modelCounts(r: Results) {
  const done = r.registry.filter((m) => m.status === "done").map((m) => m.id);
  const by = (f: string) => done.filter((id) => famOf(id) === f).length;
  return { total: done.length, baseline: by("baseline"), deep: by("deep"), ablation: by("ablation"), transfer: by("transfer"),
    experimental: by("experimental"), primary: by("baseline") + by("deep"), planned: r.registry.filter((m) => m.status !== "done").length };
}

/** Coverage of the split-conformal 90 % intervals across every verdict row (placebo windows). */
export const coverageRange = (r: Results) => { const c = r.verdict.map((v) => v.coverage); return [Math.min(...c), Math.max(...c)] as const; };
