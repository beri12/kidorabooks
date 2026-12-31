import { withdraw } from "@/app/actions/seller";
import { fmt, formatDate, formatMoney, type SellerMoney } from "@kidora/shared";
import { api } from "@/lib/api";
import { sellerPage } from "@/lib/page-guards";
import { ActionForm, Field } from "@/components/form";
import { RollingMoney } from "@/components/motion";

export default async function Page({ params }: PageProps<"/[locale]/seller">) {
  const { locale, t } = await sellerPage(params, "/seller"), b = await api<SellerMoney>("/seller/money"), list = b.payouts;
  return (
    <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
      <section className="rounded-3xl bg-deep p-6 text-white sm:p-8">
        <p>{t.hub.available}</p><RollingMoney value={b.available} className="font-display text-5xl font-extrabold text-gold" />
        <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4"><div><dt>{t.hub.pending}</dt><dd className="font-display text-2xl font-bold">{formatMoney(b.pending, "ETB", locale)}</dd><dd className="text-sm text-white/80">{fmt(t.hub.pendingHint, { n: b.payoutHoldDays })}</dd></div><div><dt>{t.hub.earned}</dt><dd className="font-display text-2xl font-bold">{formatMoney(b.earned, "ETB", locale)}</dd></div></dl>
      </section>
      <section className="card"><h2 className="mb-4 text-xl">{t.hub.withdraw}</h2><ActionForm action={withdraw} submit={t.hub.withdraw} className="grid gap-4" success={t.hub.payoutStatus.requested}><Field name="amount" label={t.hub.amount} inputMode="decimal" required hint={fmt(t.hub.minimum, { m: formatMoney(b.minPayout, "ETB", locale) })} /></ActionForm></section>
      <section className="md:col-span-2"><h2 className="mb-3 text-xl">{t.hub.payouts}</h2>{list.length ? <ul className="divide-y divide-line">{list.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3"><span className="font-display text-lg font-bold">{formatMoney(p.amount, p.currency, locale)}</span><span className="tag bg-cotton">{t.hub.payoutStatus[p.status]}</span><span className="text-soft">{formatDate(p.createdAt, locale)}{(p.reference ?? p.note) && ` · ${p.reference ?? p.note}`}</span></li>)}</ul> : <p className="text-soft">{t.hub.noPayouts}</p>}</section>
    </div>
  );
}
