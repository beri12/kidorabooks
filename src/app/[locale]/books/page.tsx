import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { getDict } from "@/i18n";
import { isLocale, tr } from "@/i18n/config";
import { browse, facets, PAGE_SIZE, parseFilters } from "@/lib/catalog";
import { Browse } from "@/components/browse";

export async function generateMetadata({ params }: PageProps<"/[locale]/books">): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDict(locale).browse.title } : {};
}
export default async function Page({ params, searchParams }: PageProps<"/[locale]/books">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const db = await getDb(), filters = parseFilters(await searchParams);
  const [r, f] = await Promise.all([browse(db, filters), facets(db)]);
  return <Browse filters={filters} {...r} pageSize={PAGE_SIZE} facets={{ langs: f.langs.map((l) => ({ code: l.language, n: l.n })), cats: f.cats.map((c) => ({ slug: c.slug, name: tr(c.name, locale) })), lo: f.lo, hi: f.hi }} />;
}
