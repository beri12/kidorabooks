import { notFound } from "next/navigation";
import { getDict } from "@/i18n";
import { isLocale } from "@kidora/shared";
import { TrackForm } from "@/components/track-form";
export default async function Page({ params }: PageProps<"/[locale]/track">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale).track;
  return <div className="wrap max-w-lg pt-10"><h1 className="text-3xl font-extrabold">{t.title}</h1><p className="mb-6 mt-2 text-soft">{t.lead}</p><TrackForm /></div>;
}
