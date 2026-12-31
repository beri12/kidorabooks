import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { getDict } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { getViewer } from "@/lib/auth";
import { loadDelivery } from "@/lib/delivery";
import { listOffers } from "@/payments/registry";
import { Checkout, type Draft } from "@/components/checkout";

export async function generateMetadata({ params }: PageProps<"/[locale]/checkout">): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDict(locale).checkout.title, robots: { index: false } } : {};
}
export default async function Page({ params }: PageProps<"/[locale]/checkout">) {
  if (!isLocale((await params).locale)) notFound();
  const db = await getDb(), viewer = await getViewer();
  const [data, offers, last] = await Promise.all([
    loadDelivery(db, "ETB"), listOffers(db, { currency: "ETB", country: "ET", isAdmin: viewer?.role === "admin" }),
    viewer ? db.select().from(orders).where(eq(orders.userId, viewer.id)).orderBy(desc(orders.createdAt)).limit(1) : [],
  ]);
  const o = last[0], loc = o && data.nodes.find((n) => n.id === o.locationId);
  const prefill: Partial<Draft> = { ...(viewer ? { name: viewer.name, phone: viewer.phone.replace("+251", "0") } : {}), ...(o && loc?.parentId ? { region: loc.parentId, area: loc.id, address: o.addressLine, landmark: o.landmark ?? "" } : {}) };
  return <Checkout data={data} offers={offers} prefill={prefill} />;
}
