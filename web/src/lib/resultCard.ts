// Exportable result card (PNG). Every field is supplied by the caller from the actual selected configuration and result;
// missing values are omitted, never filled in. The card always states its provenance and its caveats.
export type CardRow = [label: string, value: string];
export type Card = {
  title: string; subtitle: string; kind: string;            // kind: provenance label, e.g. "Published result" / "Illustrative single run"
  config: CardRow[]; result: CardRow[]; caveats: string[]; link?: string; image?: HTMLCanvasElement | HTMLImageElement | null; imageCaption?: string;
};

const W = 1200, PAD = 56;
const INK = "#15221d", MUTED = "#4c5953", LINE = "#d5cebd", PAPER = "#f4f1e9", ACCENT = "#c4501c";

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" "); let line = "", yy = y;
  for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t; }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}

export async function renderCard(c: Card): Promise<Blob> {
  await document.fonts?.ready;
  const hasImg = !!c.image;
  const H = 1500;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ACCENT; ctx.fillRect(PAD, PAD, 40, 3);
  ctx.fillStyle = MUTED; ctx.font = "500 15px 'JetBrains Mono', monospace"; ctx.fillText("ECOREWIND · RESULT CARD", PAD + 54, PAD + 6);
  ctx.textAlign = "right"; ctx.fillText(c.kind.toUpperCase(), W - PAD, PAD + 6); ctx.textAlign = "left";
  ctx.fillStyle = INK; ctx.font = "500 46px Newsreader, Georgia, serif";
  let y = wrap(ctx, c.title, PAD, PAD + 70, W - 2 * PAD, 52);
  ctx.fillStyle = MUTED; ctx.font = "400 20px Inter, system-ui, sans-serif";
  y = wrap(ctx, c.subtitle, PAD, y + 4, W - 2 * PAD, 28) + 10;
  const col = (rows: CardRow[], x: number, w: number, y0: number, head: string) => {
    ctx.fillStyle = INK; ctx.fillRect(x, y0, w, 2);
    ctx.fillStyle = MUTED; ctx.font = "500 13px 'JetBrains Mono', monospace"; ctx.fillText(head, x, y0 + 26);
    let yy = y0 + 58;
    for (const [k, v] of rows) {
      ctx.fillStyle = MUTED; ctx.font = "500 12px 'JetBrains Mono', monospace"; ctx.fillText(k.toUpperCase(), x, yy);
      ctx.fillStyle = INK; ctx.font = "400 19px Inter, system-ui, sans-serif"; yy = wrap(ctx, v, x, yy + 24, w, 25);
      ctx.fillStyle = LINE; ctx.fillRect(x, yy - 8, w, 1); yy += 16;
    }
    return yy;
  };
  const half = (W - 2 * PAD - 40) / 2;
  let yImg = y;
  if (hasImg) {
    const im = c.image!, iw = (im as HTMLCanvasElement).width || (im as HTMLImageElement).naturalWidth, ih = (im as HTMLCanvasElement).height || (im as HTMLImageElement).naturalHeight;
    const s = Math.min(half / iw, 420 / ih), dw = iw * s, dh = ih * s;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(im, PAD + half + 40, y + 10, dw, dh);
    ctx.strokeStyle = LINE; ctx.strokeRect(PAD + half + 40, y + 10, dw, dh);
    if (c.imageCaption) { ctx.fillStyle = MUTED; ctx.font = "400 14px Inter, system-ui, sans-serif"; yImg = wrap(ctx, c.imageCaption, PAD + half + 40, y + dh + 36, half, 19); }
    else yImg = y + dh + 30;
  }
  const yA = col(c.config, PAD, half, y, "CONFIGURATION");
  const yB = hasImg ? col(c.result, PAD + half + 40, half, yImg + 10, "RESULT") : col(c.result, PAD + half + 40, half, y, "RESULT");
  y = Math.max(yA, yB) + 10;
  ctx.fillStyle = ACCENT; ctx.fillRect(PAD, y, W - 2 * PAD, 2);
  ctx.fillStyle = INK; ctx.font = "500 13px 'JetBrains Mono', monospace"; ctx.fillText("CAVEATS", PAD, y + 28);
  ctx.font = "400 16px Inter, system-ui, sans-serif"; ctx.fillStyle = MUTED; y += 56;
  for (const cv0 of c.caveats) y = wrap(ctx, "— " + cv0, PAD, y, W - 2 * PAD, 23) + 4;
  y += 16;
  ctx.fillStyle = MUTED; ctx.font = "400 13px 'JetBrains Mono', monospace";
  ctx.fillText(`Exported ${new Date().toISOString().replace("T", " ").slice(0, 19)} UTC (export time, not run time)`, PAD, y);
  if (c.link) { y += 22; ctx.fillText(c.link.length > 120 ? c.link.slice(0, 117) + "…" : c.link, PAD, y); }
  y += 40;
  // crop to content
  const out = document.createElement("canvas"); out.width = W; out.height = Math.min(H, y);
  out.getContext("2d")!.drawImage(cv, 0, 0);
  return new Promise((res) => out.toBlob((b) => res(b!), "image/png"));
}

export async function downloadCard(c: Card, name: string) {
  const blob = await renderCard(c);
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
