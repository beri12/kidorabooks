import Link from "next/link";
import { type AdminOverview, formatMoney } from "@kidora/shared";
import { api } from "@/lib/api";
import { adminPage } from "@/lib/page-guards";

export default async function Page({ params }: PageProps<"/[locale]/admin">) {
  const { locale, a } = await adminPage(params, "/admin"), o = await api<AdminOverview>("/admin/overview");
  const queue: [string, string, number][] = [[a.queue.sellers, "sellers", o.sellers], [a.queue.listings, "listings", o.listings], [a.queue.transfers, "orders", o.transfers], [a.queue.payouts, "payouts", o.payouts], [a.queue.refunds, "orders", o.refunds]];
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{queue.map(([label, href, c]) => <li key={label}><Link href={`/${locale}/admin/${href}`} className={`block h-full rounded-2xl p-5 transition-transform hover:-translate-y-1 ${c ? "bg-gold" : "bg-cotton"}`}><span className="block font-display text-4xl font-extrabold">{c}</span>{label}</Link></li>)}</ul>
      <dl className="mt-8 flex flex-wrap gap-x-14 gap-y-5">{[[a.sales, formatMoney(o.sales, "ETB", locale)], [a.commission, formatMoney(o.commission, "ETB", locale)], [a.ordersN, o.orders]].map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="font-display text-3xl font-bold">{v}</dd></div>)}</dl>
    </>
  );
}
