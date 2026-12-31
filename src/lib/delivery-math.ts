import type { LocationNode, Rate } from "./delivery";

/** Shared by the server and the live quotes in the browser, so both always agree. */
export type Quote = { fee: number; etaMinDays: number; etaMaxDays: number; codEnabled: boolean };

/** Walks up the tree until a location with its own rate is found. */
export function findRate(locationId: string, nodes: Pick<LocationNode, "id" | "parentId">[], rates: Rate[]): Rate | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let cur = byId.get(locationId);
  for (let hops = 0; cur && hops < 10; hops++) {
    const rate = rates.find((r) => r.locationId === cur!.id);
    if (rate) return rate;
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return null;
}

export function quoteDelivery(rate: Rate, itemsTotal: number, parcels: number): Quote {
  const free = rate.freeOver !== null && itemsTotal >= rate.freeOver;
  return {
    fee: free ? 0 : rate.baseFee + rate.extraParcelFee * Math.max(0, parcels - 1),
    etaMinDays: rate.etaMinDays,
    etaMaxDays: rate.etaMaxDays,
    codEnabled: rate.codEnabled,
  };
}
