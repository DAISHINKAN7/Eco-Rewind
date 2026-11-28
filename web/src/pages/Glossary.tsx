import { GLOSSARY } from "../lib/glossary";

const GH = "https://github.com/DAISHINKAN7/EcoRewind2/blob/main/";

export default function Glossary() {
  const entries = Object.entries(GLOSSARY).sort((a, b) => a[1].term.localeCompare(b[1].term));
  return (
    <div className="page wrap">
      <header className="ev-head"><div className="eyebrow">Glossary</div>
        <h1>The words, as this project uses them.</h1>
        <p className="md-lead">Each definition describes what the term means in EcoRewind and links to the file that implements it. The same definitions
          appear when you hover or focus an underlined term anywhere on the site.</p></header>
      <dl className="gloss">{entries.map(([k, e]) => <div key={k} id={`g-${k}`} className="gloss-row">
        <dt>{e.term}</dt>
        <dd><p>{e.short}</p>{e.long && <p className="muted">{e.long}</p>}
          {e.src && <a className="chip mono" href={GH + e.src} target="_blank" rel="noreferrer">{e.src} ↗</a>}</dd></div>)}</dl>
    </div>
  );
}
