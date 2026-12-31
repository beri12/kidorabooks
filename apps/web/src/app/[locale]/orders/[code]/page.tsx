import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelMyOrder, checkPayment, confirmReceived, payOnline, sendTransfer } from "@/app/actions/shop";
import { fmt, formatDate, formatMoney, formatPhone, isLocale, type OrderData, tr } from "@kidora/shared";
import { page } from "@/lib/api";
import { getDict } from "@/i18n";
import { ActionForm, Field } from "@/components/form";
import { Celebration, Copy, Reveal, Tracker } from "@/components/order-parts";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params, searchParams }: PageProps<"/[locale]/orders/[code]">) {
  const { locale, code } = await params, sp = await searchParams;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale), o = await page<OrderData>(`/orders/${encodeURIComponent(code)}`, { orderToken: typeof sp.t === "string" ? sp.t : undefined }), parcels = o.parcels;
  const money = (n: number) => formatMoney(n, o.currency, locale);
  const prepaid = o.paymentProvider !== "cod", waiting = o.status === "pending_payment";
  const steps = [t.order.steps.placed, ...(prepaid ? [t.order.steps.paid] : []), t.order.steps.confirmed, t.order.steps.shipped, t.order.steps.delivered];
  const stage = (s: string) => (waiting ? 0 : { pending: 0, confirmed: 1, shipped: 2, delivered: 3 }[s] ?? 0) + (prepaid && !waiting ? 1 : 0);
  const auth = <><input type="hidden" name="code" value={o.code} /><input type="hidden" name="t" value={o.token} /></>;
  const problem = sp.gateway === "1" && waiting;

  return (
    <div className="wrap max-w-4xl pt-6">
      {sp.new === "1" && (waiting || (o.status === "confirmed" && parcels.every((p) => p.status === "pending"))) ? <Celebration title={t.order.thanks} lead={fmt(t.order.thanksLead, { c: o.code })} /> : <h1 className="mb-5 text-3xl font-extrabold">{fmt(t.order.title, { c: o.code })}</h1>}
      <p className="mb-6 flex flex-wrap gap-2"><span className={`tag ${o.status === "cancelled" ? "bg-rose text-white" : waiting ? "bg-gold" : "bg-purple text-white"}`}>{t.order.status[o.status]}</span><span className="tag bg-cotton">{t.order.paymentState[o.paymentState]}</span></p>
      {problem && <p role="alert" className="mb-5 rounded-xl bg-rose/10 px-4 py-3 font-semibold text-rose">{t.errors.gateway}</p>}

      {waiting && o.paymentProvider === "bank_transfer" && o.paymentState === "unpaid" && (
        <section className="card mb-6 border-2 !border-gold">
          <p className="text-lg font-semibold">{fmt(t.order.bankLead, { t: money(o.total), c: o.code })}</p>
          <ul className="my-4 grid gap-3">{o.accounts.map((a) => <li key={a.accountNumber} className="flex flex-wrap items-center gap-3 rounded-xl bg-cotton p-4"><span className="flex-1 basis-52"><span className="block font-semibold">{a.bank}</span><span className="block font-display text-xl font-bold tabular-nums">{a.accountNumber}</span><span className="text-soft">{a.accountName}</span></span><Copy value={a.accountNumber} /></li>)}</ul>
          <ActionForm action={sendTransfer} submit={t.order.sendRef} className="grid gap-4">{auth}<Field name="reference" label={t.order.bankRef} hint={t.order.bankRefHint} required autoCapitalize="characters" autoComplete="off" /><Field name="receipt" type="file" accept="image/jpeg,image/png,image/webp" label={t.order.receipt} /></ActionForm>
          {o.expiresAt && <p className="hint">{fmt(t.order.expires, { d: formatDate(o.expiresAt, locale) })}</p>}
        </section>
      )}
      {waiting && o.paymentProvider === "telebirr" && (
        <section className="card mb-6 grid gap-4"><ActionForm action={payOnline} submit={t.order.payNow} submitClass="btn-main w-full">{auth}</ActionForm>{o.attempts > 0 && <ActionForm action={checkPayment} submit={t.order.checkPay} submitClass="btn-line w-full">{auth}</ActionForm>}</section>
      )}
      {!prepaid && o.status === "confirmed" && <p className="mb-6 rounded-xl bg-gold/25 px-4 py-3 font-semibold">{fmt(t.order.codLead, { t: money(o.total) })}</p>}

      <div className="grid gap-5">
        {parcels.map((s) => (
          <section key={s.id} className="card">
            <h2 className="mb-4 text-lg">{fmt(t.order.parcelFrom, { s: s.seller })}</h2>
            {s.status !== "cancelled" && <Tracker steps={steps} done={stage(s.status)} label={s.seller} />}
            <ul className="mt-5 divide-y divide-line">{s.items.map((i) => <li key={i.id} className="flex justify-between gap-4 py-2"><span>{i.title} × {i.quantity}{s.status === "delivered" && <> · <Link href={`/${locale}/books/${encodeURIComponent(i.slug)}#reviews`} className="font-semibold text-purple underline underline-offset-4">{t.reviews.write}</Link></>}</span><span className="whitespace-nowrap font-semibold">{money(i.unitPrice * i.quantity)}</span></li>)}</ul>
            {s.status === "shipped" && prepaid && <ActionForm action={confirmReceived} submit={t.order.received} submitClass="btn-deep btn-sm mt-3">{auth}<input type="hidden" name="shipmentId" value={s.id} /></ActionForm>}
          </section>
        ))}
        <div className="grid gap-5 sm:grid-cols-2">
          <section className="card"><h2 className="mb-2 text-lg">{t.order.deliverTo}</h2><p className="font-semibold">{o.recipientName}</p><p>{formatPhone(o.recipientPhone)}</p><p>{o.addressLine}{o.landmark && ` · ${o.landmark}`}</p><p>{tr(o.locationLabel, locale)}</p><p className="text-soft">{fmt(t.checkout.arrives, { a: o.etaMinDays, b: o.etaMaxDays })}</p></section>
          <section className="card"><h2 className="mb-2 text-lg">{t.order.payment}</h2><p className="mb-2">{(t.checkout.pay as Record<string, string>)[o.paymentProvider]}</p><dl className="grid gap-1"><div className="flex justify-between"><dt>{t.cart.subtotal}</dt><dd>{money(o.itemsTotal)}</dd></div><div className="flex justify-between"><dt>{t.checkout.delivery}</dt><dd>{o.deliveryFee ? money(o.deliveryFee) : t.book.free}</dd></div><div className="flex justify-between border-t border-line pt-2 font-display text-xl font-bold"><dt>{t.checkout.total}</dt><dd>{money(o.total)}</dd></div></dl></section>
        </div>
        <section className="card"><h2 className="mb-3 text-lg">{t.order.history}</h2><ol className="grid gap-2">{o.events.map((e) => <li key={e.id} className="flex flex-wrap justify-between gap-x-4"><span>{t.order.events[e.kind] ?? e.kind}{e.kind === "transfer_rejected" && e.note ? `: ${e.note}` : ""}</span><time dateTime={e.createdAt} className="text-soft">{formatDate(e.createdAt, locale)}</time></li>)}</ol></section>
        {o.canCancel && <Reveal label={t.order.cancel}><span className="font-semibold">{t.order.cancelSure}</span><ActionForm action={cancelMyOrder} submit={t.order.yesCancel} submitClass="btn btn-sm bg-rose text-white">{auth}</ActionForm></Reveal>}
      </div>
    </div>
  );
}
