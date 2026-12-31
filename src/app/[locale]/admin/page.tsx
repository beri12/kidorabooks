import Link from "next/link";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ledgerEntries, listings, orders, payments, payouts, sellers } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { adminPage } from "@/lib/page-guards";

export default async function Page({ params }: PageProps<"/[locale]/admin">) {
  const { locale, a } = await adminPage(params, "/admin"), db = await getDb();
  const n = (q: Promise<{ n: number }[]>) => q.then((r) => r[0]?.n ?? 0);
  const [s, l, tr, p, r, o, sales, com] = await Promise.all([
    n(db.select({ n: count() }).from(sellers).where(eq(sellers.status, "pending"))), n(db.select({ n: count() }).from(listings).where(eq(listings.status, "pending"))),
    n(db.select({ n: count() }).from(payments).where(eq(payments.status, "in_review"))), n(db.select({ n: count() }).from(payouts).where(inArray(payouts.status, ["requested", "approved"]))),
    n(db.select({ n: count() }).from(orders).where(eq(orders.paymentState, "refund_due"))), n(db.select({ n: count() }).from(orders)),
    db.select({ v: sql<string>`coalesce(sum(${orders.itemsTotal}), 0)` }).from(orders).where(and(eq(orders.paymentState, "paid"), eq(orders.currency, "ETB"))),
    db.select({ v: sql<string>`coalesce(-sum(${ledgerEntries.amount}), 0)` }).from(ledgerEntries).where(and(eq(ledgerEntries.kind, "commission"), eq(ledgerEntries.currency, "ETB"))),
  ]);
  const queue: [string, string, number][] = [[a.queue.sellers, "sellers", s], [a.queue.listings, "listings", l], [a.queue.transfers, "orders", tr], [a.queue.payouts, "payouts", p], [a.queue.refunds, "orders", r]];
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{queue.map(([label, href, c]) => <li key={label}><Link href={`/${locale}/admin/${href}`} className={`block h-full rounded-2xl p-5 transition-transform hover:-translate-y-1 ${c ? "bg-meskel" : "bg-cotton"}`}><span className="block font-display text-4xl font-extrabold">{c}</span>{label}</Link></li>)}</ul>
      <dl className="mt-8 flex flex-wrap gap-x-14 gap-y-5">{[[a.sales, formatMoney(Number(sales[0]!.v), "ETB", locale)], [a.commission, formatMoney(Number(com[0]!.v), "ETB", locale)], [a.ordersN, o]].map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="font-display text-3xl font-bold">{v}</dd></div>)}</dl>
    </>
  );
}
