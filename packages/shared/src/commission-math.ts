/** Shared by the server (what we charge) and the calculators (what we promise). */
export const commissionAmount = (minor: number, bps: number) => Math.round((minor * bps) / 10_000);
