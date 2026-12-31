import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { fmt, isLocale, tr, type BookCardData, type BookData } from "@kidora/shared";
import { getDict } from "@/i18n";
import { getMe, page } from "@/lib/api";
import { CONDITION_STYLE } from "@/lib/condition-style";
import { BookCard } from "@/components/book-card";
import { BookStage, BuyBox } from "@/components/book-stage";
import { Bundle } from "@/components/bundle";
import { Icon } from "@/components/icons";
import { Rail } from "@/components/rail";
import { Recent } from "@/components/recent";
import { Reviews } from "@/components/reviews";
import { Stars } from "@/components/stars";

type P = PageProps<"/[locale]/books/[slug]">;
const load = cache((slug: string) => page<BookData>(`/books/${encodeURIComponent(decodeURIComponent(slug))}`));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { book: b } = await load((await params).slug);
  return { title: `${b.title}, ${b.author}`, description: b.description.slice(0, 160) };
}

export default async function Page({ params }: P) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [d, me] = await Promise.all([load(slug), getMe()]), { book: b, seller, category } = d, t = getDict(locale);
  const facts = ([[t.book.language, (t.langs as Record<string, string>)[b.language] ?? b.language], [t.book.category, tr(category.name, locale)], [t.book.year, b.publishedYear], [t.book.pages, b.pages], [t.book.isbn, b.isbn]] as const).filter(([, v]) => v);
  const together = b.stock > 0 ? d.alsoBought.slice(0, 2) : [], shown = new Set(d.alsoBought.map((x) => x.id));
  const rail = (title: string, books: BookCardData[], href?: string) => books.length > 0 && <Rail title={title} href={href}>{books.map((x) => <li key={x.id} className="w-36 sm:w-44"><BookCard book={x} /></li>)}</Rail>;
  return (
    <div className="wrap pt-6">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <BookStage book={b} back={b.description || b.title} />
        <div className="grid content-start gap-6">
          <div>
            <h1 lang={b.language} className="text-3xl font-extrabold sm:text-4xl">{b.title}</h1>
            {b.titleAlt && <p className="mt-1 text-lg text-soft">{b.titleAlt}</p>}
            <p className="mt-2 text-lg"><Link href={`/${locale}/books?q=${encodeURIComponent(b.author)}`} title={fmt(t.book.moreBy, { a: b.author })} className="font-semibold text-purple underline-offset-4 hover:underline">{b.author}</Link>{b.authorAlt && <span className="text-soft"> ({b.authorAlt})</span>}</p>
            <div className="mt-3 flex flex-wrap items-center gap-4"><span className={`tag ${CONDITION_STYLE[b.condition]}`}>{t.cond[b.condition]}</span>{b.ratingCount > 0 && <a href="#reviews" className="rounded underline-offset-4 hover:underline"><Stars sum={b.ratingSum} count={b.ratingCount} className="text-lg" /></a>}</div>
          </div>
          <BuyBox book={b} />
          {b.conditionNote && <div className="rounded-2xl bg-gold/20 p-4"><p className="font-semibold">{t.book.conditionNote}</p><p>{b.conditionNote}</p></div>}
          {b.description && <p className="max-w-prose whitespace-pre-line text-lg leading-relaxed">{b.description}</p>}
          <dl className="grid grid-cols-2 gap-x-6 border-t border-line pt-4 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k} className="py-2"><dt className="text-sm text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          <Link href={`/${locale}/sellers/${encodeURIComponent(seller.slug)}`} className="card group flex items-center gap-4 transition-colors hover:border-purple">
            <span className="grid size-12 place-items-center rounded-full bg-purple text-white"><Icon name={({ bookstore: "store", individual: "person", publisher: "press", author: "pen" } as const)[seller.type]} /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm text-soft">{t.book.soldBy} · {t.sellerTypes[seller.type]}</span><span className="block truncate font-semibold">{seller.name}</span></span>
            <Icon name="right" className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
      <div className="mt-16 grid grid-cols-1 gap-16">
        {together.length > 0 && <Bundle books={[b, ...together]} />}
        {rail(t.book.alsoBought, d.alsoBought)}
        <Reviews data={d} staff={me?.role === "admin"} />
        {rail(t.book.related, d.related.filter((x) => !shown.has(x.id)), `/${locale}/books?cat=${category.slug}`)}
        <Recent current={b.id} />
      </div>
    </div>
  );
}
