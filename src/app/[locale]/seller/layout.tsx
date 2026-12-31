import { notFound, redirect } from "next/navigation";
import { getDict } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { requirePage } from "@/lib/auth";
import { Tabs } from "@/components/tabs";
export default async function Layout({ children, params }: LayoutProps<"/[locale]/seller">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const v = await requirePage(locale, "/seller"), t = getDict(locale);
  if (v.seller?.status !== "approved") redirect(`/${locale}/sell`);
  return <div className="wrap max-w-5xl pt-8"><h1 className="mb-3 text-3xl font-extrabold">{v.seller.name}</h1><Tabs label={t.hub.title} base={`/${locale}/seller`} tabs={[["", t.hub.overview], ["books", t.hub.books], ["orders", t.hub.orders]]} />{children}</div>;
}
