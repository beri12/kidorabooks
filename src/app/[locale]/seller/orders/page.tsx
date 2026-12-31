import { desc, eq, inArray } from "drizzle-orm";
import { moveParcel } from "@/app/actions/seller";
import { getDb } from "@/db";
import { orderItems, orders, shipments } from "@/db/schema";
import { fmt, formatDate, tr } from "@/i18n/config";
import { formatMoney } from "@/lib/money";
import { sellerPage } from "@/lib/page-guards";
import { ActionForm } from "@/components/form";

export default async function Page({ params }: PageProps<"/[locale]/seller/orders">) {
  const { locale, seller, t } = await sellerPage(params, "/seller/orders"), db = await getDb();
  const rows = await db.select({ s: shipments, o: orders }).from(shipments).innerJoin(orders, eq(orders.id, shipments.orderId)).where(eq(shipments.sellerId, seller.id)).orderBy(desc(orders.createdAt)).limit(100);
  const items = rows.length ? await db.select().from(orderItems).where(inArray(orderItems.shipmentId, rows.map((r) => r.s.id))) : [];
  if (!rows.length) return <p className="rounded-3xl bg-cotton p-10 text-center">{t.hub.noOrders}</p>;
  return (
    <ul className="grid gap-4">{rows.map(({ s, o }) => {
      const to = s.status === "pending" ? "confirmed" : s.status === "confirmed" ? "shipped" : null;
      return (
        <li key={s.id} className="card">
          <div className="flex flex-wrap items-center gap-3"><strong>{o.code}</strong><span className="tag bg-cotton">{t.hub.parcel[s.status]}</span><span className="text-soft">{formatDate(o.createdAt, locale)} · {tr(o.locationLabel, locale)}</span><span className="ml-auto font-semibold text-green">{fmt(t.hub.youGet, { m: formatMoney(s.itemsTotal - s.commissionTotal, o.currency, locale) })}</span></div>
          <ul className="my-3">{items.filter((i) => i.shipmentId === s.id).map((i) => <li key={i.id}>{i.title} × {i.quantity}</li>)}</ul>
          {o.status === "pending_payment" ? <p className="text-soft">{t.hub.waitingPayment}</p> : to && o.status === "confirmed" && <ActionForm action={moveParcel} submit={to === "confirmed" ? t.hub.accept : t.hub.ship} submitClass="btn-green btn-sm"><input type="hidden" name="shipmentId" value={s.id} /><input type="hidden" name="to" value={to} /></ActionForm>}
        </li>);
    })}</ul>
  );
}
