import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { listings, sellers } from "@/db/schema";
import { getDict } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { latestBooks } from "@/lib/catalog";
import { BookCard } from "@/components/book-card";
import { TibebBand } from "@/components/motion";

export default async function Page({ params }: PageProps<"/[locale]/sellers/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const db = await getDb(), t = getDict(locale);
  const [s] = await db.select().from(sellers).where(and(eq(sellers.slug, decodeURIComponent(slug)), eq(sellers.status, "approved")));
  if (!s) notFound();
  const books = await latestBooks(db, 60, eq(listings.sellerId, s.id));
  return (
    <>
      <div className="wrap py-8"><p className="font-semibold text-green">{t.shop.verified} · {t.sellerTypes[s.type]}</p><h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">{s.name}</h1>{s.bio && <p className="mt-2 max-w-prose text-soft">{s.bio}</p>}</div>
      <TibebBand seed={s.slug} />
      <div className="wrap pt-8"><h2 className="mb-5 text-2xl">{t.shop.books}</h2><ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-4 lg:grid-cols-6">{books.map((b) => <li key={b.id}><BookCard book={b} /></li>)}</ul></div>
    </>
  );
}
