import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { listings } from "@/db/schema";
import { getDict } from "@/i18n";
import { fmt, isLocale, tr } from "@/i18n/config";
import { bestSellers, facets, latestBooks, type BookCardData } from "@/lib/catalog";
import { activeCommissionRules, resolveCommissionBps } from "@/lib/commission";
import { loadDelivery } from "@/lib/delivery";
import { formatMoney } from "@/lib/money";
import { coverStyle } from "@/lib/tibeb";
import { BookCard } from "@/components/book-card";
import { AgeSlider, DeliveryEstimator, EarningsCalculator } from "@/components/home-widgets";
import { TibebBand } from "@/components/motion";
import { Rail } from "@/components/rail";
import { Shelf } from "@/components/shelf";

const GLYPH: Record<string, string> = { am: "አ", en: "A", om: "Aa", ti: "ቐ", so: "So", gez: "ግ", ar: "ع", fr: "É" };

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale), db = await getDb(), L = (p: string) => `/${locale}${p}`;
  const cheap = 60_000;
  const f = await facets(db);
  const [latest, best, rare, under, rules, delivery, ...byLang] = await Promise.all([
    latestBooks(db, 16), bestSellers(db), latestBooks(db, 12, eq(listings.condition, "rare")), latestBooks(db, 12, and(eq(listings.currency, "ETB"), lt(listings.price, cheap))),
    activeCommissionRules(db), loadDelivery(db, "ETB"), ...f.langs.slice(0, 3).map((l) => latestBooks(db, 12, eq(listings.language, l.language))),
  ]);
  const bps = resolveCommissionBps(rules, { sellerId: "", sellerType: "individual", categoryId: "" });
  const langName = (l: string) => (t.langs as Record<string, string>)[l] ?? l;

  // A book can sit in several rows, but only one of them may own its page transition.
  const seen = new Set<string>();
  const rail = (title: string, href: string, books: BookCardData[], ranked = false) => books.length > 0 && (
    <Rail key={title} title={title} href={href}>
      {books.map((b, i) => {
        const first = !seen.has(b.id);
        seen.add(b.id);
        return <li key={b.id} className="w-36 sm:w-44"><BookCard book={b} morph={first} rank={ranked ? i + 1 : undefined} /></li>;
      })}
    </Rail>
  );
  const rails = [
    rail(t.home.best, L("/books"), best.length > 2 ? best : [], true), rail(t.home.latest, L("/books"), latest),
    ...f.langs.slice(0, 3).map((l, i) => rail(fmt(t.home.inLang, { l: langName(l.language) }), L(`/books?lang=${l.language}`), (byLang[i]?.length ?? 0) > 2 ? byLang[i]! : [])),
    rail(t.home.rareRail, L("/books?cond=rare"), rare), rail(fmt(t.home.under, { m: formatMoney(cheap, "ETB", locale) }), L(`/books?max=${cheap / 100}`), under),
  ].filter(Boolean);

  return (
    <>
      <section className="overflow-hidden bg-deep text-white">
        <div className="wrap pt-7 sm:pt-10">
          <h1 className="max-w-3xl text-3xl font-extrabold sm:text-5xl">{t.home.title}</h1>
          <p className="mt-3 max-w-xl text-lg text-white/85">{t.home.lead}</p>
          {latest.length > 0 && <p className="mt-4 text-sm font-semibold text-meskel">{t.home.shelfHint}</p>}
        </div>
        <Shelf books={latest} />
      </section>
      <TibebBand />

      <div className="wrap mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[210px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav aria-label={t.home.shopCat} className="sticky top-36">
            <p className="mb-2 font-display text-lg font-bold">{t.home.shopCat}</p>
            <ul>{f.cats.map((c) => <li key={c.id}><Link href={L(`/books?cat=${c.slug}`)} className="block rounded-lg py-1.5 transition-[padding,background-color] duration-200 hover:bg-cotton hover:pl-3 hover:text-green">{tr(c.name, locale)}</Link></li>)}</ul>
          </nav>
        </aside>
        <div className="grid min-w-0 grid-cols-1 gap-14">
          {rails.slice(0, 2)}
          <section>
            <h2 className="mb-4 text-xl sm:text-2xl">{t.home.readIn}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {f.langs.slice(0, 6).map((l, i) => {
                const c = coverStyle(i);
                return (
                  <li key={l.language}><Link href={L(`/books?lang=${l.language}`)} style={{ background: c.ground, color: c.ink }} className="group relative flex h-32 flex-col justify-end overflow-hidden rounded-2xl p-3 transition-transform duration-300 hover:-translate-y-1 active:scale-95">
                    <span aria-hidden className="absolute -right-1 -top-5 font-display text-8xl font-extrabold transition-transform duration-500 ease-(--ease-spring) group-hover:-rotate-12 group-hover:scale-125" style={{ color: c.threads[0] }}>{GLYPH[l.language] ?? l.language}</span>
                    <span className="relative font-bold">{langName(l.language)}</span><span className="relative text-sm">{l.n === 1 ? t.browse.one : fmt(t.home.booksCount, { n: l.n })}</span>
                  </Link></li>
                );
              })}
            </ul>
          </section>
          {rails.slice(2, 4)}
          <section className="rise rounded-3xl bg-cotton p-5 sm:p-8"><AgeSlider book={latest[1] ?? { title: "ኪዶራ", author: "Kidora" }} /></section>
          {rails.slice(4)}
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="rise rounded-3xl border border-line p-5 sm:p-8"><DeliveryEstimator data={delivery} /></section>
            <section className="rise rounded-3xl bg-indigo p-5 text-white sm:p-8"><EarningsCalculator bps={bps} /></section>
          </div>
        </div>
      </div>
    </>
  );
}
