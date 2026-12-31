import { moveParcel } from "@/app/actions/seller";
import { fmt, formatDate, formatMoney, type SellerParcel, tr } from "@kidora/shared";
import { api } from "@/lib/api";
import { sellerPage } from "@/lib/page-guards";
import { ActionForm } from "@/components/form";

export default async function Page({ params }: PageProps<"/[locale]/seller/orders">) {
  const { locale, t } = await sellerPage(params, "/seller/orders");
  const rows = await api<SellerParcel[]>("/seller/parcels");
  if (!rows.length) return <p className="rounded-3xl bg-cotton p-10 text-center">{t.hub.noOrders}</p>;
  return (
    <ul className="grid gap-4">{rows.map((s) => {
      const o = s.order, to = s.status === "pending" ? "confirmed" : s.status === "confirmed" ? "shipped" : null;
      return (
        <li key={s.id} className="card">
          <div className="flex flex-wrap items-center gap-3"><strong>{o.code}</strong><span className="tag bg-cotton">{t.hub.parcel[s.status]}</span><span className="text-soft">{formatDate(o.createdAt, locale)} · {tr(o.locationLabel, locale)}</span><span className="ml-auto font-semibold text-purple">{fmt(t.hub.youGet, { m: formatMoney(s.net, o.currency, locale) })}</span></div>
          <ul className="my-3">{s.items.map((i) => <li key={i.id}>{i.title} × {i.quantity}</li>)}</ul>
          {o.status === "pending_payment" ? <p className="text-soft">{t.hub.waitingPayment}</p> : to && o.status === "confirmed" && <ActionForm action={moveParcel} submit={to === "confirmed" ? t.hub.accept : t.hub.ship} submitClass="btn-deep btn-sm"><input type="hidden" name="shipmentId" value={s.id} /><input type="hidden" name="to" value={to} /></ActionForm>}
        </li>);
    })}</ul>
  );
}
