// Chapter navigation for long narrative pages: a fixed rail on wide screens, a sticky horizontal bar below 1100 px.
// Portalled to <body> because <main> animates with a transform (which would capture position: fixed).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function ChapterNav({ items, startAfter }: { items: [string, string][]; startAfter?: string }) {
  const [on, setOn] = useState<string | null>(null);
  const [show, setShow] = useState(!startAfter);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setOn(e.target.id)), { rootMargin: "-40% 0px -55% 0px" });
    const seen = new Set<string>();
    const scan = () => items.forEach(([id]) => { const el = document.getElementById(id); if (el && !seen.has(id)) { seen.add(id); io.observe(el); } });
    scan();
    const mo = new MutationObserver(scan); mo.observe(document.body, { childList: true, subtree: true });
    const vis = () => { const el = startAfter ? document.getElementById(startAfter) : null; setShow(!el || el.getBoundingClientRect().bottom < 80); };
    vis(); addEventListener("scroll", vis, { passive: true });
    return () => { io.disconnect(); mo.disconnect(); removeEventListener("scroll", vis); };
  }, [items, startAfter]);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const i = items.findIndex(([id]) => id === on);
  return createPortal(<>
    <nav className={`cn-rail ${show ? "show" : ""}`} aria-label="Chapters">{items.map(([id, label], k) =>
      <button key={id} className={on === id ? "on" : ""} aria-current={on === id ? "step" : undefined} onClick={() => go(id)}>
        <i aria-hidden /><span className="mono">{String(k + 1).padStart(2, "0")}</span><b>{label}</b></button>)}</nav>
    <nav className={`cn-bar ${show ? "show" : ""}`} aria-label="Chapters">
      <span className="cn-prog" style={{ transform: `scaleX(${i < 0 ? 0 : (i + 1) / items.length})` }} aria-hidden />
      {items.map(([id, label], k) => <button key={id} className={on === id ? "on" : ""} aria-current={on === id ? "step" : undefined} onClick={() => go(id)}>
        <span className="mono">{String(k + 1).padStart(2, "0")}</span>{label}</button>)}</nav>
  </>, document.body);
}
