// Geographic helpers shared by the atlas, the hero and the storm replay.
import { MapSite } from "./data";
import { layerURL } from "./explore";

export type LonLat = [number, number];

/** Image fraction (u right, v down) -> lon/lat by bilinear interpolation of the footprint corners (UL, UR, LR, LL). */
export function uvToLonLat(m: MapSite, u: number, v: number): LonLat {
  const [ul, ur, lr, ll] = m.coordinates;
  const top = [ul[0] + (ur[0] - ul[0]) * u, ul[1] + (ur[1] - ul[1]) * u];
  const bot = [ll[0] + (lr[0] - ll[0]) * u, ll[1] + (lr[1] - ll[1]) * u];
  return [top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v];
}
export const fmtLL = ([lon, lat]: LonLat, d = 4) => `${Math.abs(lat).toFixed(d)}°${lat >= 0 ? "N" : "S"} ${Math.abs(lon).toFixed(d)}°${lon >= 0 ? "E" : "W"}`;

/** Great-circle distance in km. */
export function km(a: LonLat, b: LonLat) {
  const R = 6371, r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** Distance from a point to the footprint polygon edge (0 inside). Planar approximation, adequate at this scale. */
export function kmToFootprint(p: LonLat, m: MapSite) {
  const c = m.coordinates as LonLat[];
  const inside = (() => { let s = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    if ((c[i][1] > p[1]) !== (c[j][1] > p[1]) && p[0] < ((c[j][0] - c[i][0]) * (p[1] - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) s = !s; } return s; })();
  if (inside) return 0;
  let best = Infinity;
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, km(p, [a[0] + t * dx, a[1] + t * dy]));
  }
  return best;
}
export const centroid = (m: MapSite): LonLat => [m.coordinates.reduce((a, c) => a + c[0], 0) / 4, m.coordinates.reduce((a, c) => a + c[1], 0) / 4];

/** Footprint width in km and a round scale-bar length (≈ ¼ of the width). */
export function scaleBar(m: MapSite) {
  const [ul, ur] = m.coordinates, w = km(ul as LonLat, ur as LonLat);
  const bar = [20, 10, 5, 2, 1].find((b) => b <= w / 4) ?? 1;
  return { widthKm: w, bar, frac: bar / w };
}

/** Responsive sources for a layer: the standard web PNG plus any full-resolution WebP variants listed in maps.json
 *  (written by `build_web_data.py --hd`). Never upscales: only variants that exist are offered. */
export function layerSrc(m: MapSite & { hd?: Record<string, number[]> }, st: string, file: string) {
  const src = layerURL(st, file), ws = m.hd?.[file];
  const baseW = Math.ceil(m.shape[1] / Math.ceil(Math.max(...m.shape) / 1100));
  if (!ws?.length) return { src, srcSet: undefined as string | undefined, maxW: baseW, hd: false };
  const stem = file.replace(/\.png$/, "");
  return { src, srcSet: [`${src} ${baseW}w`, ...ws.map((w) => `${layerURL(st, `hd/${stem}_${w}.webp`)} ${w}w`)].join(", "), maxW: Math.max(...ws), hd: true };
}

/** Saffir–Simpson category from 1-min sustained wind (kt), as used by NHC. */
export const ssCategory = (kt: number) => (kt >= 137 ? "Category 5" : kt >= 113 ? "Category 4" : kt >= 96 ? "Category 3" : kt >= 83 ? "Category 2"
  : kt >= 64 ? "Category 1" : kt >= 34 ? "Tropical storm" : "Tropical depression");
