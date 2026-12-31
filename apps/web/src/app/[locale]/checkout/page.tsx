import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, type CheckoutData, type DeliveryData } from "@kidora/shared";
import { getDict } from "@/i18n";
import { api, getMe } from "@/lib/api";
import { Checkout, type Draft } from "@/components/checkout";

export async function generateMetadata({ params }: PageProps<"/[locale]/checkout">): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDict(locale).checkout.title, robots: { index: false } } : {};
}
export default async function Page({ params }: PageProps<"/[locale]/checkout">) {
  if (!isLocale((await params).locale)) notFound();
  const [me, data, { offers, last }] = await Promise.all([getMe(), api<DeliveryData>("/delivery"), api<CheckoutData>("/checkout")]);
  const loc = last && data.nodes.find((n) => n.id === last.locationId);
  const prefill: Partial<Draft> = { ...(me ? { name: me.name, phone: me.phone.replace("+251", "0") } : {}), ...(loc?.parentId ? { region: loc.parentId, area: loc.id, address: last!.addressLine, landmark: last!.landmark ?? "" } : {}) };
  return <Checkout data={data} offers={offers} prefill={prefill} />;
}
