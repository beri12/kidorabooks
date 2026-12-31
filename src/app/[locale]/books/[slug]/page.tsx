import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { getDict } from "@/i18n";
import { isLocale, tr } from "@/i18n/config";
import { CONDITION_STYLE } from "@/lib/condition-style";
import { getBook, relatedBooks, type BookCardData } from "@/lib/catalog";
import { BookCard } from "@/components/book-card";
import { BookStage, BuyBox } from "@/components/book-stage";
import { Icon } from "@/components/icons";
import { Rail } from "@/components/rail";

type P = PageProps<"/[locale]/books/[slug]">;
const load = async (slug: string) => getBook(await getDb(), decodeURIComponent(slug));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await load((await params).slug);
  return r ? { title: `${r.listing.title}, ${r.listing.author}`, description: r.listing.description.slice(0, 160) } : {};
}

export default async function Page({ params }: P) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const r = await load(slug);
  if (!r) notFound();
  const { listing: b, seller, category } = r, t = getDict(locale);
  const card: BookCardData = { id: b.id, slug: b.slug, title: b.title, titleAlt: b.titleAlt, author: b.author, authorAlt: b.authorAlt, language: b.language, condition: b.condition, price: b.price, currency: b.currency, stock: b.stock, coverFileId: b.coverFileId, sellerId: b.sellerId, sellerName: seller.name };
  const related = await relatedBooks(await getDb(), b);
  const facts = ([[t.book.language, (t.langs as Record<string, string>)[b.language] ?? b.language], [t.book.category, tr(category.name, locale)], [t.book.year, b.publishedYear], [t.book.pages, b.pages], [t.book.isbn, b.isbn]] as const).filter(([, v]) => v);
  return (
    <div className="wrap pt-6">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <BookStage book={card} back={b.description || b.title} />
        <div className="grid content-start gap-6">
          <div>
            <h1 lang={b.language} className="text-3xl font-extrabold sm:text-4xl">{b.title}</h1>
            {b.titleAlt && <p className="mt-1 text-lg text-soft">{b.titleAlt}</p>}
            <p className="mt-2 text-lg">{b.author}{b.authorAlt && <span className="text-soft"> ({b.authorAlt})</span>}</p>
            <span className={`tag mt-3 ${CONDITION_STYLE[b.condition]}`}>{t.cond[b.condition]}</span>
          </div>
          <BuyBox book={card} />
          {b.conditionNote && <div className="rounded-2xl bg-meskel/20 p-4"><p className="font-semibold">{t.book.conditionNote}</p><p>{b.conditionNote}</p></div>}
          {b.description && <p className="max-w-prose whitespace-pre-line text-lg leading-relaxed">{b.description}</p>}
          <dl className="grid grid-cols-2 gap-x-6 border-t border-line pt-4 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k} className="py-2"><dt className="text-sm text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          <Link href={`/${locale}/sellers/${encodeURIComponent(seller.slug)}`} className="card group flex items-center gap-4 transition-colors hover:border-green">
            <span className="grid size-12 place-items-center rounded-full bg-green text-white"><Icon name={({ bookstore: "store", individual: "person", publisher: "press", author: "pen" } as const)[seller.type]} /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm text-soft">{t.book.soldBy} · {t.sellerTypes[seller.type]}</span><span className="block truncate font-semibold">{seller.name}</span></span>
            <Icon name="right" className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
      {related.length > 0 && <div className="mt-16"><Rail title={t.book.related} href={`/${locale}/books?cat=${category.slug}`}>{related.map((x) => <li key={x.id} className="w-36 sm:w-44"><BookCard book={x} /></li>)}</Rail></div>}
    </div>
  );
}
