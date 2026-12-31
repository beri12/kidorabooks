import { and, eq } from "drizzle-orm";
import type { DeliveryData, LocationNode, Translations } from "@kidora/shared";
import { deliveryRates, locations } from "../db/schema.js";
import type { Executor } from "../db/index.js";

const rateColumns = {
  locationId: deliveryRates.locationId, baseFee: deliveryRates.baseFee, extraParcelFee: deliveryRates.extraParcelFee, freeOver: deliveryRates.freeOver,
  etaMinDays: deliveryRates.etaMinDays, etaMaxDays: deliveryRates.etaMaxDays, codEnabled: deliveryRates.codEnabled,
};

export async function loadDelivery(db: Executor, currency: string, country = "ET"): Promise<DeliveryData> {
  const nodes = await db.select({ id: locations.id, parentId: locations.parentId, name: locations.name }).from(locations)
    .where(and(eq(locations.countryCode, country), eq(locations.active, true))).orderBy(locations.sort);
  const rates = await db.select(rateColumns).from(deliveryRates).where(eq(deliveryRates.currency, currency));
  return { nodes, rates };
}

/** "Bole, Addis Ababa" in every language both names have. */
export function locationLabel(locationId: string, nodes: LocationNode[]): Translations {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: LocationNode[] = [];
  for (let c = byId.get(locationId); c; c = c.parentId ? byId.get(c.parentId) : undefined) chain.push(c);
  return { en: chain.map((c) => c.name.en).join(", "), am: chain.map((c) => c.name.am ?? c.name.en).join("፣ ") };
}
