import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { logout } from "@/app/actions/auth";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { getDict } from "@/i18n";
import { fmt, formatDate, isLocale } from "@/i18n/config";
import { requirePage } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { Icon } from "@/components/icons";

export default async function Page({ params }: PageProps<"/[locale]/account">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const v = await requirePage(locale, "/account"), t = getDict(locale);
  const mine = await (await getDb()).select().from(orders).where(eq(orders.userId, v.id)).orderBy(desc(orders.createdAt)).limit(50);
  return (
    <div className="wrap max-w-3xl pt-8">
      <div className="flex flex-wrap items-center gap-3"><div className="mr-auto"><h1 className="text-3xl font-extrabold">{fmt(t.auth.hello, { n: v.name })}</h1><p className="text-soft">{formatPhone(v.phone)}</p></div>
        {v.role === "admin" && <Link className="btn-green btn-sm" href={`/${locale}/admin`}>{t.nav.admin}</Link>}
        <Link className="btn-line btn-sm" href={`/${locale}/${v.seller?.status === "approved" ? "seller" : "sell"}`}>{v.seller?.status === "approved" ? t.nav.sellerHub : t.nav.sell}</Link>
        <form action={logout}><input type="hidden" name="locale" value={locale} /><button className="btn-line btn-sm">{t.nav.signOut}</button></form></div>
      <h2 className="mb-4 mt-10 text-2xl">{t.track.mine}</h2>
      {mine.length ? <ul className="grid gap-3">{mine.map((o) => <li key={o.id}><Link href={`/${locale}/orders/${o.code}`} className="card group flex items-center gap-4 transition-colors hover:border-green"><span className="flex-1"><span className="block font-semibold">{o.code}</span><span className="text-sm text-soft">{formatDate(o.createdAt, locale)} · {t.order.status[o.status]}</span></span><span className="font-display text-lg font-bold">{formatMoney(o.total, o.currency, locale)}</span><Icon name="right" className="transition-transform group-hover:translate-x-1" /></Link></li>)}</ul>
        : <div className="rounded-3xl bg-cotton p-10 text-center"><p>{t.track.none}</p><Link href={`/${locale}/books`} className="btn-main mt-4">{t.cart.browse}</Link></div>}
    </div>
  );
}
