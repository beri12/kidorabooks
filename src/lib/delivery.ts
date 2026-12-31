import { and, eq } from "drizzle-orm";
import { deliveryRates, locations, type Translations } from "@/db/schema";
import type { Executor } from "@/db";

export type LocationNode = typeof locations.$inferSelect;
export type Rate = typeof deliveryRates.$inferSelect;
export { findRate, quoteDelivery, type Quote } from "./delivery-math";
export type DeliveryData = Awaited<ReturnType<typeof loadDelivery>>;

export async function loadDelivery(db: Executor, currency: string, country = "ET") {
  const nodes = await db.select().from(locations)
    .where(and(eq(locations.countryCode, country), eq(locations.active, true))).orderBy(locations.sort);
  const rates = await db.select().from(deliveryRates).where(eq(deliveryRates.currency, currency));
  return { nodes, rates };
}

/** "Bole, Addis Ababa" in every language both names have. */
export function locationLabel(locationId: string, nodes: LocationNode[]): Translations {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: LocationNode[] = [];
  for (let c = byId.get(locationId); c; c = c.parentId ? byId.get(c.parentId) : undefined) chain.push(c);
  return { en: chain.map((c) => c.name.en).join(", "), am: chain.map((c) => c.name.am ?? c.name.en).join("፣ ") };
}
