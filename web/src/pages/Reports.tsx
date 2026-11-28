// Reports: the project's own documents, bundled from the repository at build time and readable in place.
// Metadata is what each document states about itself (status line, dates) or how it was produced; nothing is promoted.
import { ReactNode, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fmt, useMaps, useResults } from "../lib/data";
import { imageKeys, layerURL } from "../lib/explore";
import PreReg from "../components/PreReg";

const files = {
  ...import.meta.glob("../../../reports/*.md", { query: "?raw", import: "default" }),
  ...import.meta.glob("../../../RESULTS_CHANGELOG.md", { query: "?raw", import: "default" }),
  ...import.meta.glob("../../../configs/preregistration.yaml", { query: "?raw", import: "default" }),
  ...import.meta.glob("../../../docs/DATA.md", { query: "?raw", import: "default" }),
  ...import.meta.glob("../../../docs/WEBSITE_AUDIT.md", { query: "?raw", import: "default" }),
} as Record<string, () => Promise<string>>;
const GH = "https://github.com/DAISHINKAN7/EcoRewind2/blob/main/";
type Doc = { path: string; title: string; group: string; type: string; stage?: string; date?: string; made: string; status: string };
const DOCS: Doc[] = [
  { path: "configs/preregistration.yaml", title: "Pre-registration", group: "Pre-registration and amendments", type: "Pre-registration", date: "final 2026-10-27 · amended to 2026-11-02", made: "Written", status: "Final, amended A1–A5" },
  { path: "RESULTS_CHANGELOG.md", title: "Results changelog", group: "Pre-registration and amendments", type: "Amendment log", date: "2026-10-27 → 2026-11-02", made: "Written", status: "Living log" },
  { path: "reports/phase_0_report.md", title: "Phase 0 · Earth Engine re-export", group: "Phase reports", type: "Internal report", stage: "Data", date: "2026-10-25 → 2026-10-27", made: "Written", status: "Gate passed" },
  { path: "reports/phase_1_report.md", title: "Phase 1 · Cube, masks, blocks, folds", group: "Phase reports", type: "Internal report", stage: "Data", made: "Written", status: "Gate passed" },
  { path: "reports/phase_2_report.md", title: "Phase 2 · Harness and baselines", group: "Phase reports", type: "Internal report", stage: "Models", date: "2026-10-28", made: "Written", status: "Gate passed" },
  { path: "reports/phase_3_report.md", title: "Phase 3 · Deep models", group: "Phase reports", type: "Internal report", stage: "Models", made: "Written", status: "Core runs complete" },
  { path: "reports/phase_4_report.md", title: "Phase 4 · Placebo tests", group: "Phase reports", type: "Internal report", stage: "Tests", made: "Written", status: "Complete" },
  { path: "reports/phase_5_report.md", title: "Phase 5 · Attribution, evidence, ablations", group: "Phase reports", type: "Internal report", stage: "Tests", date: "status updated 2026-11-25", made: "Written", status: "Complete (GPU tables regenerated)" },
  { path: "reports/placebo_verdict.md", title: "Placebo verdict tables", group: "Generated result tables", type: "Generated tables", stage: "Tests", made: "scripts/placebo_verdict.py", status: "Generated" },
  { path: "reports/external_evidence.md", title: "External evidence (HURDAT2 ρ)", group: "Generated result tables", type: "Generated tables", stage: "Tests", made: "scripts/external_evidence.py", status: "Generated" },
  { path: "reports/attribution_spread.md", title: "Attribution spread", group: "Generated result tables", type: "Generated tables", stage: "Tests", made: "scripts/attribution_spread.py", status: "Generated" },
  { path: "reports/phase_5_1_attribution_spread.md", title: "Attribution spread · Phase 5.1", group: "Generated result tables", type: "Generated tables", stage: "Tests", made: "scripts/attribution_spread.py", status: "Generated" },
  { path: "reports/phase5_tables.md", title: "Phase 5 tables", group: "Generated result tables", type: "Generated tables", stage: "Models", made: "scripts/phase5_tables.py", status: "Generated" },
  { path: "reports/phase_5_gpu_results.md", title: "Phase 5 GPU results", group: "Generated result tables", type: "Generated tables", stage: "Models", date: "from data build 2026-11-08", made: "scripts/phase5_gpu_report.py", status: "Regenerated 2026-11-25" },
  { path: "reports/storm_record.md", title: "Storm record check (HURDAT2)", group: "Generated result tables", type: "Generated tables", stage: "Data", made: "scripts/check_storm_record.py", status: "Generated" },
  { path: "reports/carbon_illustrative.md", title: "Carbon (illustrative)", group: "Exploratory", type: "Exploratory", stage: "Tests", made: "scripts/carbon_illustrative.py", status: "Illustrative · densities unverified" },
  { path: "docs/DATA.md", title: "Data sources, grids, products", group: "Specifications", type: "Specification", stage: "Data", made: "Written", status: "Specification" },
  { path: "docs/WEBSITE_AUDIT.md", title: "Website audit", group: "Specifications", type: "Audit", made: "Written", status: "Audit of the site's claims" },
];
const GROUPS = [...new Set(DOCS.map((d) => d.group))];
const loader = (path: string) => files[`../../../${path}`];

export default function Reports() {
  const [q, setQ] = useSearchParams();
  const doc = DOCS.find((d) => d.path === q.get("doc")) ?? DOCS[0];
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const { data: r } = useResults();
  useEffect(() => { setText(null); setErr(false); const l = loader(doc.path); if (!l) { setErr(true); return; } l().then(setText).catch(() => setErr(true)); }, [doc.path]);
  const ccu = (r?.compute ?? []).filter((c) => c.platform === "colab").reduce((a, c) => a + (+String(c.units).replace("~", "") || 0), 0);
  return (
    <div className="rp6">
      <header className="env-night rp6-head"><Strip /><div className="frame wide">
        <p className="t-label label-rule">Reports · the archive</p>
        <h1 className="t-display">Every number has a <em>paper trail.</em></h1>
        <p className="t-lede">The project's own documents, read in place. None of them is peer-reviewed or published: they are internal reports, generated tables and
          the pre-registration with its amendments. Each says how it was made.</p>
        <dl className="rp6-k"><div><dt className="t-label">Documents</dt><dd className="t-num">{DOCS.length}</dd></div><div><dt className="t-label">Amendments</dt><dd className="t-num">5</dd></div>
          <div><dt className="t-label">Tests</dt><dd className="t-num">55</dd></div><div><dt className="t-label">Colab units</dt><dd className="t-num">{ccu ? fmt(ccu, 0) : "—"}</dd></div></dl>
      </div></header>
      <section className="env-paper rp6-body"><div className="frame wide rp6-grid">
        <nav className="rp6-index" aria-label="Documents">{GROUPS.map((g) => <div key={g}><p className="t-label">{g}</p><ol>{DOCS.filter((d) => d.group === g).map((d) =>
          <li key={d.path}><button className={d === doc ? "on" : ""} aria-current={d === doc ? "true" : undefined} onClick={() => { setQ({ doc: d.path }, { replace: true }); document.getElementById("rp6-read")?.scrollIntoView({ block: "start" }); }}>
            <b>{d.title}</b><span>{d.status}</span></button></li>)}</ol></div>)}</nav>
        <article className="rp6-read" id="rp6-read" aria-live="polite">
          <header className="rp6-meta">
            <span className="t-label">{doc.type}{doc.stage ? ` · ${doc.stage}` : ""}</span>
            <h2 className="t-title">{doc.title}</h2>
            <dl><div><dt>Status</dt><dd>{doc.status}</dd></div><div><dt>Date</dt><dd>{doc.date ?? "undated"}</dd></div>
              <div><dt>Produced by</dt><dd className="mono">{doc.made}</dd></div><div><dt>File</dt><dd><a href={GH + doc.path} target="_blank" rel="noreferrer" className="mono">{doc.path} ↗</a></dd></div></dl>
          </header>
          {err ? <p className="t-body">This document is not bundled in this build. <a href={GH + doc.path} target="_blank" rel="noreferrer">Read it on GitHub</a>.</p>
            : text == null ? <p className="dim" aria-busy="true">Loading…</p>
            : doc.path.endsWith(".yaml") ? <PreReg text={text} /> : <div className="md-doc">{renderMd(text)}</div>}
        </article>
      </div></section>
      <p className="frame wide dim rp6-cred">Credits: Copernicus Sentinel-1/2 (ESA), NASA HLS, ESA WorldCover, Copernicus DEM, NOAA HURDAT2, Natural Earth; processed with Google Earth Engine. <Link to="/glossary">Glossary</Link>.</p>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- a small, safe markdown renderer */
function inline(s: string, key = 0): ReactNode[] {
  const out: ReactNode[] = []; const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|\*[^*\s][^*]*\*)/g; let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={`${key}-${k++}`}>{inline(t.slice(2, -2), key + 1)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={`${key}-${k++}`}>{t.slice(1, -1)}</code>);
    else if (t.startsWith("[")) { const mm = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/)!; const href = /^https?:/.test(mm[2]) ? mm[2] : GH + "reports/" + mm[2];
      out.push(<a key={`${key}-${k++}`} href={href} target="_blank" rel="noreferrer">{mm[1]}</a>); }
    else out.push(<em key={`${key}-${k++}`}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
function renderMd(src: string): ReactNode[] {
  const L = src.replace(/\r/g, "").split("\n"), out: ReactNode[] = []; let i = 0, k = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith("```")) { const buf: string[] = []; i++; while (i < L.length && !L[i].startsWith("```")) buf.push(L[i++]); i++; out.push(<pre key={k++}><code>{buf.join("\n")}</code></pre>); continue; }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) { const lv = h[1].length, Tag = (`h${Math.min(6, lv + 2)}`) as "h3"; out.push(<Tag key={k++}>{inline(h[2])}</Tag>); i++; continue; }
    if (l.trim().startsWith("|")) { const rows: string[][] = []; while (i < L.length && L[i].trim().startsWith("|")) { const c = L[i].trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim()); if (!c.every((x) => /^:?-{2,}:?$/.test(x))) rows.push(c); i++; }
      out.push(<div key={k++} className="tscroll"><table><thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead><tbody>{rows.slice(1).map((r0, a) => <tr key={a}>{r0.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table></div>); continue; }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) { const ordered = /^\s*\d+\./.test(l), items: string[] = [];
      while (i < L.length && (/^\s*([-*]|\d+\.)\s+/.test(L[i]) || (/^\s{2,}\S/.test(L[i]) && items.length))) { if (/^\s*([-*]|\d+\.)\s+/.test(L[i])) items.push(L[i].replace(/^\s*([-*]|\d+\.)\s+/, "")); else items[items.length - 1] += " " + L[i].trim(); i++; }
      const List = ordered ? "ol" : "ul"; out.push(<List key={k++}>{items.map((t, j) => <li key={j}>{inline(t)}</li>)}</List>); continue; }
    if (l.startsWith(">")) { const buf: string[] = []; while (i < L.length && L[i].startsWith(">")) buf.push(L[i++].replace(/^>\s?/, "")); out.push(<blockquote key={k++}>{inline(buf.join(" "))}</blockquote>); continue; }
    const buf: string[] = []; while (i < L.length && L[i].trim() && !/^(#{1,4}\s|```|\||\s*([-*]|\d+\.)\s|>)/.test(L[i])) buf.push(L[i++]);
    out.push(<p key={k++}>{inline(buf.join(" "))}</p>);
  }
  return out;
}

function Strip() {
  const { data: maps } = useMaps();
  const m = maps?.mississippi_A; if (!m) return null;
  const ks = imageKeys(m);
  return <div className="rp6-strip" aria-hidden><div>{[...ks, ...ks].map((k, i) => <img key={i} src={layerURL("mississippi_A", `obs_rgb_${k}.png`)} alt="" loading="lazy" style={{ filter: "url(#tc)" }} />)}</div></div>;
}
