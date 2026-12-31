import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { updateListing } from "@/app/actions/seller";
import { getDb } from "@/db";
import { listings } from "@/db/schema";
import { toDecimalString } from "@/lib/money";
import { sellerPage } from "@/lib/page-guards";
import { Cover } from "@/components/cover";
import { ActionForm } from "@/components/form";

export default async function Page({ params }: PageProps<"/[locale]/seller/books">) {
  const { locale, seller, t } = await sellerPage(params, "/seller/books");
  const list = await (await getDb()).select().from(listings).where(and(eq(listings.sellerId, seller.id), ne(listings.status, "archived"))).orderBy(desc(listings.createdAt)).limit(200);
  const input = "h-10 w-24 rounded-lg border border-ink/30 px-3";
  return (
    <>
      <Link href={`/${locale}/seller/books/new`} className="btn-main mb-5">{t.hub.addBook}</Link>
      {list.length ? <ul className="divide-y divide-line">{list.map((b) => (
        <li key={b.id} className="flex flex-wrap items-center gap-4 py-4">
          <Cover book={b} className="w-14" />
          <div className="min-w-0 flex-1 basis-52"><p className="font-semibold" lang={b.language}>{b.title}</p><p className="text-sm text-soft">{b.author}</p><span className={`tag mt-1 ${b.status === "approved" ? "bg-green/10 text-green" : b.status === "rejected" ? "bg-madder/10 text-madder" : "bg-meskel/40"}`}>{t.hub.listingStatus[b.status]}</span>{b.reviewNote && b.status === "rejected" && <p className="text-sm">{b.reviewNote}</p>}</div>
          <ActionForm action={updateListing} submit={t.hub.save} submitClass="btn-line btn-sm" success={t.hub.saved} className="flex flex-wrap items-end gap-3"><input type="hidden" name="id" value={b.id} /><label className="text-sm">{t.hub.price}<input name="price" inputMode="decimal" defaultValue={toDecimalString(b.price)} className={`block ${input}`} /></label><label className="text-sm">{t.hub.stock}<input name="stock" type="number" min={0} defaultValue={b.stock} className={`block ${input}`} /></label></ActionForm>
          <ActionForm action={updateListing} submit={t.hub.remove} submitClass="min-h-10 text-sm font-semibold text-madder underline underline-offset-4" confirm={t.hub.remove}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="intent" value="archive" /></ActionForm>
        </li>))}</ul> : <p className="rounded-3xl bg-cotton p-10 text-center">{t.hub.noBooks}</p>}
    </>
  );
}
