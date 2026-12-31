/**
 * Amharic spells the same sound with several letters (ሰ/ሠ, ሀ/ሐ/ኀ, አ/ዐ, ጸ/ፀ), and
 * readers mix them freely. Folding them lets "ፀሐይ" find "ጸሀይ".
 */
const SERIES: [from: number, to: number][] = [
  [0x1210, 0x1200], // ሐ → ሀ
  [0x1280, 0x1200], // ኀ → ሀ
  [0x1220, 0x1230], // ሠ → ሰ
  [0x12d0, 0x12a0], // ዐ → አ
  [0x1340, 0x1338], // ፀ → ጸ
];

export function foldText(input: string): string {
  let out = "";
  for (const ch of input.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()) {
    let c = ch.codePointAt(0)!;
    for (const [from, to] of SERIES) if (c >= from && c < from + 7) c = to + (c - from);
    if (c === 0x1203) c = 0x1200; // ሃ → ሀ
    if (c === 0x12a3) c = 0x12a0; // ኣ → አ
    out += String.fromCodePoint(c);
  }
  return out.replace(/['’`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export const buildSearchText = (parts: (string | null | undefined)[]) => foldText(parts.filter(Boolean).join(" "));
