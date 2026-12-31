import { notFound } from "next/navigation";
import { isLocale, type ShopData } from "@kidora/shared";
import { getDict } from "@/i18n";
import { page } from "@/lib/api";
import { BookCard } from "@/components/book-card";
import { TibebBand } from "@/components/motion";

export default async function Page({ params }: PageProps<"/[locale]/sellers/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale), s = await page<ShopData>(`/sellers/${encodeURIComponent(decodeURIComponent(slug))}`);
  return (
    <>
      <div className="wrap py-8"><p className="font-semibold text-purple">{t.shop.verified} · {t.sellerTypes[s.type]}</p><h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">{s.name}</h1>{s.bio && <p className="mt-2 max-w-prose text-soft">{s.bio}</p>}</div>
      <TibebBand seed={s.slug} />
      <div className="wrap pt-8"><h2 className="mb-5 text-2xl">{t.shop.books}</h2><ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-4 lg:grid-cols-6">{s.books.map((b) => <li key={b.id}><BookCard book={b} /></li>)}</ul></div>
    </>
  );
}
