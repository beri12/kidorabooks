import { tr } from "@kidora/shared";
import { api, getCategories } from "@/lib/api";
import { sellerPage } from "@/lib/page-guards";
import { ListingForm } from "@/components/seller-forms";

export default async function Page({ params }: PageProps<"/[locale]/seller/books/new">) {
  const { locale, t } = await sellerPage(params, "/seller/books/new");
  const [cats, rates] = await Promise.all([getCategories(), api<Record<string, number>>("/seller/commission")]);
  return <><h2 className="mb-6 text-2xl">{t.hub.addBook}</h2><ListingForm cats={cats.map((c) => ({ id: c.id, name: tr(c.name, locale) }))} ratesByCat={rates} /></>;
}
