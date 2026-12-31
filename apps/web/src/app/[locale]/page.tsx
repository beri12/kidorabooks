import Link from "next/link";
import { notFound } from "next/navigation";
import { fmt, formatMoney, isLocale, tr, type BookCardData, type DeliveryData, type HomeData } from "@kidora/shared";
import { getDict } from "@/i18n";
import { api, getCategories } from "@/lib/api";
import { coverStyle } from "@/lib/tibeb";
import { BookCard } from "@/components/book-card";
import { Cover } from "@/components/cover";
import { HeroWords } from "@/components/hero-words";
import { AgeSlider, DeliveryEstimator, EarningsCalculator } from "@/components/home-widgets";
import { TibebBand } from "@/components/motion";
import { Rail } from "@/components/rail";
import { Recent } from "@/components/recent";
import { Shelf } from "@/components/shelf";

const GLYPH: Record<string, string> = { am: "አ", en: "A", om: "Aa", ti: "ቐ", so: "So", gez: "ግ", ar: "ع", fr: "É" };

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale), L = (p: string) => `/${locale}${p}`;
  const [h, cats, delivery] = await Promise.all([api<HomeData>("/home"), getCategories(), api<DeliveryData>("/delivery")]);
  const langName = (l: string) => (t.langs as Record<string, string>)[l] ?? l;
  const cheap = fmt(t.home.under, { m: formatMoney(h.underPrice, "ETB", locale) }), cheapHref = L(`/books?max=${h.underPrice / 100}`);

  // A book can sit in several rows, but only one of them may own its page transition.
  const seen = new Set<string>();
  const rail = (title: string, href: string, books: BookCardData[], ranked = false) => books.length > 0 && (
    <Rail key={title} title={title} href={href}>
      {books.map((b, i) => {
        const first = !seen.has(b.id);
        seen.add(b.id);
        return <li key={b.id} className={ranked ? "w-48 pl-12 sm:w-58 sm:pl-14" : "w-36 sm:w-44"}><BookCard book={b} morph={first} rank={ranked ? i + 1 : undefined} /></li>;
      })}
    </Rail>
  );
  const rails = [
    rail(t.home.best, L("/books?sort=bestselling"), h.best.length > 2 ? h.best : [], true), rail(t.home.latest, L("/books"), h.latest),
    rail(t.home.topRated, L("/books?sort=rating"), h.topRated.length > 2 ? h.topRated : []),
    ...h.languages.map((l) => rail(fmt(t.home.inLang, { l: langName(l.language) }), L(`/books?lang=${l.language}`), l.books.length > 2 ? l.books : [])),
    rail(t.home.rareRail, L("/books?cond=rare"), h.rare), rail(cheap, cheapHref, h.under),
  ].filter(Boolean);
  const doors = ([[t.home.best, L("/books?sort=bestselling"), h.best], [cheap, cheapHref, h.under], [t.home.rareRail, L("/books?cond=rare"), h.rare], [t.home.topRated, L("/books?sort=rating"), h.topRated]] as const).filter(([, , b]) => b.length > 2);

  return (
    <>
      <section className="overflow-hidden bg-white">
        <div className="wrap pt-7 sm:pt-10">
          <h1 className="max-w-3xl text-3xl font-extrabold sm:text-5xl">{t.home.title}</h1>
          <HeroWords template={t.home.heroLine} words={h.languages.map((l) => langName(l.language))} />
          {h.latest.length > 0 && <p className="mt-3 text-sm text-soft">{t.home.shelfHint}</p>}
        </div>
        <Shelf books={h.latest} />
      </section>
      <TibebBand />

      <div className="wrap mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[210px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav aria-label={t.home.shopCat} className="sticky top-36">
            <p className="mb-2 font-display text-lg font-bold">{t.home.shopCat}</p>
            <ul>{cats.map((c) => <li key={c.id}><Link href={L(`/books?cat=${c.slug}`)} className="block rounded-lg py-1.5 transition-[padding,background-color] duration-200 hover:bg-cotton hover:pl-3 hover:text-purple">{tr(c.name, locale)}</Link></li>)}</ul>
          </nav>
        </aside>
        <div className="grid min-w-0 grid-cols-1 gap-14">
          {doors.length > 1 && (
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              {doors.map(([title, href, books]) => (
                <li key={title}><Link href={href} className="fan-link flex h-full flex-col justify-between gap-5 overflow-hidden rounded-2xl bg-cotton p-4 transition-colors hover:bg-line active:scale-[.98] sm:p-5">
                  <span className="font-display text-lg font-bold leading-snug">{title}</span>
                  <span className="fan block">{books.slice(0, 3).map((b, i) => <span key={b.id} style={{ "--n": i - 1 } as React.CSSProperties}><Cover book={b} /></span>)}</span>
                </Link></li>
              ))}
            </ul>
          )}
          {rails.slice(0, 2)}
          <section>
            <h2 className="mb-4 text-xl sm:text-2xl">{t.home.readIn}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {h.languages.map((l, i) => {
                const c = coverStyle(i);
                return (
                  <li key={l.language}><Link href={L(`/books?lang=${l.language}`)} style={{ background: c.ground, color: c.ink }} className="group relative flex h-32 flex-col justify-end overflow-hidden rounded-2xl p-3 transition-transform duration-300 hover:-translate-y-1 active:scale-95">
                    <span aria-hidden className="absolute -right-1 -top-5 font-display text-8xl font-extrabold transition-transform duration-500 ease-(--ease-spring) group-hover:-rotate-12 group-hover:scale-125" style={{ color: c.threads[0] }}>{GLYPH[l.language] ?? l.language}</span>
                    <span className="relative font-bold">{langName(l.language)}</span><span className="relative text-sm">{l.count === 1 ? t.browse.one : fmt(t.home.booksCount, { n: l.count })}</span>
                  </Link></li>
                );
              })}
            </ul>
          </section>
          {rails.slice(2, 4)}
          <section className="rise rounded-3xl bg-cotton p-5 sm:p-8"><AgeSlider book={h.latest[1] ?? { title: "ኪዶራ", author: "Kidora" }} /></section>
          {rails.slice(4)}
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="rise rounded-3xl border border-line p-5 sm:p-8"><DeliveryEstimator data={delivery} /></section>
            <section className="rise on-purple rounded-3xl bg-night p-5 text-white sm:p-8"><EarningsCalculator bps={h.commissionBps} /></section>
          </div>
          <Recent />
        </div>
      </div>
    </>
  );
}
