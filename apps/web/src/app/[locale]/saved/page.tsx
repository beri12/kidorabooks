import { notFound } from "next/navigation";
import { isLocale, type BookCardData } from "@kidora/shared";
import { getDict } from "@/i18n";
import { api, requirePage } from "@/lib/api";
import { SavedList } from "@/components/saved";

export default async function Page({ params }: PageProps<"/[locale]/saved">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requirePage(locale, "/saved");
  const books = await api<BookCardData[]>("/wishlist");
  return <div className="wrap pt-8"><h1 className="mb-6 text-3xl font-extrabold">{getDict(locale).saved.title}</h1><SavedList books={books} /></div>;
}
