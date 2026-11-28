// PreReg: renders configs/preregistration.yaml as a readable, structured ledger rather than raw text.
// A small parser written for this file's YAML subset: block maps by indentation, flow maps {k: v, ...}, flow lists [a, b],
// quoted strings that continue over several lines, full-line comments (kept as margin notes) and trailing comments (kept per row).
// Nothing is reinterpreted: every key, value and comment shown comes from the file, and the raw source stays one click away.
import { ReactNode, useMemo, useState } from "react";
import { Reveal } from "../lib/fx";

type Val = string | Val[] | { k: string; v: Val }[];
type Node = { key: string; value?: Val; comment?: string; notes: string[]; children: Node[] };

function splitComment(line: string): [string, string | undefined] {
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') q = !q;
    if (c === "#" && !q && (i === 0 || /\s/.test(line[i - 1]))) return [line.slice(0, i).trimEnd(), line.slice(i + 1).trim()];
  }
  return [line.trimEnd(), undefined];
}
const balanced = (s: string) => {
  let d = 0, q = false;
  for (const c of s) { if (c === '"') q = !q; else if (!q && (c === "{" || c === "[")) d++; else if (!q && (c === "}" || c === "]")) d--; }
  return d <= 0 && !q;
};

/** flow value: {a: 1, b: [x, y], c: "…"} | [x, y] | "…" | scalar */
function parseFlow(s: string): Val {
  let i = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const scalar = (stop: string): string => {
    ws();
    if (s[i] === '"') { const j = s.indexOf('"', i + 1); const out = s.slice(i + 1, j < 0 ? undefined : j); i = j < 0 ? s.length : j + 1; return out.replace(/\s+/g, " "); }
    let j = i; while (j < s.length && !stop.includes(s[j])) j++;
    const out = s.slice(i, j).trim(); i = j; return out;
  };
  const value = (stop: string): Val => {
    ws();
    if (s[i] === "{") {
      i++; const out: { k: string; v: Val }[] = [];
      for (;;) { ws(); if (s[i] === "}") { i++; break; } if (i >= s.length) break;
        const k = scalar(":"); i++; const v = value(",}"); out.push({ k, v }); ws(); if (s[i] === ",") i++; }
      return out;
    }
    if (s[i] === "[") {
      i++; const out: Val[] = [];
      for (;;) { ws(); if (s[i] === "]") { i++; break; } if (i >= s.length) break; out.push(value(",]")); ws(); if (s[i] === ",") i++; }
      return out;
    }
    return scalar(stop);
  };
  return value("");
}

export function parsePreReg(src: string) {
  const lines = src.split("\n");
  const root: Node = { key: "", notes: [], children: [] };
  const stack: { ind: number; node: Node }[] = [{ ind: -1, node: root }];
  const preamble: string[] = [];
  let pending: string[] = [];
  let seenKey = false;
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    if (!raw.trim()) {   // a comment block followed by a blank line belongs to what came before it
      if (pending.length) { if (!seenKey) preamble.push(...pending); else root.children[root.children.length - 1].notes.push(...pending); pending = []; }
      continue;
    }
    const ind = raw.length - raw.trimStart().length;
    if (raw.trim().startsWith("#")) { (seenKey ? pending : preamble).push(raw.trim().replace(/^#\s?/, "")); continue; }
    let [body, comment] = splitComment(raw);
    const m = body.trim().match(/^([\w.-]+):\s*(.*)$/);
    if (!m) continue;
    let rest = m[2];
    // values that continue over the following lines: unbalanced flow maps or an open quoted string
    while (rest && ((/^[{[]/.test(rest) && !balanced(rest)) || (rest.startsWith('"') && (rest.match(/"/g) ?? []).length % 2 === 1)) && n + 1 < lines.length) {
      const [b2, c2] = splitComment(lines[++n]); rest += " " + b2.trim(); if (c2) comment = comment ? `${comment} · ${c2}` : c2;
    }
    while (stack.length > 1 && stack[stack.length - 1].ind >= ind) stack.pop();
    const node: Node = { key: m[1], value: rest ? parseFlow(rest) : undefined, comment, notes: pending, children: [] };
    pending = [];
    stack[stack.length - 1].node.children.push(node);
    if (!rest) stack.push({ ind, node });
    seenKey = true;
  }
  // comment lines are hard-wrapped in the file: rejoin a line onto the previous one unless that one ended a sentence
  const join = (ls: string[]) => ls.reduce<string[]>((a, l) => { if (a.length && !/[.):]$/.test(a[a.length - 1])) a[a.length - 1] += " " + l; else a.push(l); return a; }, []);
  const walk = (ns: Node[]) => ns.forEach((x) => { x.notes = join(x.notes); walk(x.children); });
  walk(root.children);
  return { preamble: join(preamble), sections: root.children };
}

/* ------------------------------------------------------------------------------------------------ rendering */
const TITLE: Record<string, [string, string]> = {
  status: ["Status", "Where the plan stands"],
  events: ["The two storms", "What is being tested, and for how long"],
  placebos: ["Fake landfalls", "Dates on which nothing happened: the method must find nothing"],
  storm_check: ["Storm-free check", "How a placebo window is confirmed quiet"],
  model_inputs: ["Model inputs", "What every forecaster sees"],
  evaluation: ["Evaluation", "Where and how skill is scored"],
  pass_criteria: ["Pass criteria", "What counts as a pass, fixed in advance"],
  kill_criteria: ["Kill criteria", "When work stops, fixed in advance"],
  model_selection: ["Model selection", "How checkpoints are chosen"],
  amendments: ["Amendments", "Every change after registration, with its reason"],
};
const human = (k: string) => k.replace(/^A\d+_/, "").replace(/_/g, " ");

function Chip({ k, v }: { k?: string; v: Val }) {
  if (k === "excluded" && v === "true") return <span className="pr-chip x">excluded</span>;
  return <span className={`pr-chip ${k === "reason" || k === "note" ? "long" : ""}`}>{k && <i>{human(k)}</i>}<V v={v} /></span>;
}
function V({ v }: { v: Val }): JSX.Element {
  if (typeof v === "string") {
    if (v === "true") return <b className="pr-bool on">yes</b>;
    if (v === "false") return <b className="pr-bool">no</b>;
    if (/^-?\d+(\.\d+)?$/.test(v)) return <b className="pr-num">{v}</b>;
    return <>{v}</>;
  }
  if (v.length && typeof v[0] === "object" && !Array.isArray(v[0]) && "k" in (v[0] as object))
    return <span className="pr-chips">{(v as { k: string; v: Val }[]).map((e, i) => <Chip key={i} k={e.k} v={e.v} />)}</span>;
  return <span className="pr-list">{(v as Val[]).map((x, i) => <span key={i} className="pr-pill"><V v={x} /></span>)}</span>;
}
const isMap = (v?: Val): v is { k: string; v: Val }[] => Array.isArray(v) && v.length > 0 && typeof v[0] === "object" && !Array.isArray(v[0]);

function Row({ n }: { n: Node }) {
  const map = isMap(n.value) ? n.value : null;
  const excluded = map?.some((e) => e.k === "excluded" && e.v === "true");
  const long = map?.filter((e) => e.k === "reason" || e.k === "note") ?? [];
  const short = map?.filter((e) => e.k !== "reason" && e.k !== "note") ?? [];
  return <div className={`pr-row ${excluded ? "excluded" : ""}`}>
    <div className="pr-k mono">{n.key.split("_").map((w, i) => <span key={i}>{i ? <>_<wbr /></> : null}{w}</span>)}</div>
    <div className="pr-v">
      {map ? <><span className="pr-chips">{short.map((e, i) => <Chip key={i} k={e.k} v={e.v} />)}</span>
        {long.map((e, i) => <p key={i} className="pr-long"><i>{e.k}</i>{typeof e.v === "string" ? e.v : <V v={e.v} />}</p>)}</>
        : n.value != null ? <span className="pr-text"><V v={n.value} /></span>
        : <div className="pr-sub">{n.children.map((c, i) => <Row key={i} n={c} />)}</div>}
      {n.comment && <p className="pr-cmt"><span aria-hidden>#</span> {n.comment}</p>}
    </div>
  </div>;
}

function Amendments({ node, status }: { node: Node; status?: Node }) {
  // dates come only from the file: an amendment's own `when`, or the status comment that dates A1–A3
  const dated = status?.comment?.match(/(\d{4}-\d{2}-\d{2}).*\(A(\d)-A(\d)/);
  return <ol className="pr-tl">{node.children.map((a, i) => {
    const id = a.key.match(/^A\d+/)?.[0] ?? `A${i + 1}`, num = +id.slice(1);
    const when = a.children.find((c) => c.key === "when");
    const date = when ? String(when.value).split(",")[0] : dated && num >= +dated[2] && num <= +dated[3] ? dated[1] : undefined;
    const fields = a.children.filter((c) => c.key !== "when");
    return <Reveal as="li" key={a.key} className="pr-am" delay={i * 60}>
      <div className="pr-am-badge"><b>{id}</b>{date && <span className="mono">{date}</span>}</div>
      <div className="pr-am-card">
        <h4>{human(a.key)}</h4>
        {when && <p className="pr-am-when mono">{String(when.value)}</p>}
        <dl>{fields.map((f) => <div key={f.key} className={`pr-f ${f.key}`}><dt>{human(f.key)}</dt><dd>{typeof f.value === "string" ? f.value : f.value ? <V v={f.value} /> : null}</dd></div>)}</dl>
      </div>
    </Reveal>;
  })}</ol>;
}

export default function PreReg({ text }: { text: string }) {
  const { preamble, sections } = useMemo(() => parsePreReg(text), [text]);
  const [raw, setRaw] = useState(false);
  const status = sections.find((s) => s.key === "status");
  const body = sections.filter((s) => s.key !== "status");
  const amCount = sections.find((s) => s.key === "amendments")?.children.length ?? 0;
  return <div className="pr">
    <div className="pr-hero">
      <div className={`pr-seal ${status?.value === "final" ? "final" : ""}`} aria-hidden><span>Pre-registered</span><b>{typeof status?.value === "string" ? status.value : "—"}</b><span>{amCount} amendments</span></div>
      <div className="pr-pre">{preamble.map((l, i) => <p key={i}>{l}</p>)}{status?.comment && <p className="pr-cmt"><span aria-hidden>#</span> {status.comment}</p>}
        {status?.notes.map((l, i) => <p key={`n${i}`}>{l}</p>)}</div>
    </div>
    <div className="pr-tools"><button className={raw ? "" : "on"} onClick={() => setRaw(false)}>Structured</button><button className={raw ? "on" : ""} onClick={() => setRaw(true)}>Source</button></div>
    {raw ? <pre className="pr-raw">{text}</pre> : body.map((s, i) => {
      const [t, sub] = TITLE[s.key] ?? [human(s.key), ""];
      return <Reveal as="section" key={s.key} className={`pr-sec ${s.key}`}>
        <header><span className="pr-n mono">§{String(i + 1).padStart(2, "0")}</span><div><h3>{t}</h3>{sub && <p>{sub}</p>}<code className="mono">{s.key}</code></div></header>
        {s.notes.length > 0 && <aside className="pr-note">{s.notes.map((l, j) => <p key={j}>{l}</p>)}</aside>}
        <div className="pr-sec-b">
          {s.key === "amendments" ? <>{s.comment && <p className="pr-cmt"><span aria-hidden>#</span> {s.comment}</p>}<Amendments node={s} status={status} /></>
            : s.value != null ? <><p className="pr-quote">{typeof s.value === "string" ? s.value : <V v={s.value} />}</p>{s.comment && <p className="pr-cmt"><span aria-hidden>#</span> {s.comment}</p>}</>
            : <>{s.comment && <p className="pr-cmt"><span aria-hidden>#</span> {s.comment}</p>}{s.children.map((c, j) => <Row key={j} n={c} />)}</>}
        </div>
      </Reveal>;
    })}
  </div>;
}
