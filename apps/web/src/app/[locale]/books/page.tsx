import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, tr, type BrowseData } from "@kidora/shared";
import { getDict } from "@/i18n";
import { api, getCategories } from "@/lib/api";
import { Browse } from "@/components/browse";

export async function generateMetadata({ params }: PageProps<"/[locale]/books">): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDict(locale).browse.title } : {};
}
export default async function Page({ params, searchParams }: PageProps<"/[locale]/books">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) { const one = Array.isArray(v) ? v[0] : v; if (one) q.set(k, one); }
  const [{ facets, ...r }, cats] = await Promise.all([api<BrowseData>(`/books?${q}`), getCategories()]);
  return <Browse {...r} facets={{ ...facets, cats: cats.map((c) => ({ slug: c.slug, name: tr(c.name, locale) })) }} />;
}
