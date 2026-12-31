import { getDb } from "@/db";
import { categories } from "@/db/schema";
import { tr } from "@/i18n/config";
import { activeCommissionRules, resolveCommissionBps } from "@/lib/commission";
import { sellerPage } from "@/lib/page-guards";
import { ListingForm } from "@/components/seller-forms";

export default async function Page({ params }: PageProps<"/[locale]/seller/books/new">) {
  const { locale, seller, t } = await sellerPage(params, "/seller/books/new"), db = await getDb();
  const cats = await db.select().from(categories).orderBy(categories.sort), rules = await activeCommissionRules(db);
  const rate = (categoryId: string) => resolveCommissionBps(rules, { sellerId: seller.id, sellerType: seller.type, categoryId });
  return <><h2 className="mb-6 text-2xl">{t.hub.addBook}</h2><ListingForm cats={cats.map((c) => ({ id: c.id, name: tr(c.name, locale) }))} ratesByCat={{ "": rate(""), ...Object.fromEntries(cats.map((c) => [c.id, rate(c.id)])) }} /></>;
}
