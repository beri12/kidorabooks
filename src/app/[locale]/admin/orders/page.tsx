import Link from "next/link";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { adminOrder, adminParcel, decideTransfer } from "@/app/actions/admin";
import { getDb } from "@/db";
import { orders, payments, sellers, shipments } from "@/db/schema";
import { formatDate, tr } from "@/i18n/config";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { adminPage } from "@/lib/page-guards";
import { Do, NoteForm } from "@/components/admin-bits";

export default async function Page({ params }: PageProps<"/[locale]/admin/orders">) {
  const { locale, t, a } = await adminPage(params, "/admin/orders"), db = await getDb();
  const list = await db.select().from(orders).orderBy(sql`${orders.paymentState} in ('in_review', 'refund_due') desc`, sql`${orders.status} = 'confirmed' desc`, desc(orders.createdAt)).limit(100);
  if (!list.length) return <p className="text-soft">{a.none}</p>;
  const ids = list.map((o) => o.id);
  const parcels = await db.select({ s: shipments, seller: sellers.name }).from(shipments).innerJoin(sellers, eq(sellers.id, shipments.sellerId)).where(inArray(shipments.orderId, ids));
  const review = await db.select().from(payments).where(eq(payments.status, "in_review"));
  return <ul className="grid gap-4">{list.map((o) => {
    const mine = parcels.filter((p) => p.s.orderId === o.id), pay = review.find((p) => p.orderId === o.id), shipped = mine.some((p) => p.s.status === "shipped");
    const cancellable = (o.status === "pending_payment" || o.status === "confirmed") && o.paymentState !== "in_review" && mine.every((p) => p.s.status !== "delivered");
    return (
      <li key={o.id} className={`card ${pay || o.paymentState === "refund_due" ? "border-2 !border-meskel" : ""}`}>
        <div className="flex flex-wrap items-center gap-2"><Link href={`/${locale}/orders/${o.code}`} className="font-display text-lg font-bold underline-offset-4 hover:underline">{o.code}</Link><span className="tag bg-cotton">{t.order.status[o.status]}</span><span className="tag bg-cotton">{t.order.paymentState[o.paymentState]}</span><span className="text-soft">{(t.checkout.pay as Record<string, string>)[o.paymentProvider]} · {formatDate(o.createdAt, locale)}</span><strong className="ml-auto text-lg">{formatMoney(o.total, o.currency, locale)}</strong></div>
        <p className="mt-1">{o.recipientName} · {formatPhone(o.recipientPhone)} · {o.addressLine}{o.landmark && ` (${o.landmark})`}, {tr(o.locationLabel, locale)}</p>
        {pay && <div className="mt-4 grid gap-4 rounded-2xl bg-meskel/20 p-4 md:grid-cols-[1fr_260px]"><div><p>{a.ref}: <strong className="font-display text-xl">{pay.providerRef}</strong></p><p>{formatMoney(pay.amount, pay.currency, locale)}</p><p className="mt-1 text-sm">{a.checkBank}</p>{pay.receiptFileId && <a className="font-semibold text-green underline" target="_blank" href={`/api/files/${pay.receiptFileId}`}>{a.receipt}</a>}</div><div className="grid gap-3"><Do action={decideTransfer} submit={a.confirmTransfer} fields={{ id: pay.id, intent: "confirm" }} /><NoteForm action={decideTransfer} id={pay.id} intent="reject" submit={a.rejectTransfer} placeholder={a.refuseNote} danger /></div></div>}
        {o.paymentState === "refund_due" && <div className="mt-4 max-w-sm"><NoteForm action={adminOrder} id={o.id} intent="refund" submit={a.refund} placeholder={a.refundRef} /></div>}
        <ul className="mt-3 divide-y divide-line">{mine.map(({ s, seller }) => {
          const to = o.status === "confirmed" ? ({ pending: "confirmed", confirmed: "shipped", shipped: "delivered" } as Record<string, string>)[s.status] : undefined;
          return <li key={s.id} className="flex flex-wrap items-center gap-3 py-2"><span className="flex-1">{seller}</span><span className="tag bg-cotton">{t.hub.parcel[s.status]}</span>{to && <Do action={adminParcel} fields={{ shipmentId: s.id, to }} className="btn-line btn-sm" submit={to === "confirmed" ? a.accept : to === "shipped" ? a.ship : o.paymentProvider === "cod" ? a.deliverCod : a.deliver} />}</li>;
        })}</ul>
        {cancellable && <details className="mt-3"><summary className="font-semibold text-madder">{a.cancel}</summary><div className="mt-2 max-w-sm"><NoteForm action={adminOrder} id={o.id} intent="cancel" submit={a.cancel} placeholder={a.why} danger>{shipped && <label className="mt-2 flex items-center gap-2"><input type="checkbox" name="returned" value="1" required className="size-5" />{a.returned}</label>}</NoteForm></div></details>}
      </li>);
  })}</ul>;
}
