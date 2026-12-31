/**
 * Tibeb: the woven border on Ethiopian cotton. One small generator draws every pattern
 * in the app (covers, bands, progress), so they all read as the same cloth.
 */
export function hashSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Thread index at (x, y): 0 is bare cotton, 1–3 are coloured threads. */
export function thread(x: number, y: number, rows: number, seed: number) {
  const period = [12, 14, 16, 18][seed % 4]!;
  const mid = (rows - 1) / 2;
  const dx = Math.abs((((x % period) + period) % period) - period / 2);
  const d = dx + Math.abs(y - mid) * (1 + ((seed >>> 3) % 2));
  const step = 2 + ((seed >>> 5) % 2);
  const ring = Math.floor(d / step);
  if ((seed >>> 7) % 3 === 0 && (x + y) % 2 && ring % 2) return 0;
  return (ring + (seed >>> 9)) % 4;
}

/** SVG path data per thread colour, in cell units. */
export function weavePaths(cols: number, rows: number, seed: number): [string, string, string] {
  const out: [string, string, string] = ["", "", ""];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; ) {
      const t = thread(x, y, rows, seed);
      let run = 1;
      while (x + run < cols && thread(x + run, y, rows, seed) === t) run++;
      if (t) out[(t - 1) as 0 | 1 | 2] += `M${x} ${y}h${run}v1h-${run}z`;
      x += run;
    }
  }
  return out;
}

export const COVERS = [
  { ground: "#4f1ca3", ink: "#ffffff", threads: ["#f7b928", "#e9defc", "#ff7fab"] },
  { ground: "#f7b928", ink: "#24104f", threads: ["#b01e52", "#24104f", "#6425c9"] },
  { ground: "#2a0a5e", ink: "#ffffff", threads: ["#f7b928", "#b79af0", "#ffffff"] },
  { ground: "#b01e52", ink: "#ffffff", threads: ["#f7b928", "#ffffff", "#2a0a5e"] },
  { ground: "#ece4fb", ink: "#1d1033", threads: ["#6425c9", "#b01e52", "#f7b928"] },
  { ground: "#155e75", ink: "#ffffff", threads: ["#f7b928", "#c5ecf3", "#ff9dbd"] },
  { ground: "#c9b3f5", ink: "#24104f", threads: ["#4f1ca3", "#ffffff", "#b01e52"] },
] as const;
export const coverStyle = (seed: number) => COVERS[seed % COVERS.length]!;
