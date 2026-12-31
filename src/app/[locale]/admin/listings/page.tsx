import { asc, eq } from "drizzle-orm";
import { decideListing } from "@/app/actions/admin";
import { getDb } from "@/db";
import { listings, sellers } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { adminPage } from "@/lib/page-guards";
import { Do, NoteForm } from "@/components/admin-bits";
import { Cover } from "@/components/cover";

export default async function Page({ params }: PageProps<"/[locale]/admin/listings">) {
  const { locale, t, a } = await adminPage(params, "/admin/listings");
  const rows = await (await getDb()).select({ b: listings, seller: sellers.name }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(eq(listings.status, "pending")).orderBy(asc(listings.createdAt)).limit(100);
  if (!rows.length) return <p className="rounded-3xl bg-cotton p-10 text-center">{a.clear}</p>;
  return <ul className="grid gap-4">{rows.map(({ b, seller }) => (
    <li key={b.id} className="card grid gap-5 md:grid-cols-[110px_1fr_260px]"><Cover book={b} className="w-28" />
      <div><p className="font-display text-lg font-bold" lang={b.language}>{b.title}</p><p>{b.titleAlt}</p><p className="text-soft">{b.author} · {(t.langs as Record<string, string>)[b.language]} · {seller}</p><p className="font-semibold">{t.cond[b.condition]} · {formatMoney(b.price, b.currency, locale)} × {b.stock}{b.isbn && ` · ISBN ${b.isbn}`}</p>{b.conditionNote && <p className="mt-2 rounded-lg bg-meskel/20 p-2">{b.conditionNote}</p>}<p className="mt-2 whitespace-pre-line">{b.description}</p></div>
      <div className="grid content-start gap-3"><Do action={decideListing} submit={a.approve} fields={{ id: b.id, intent: "approve" }} /><NoteForm action={decideListing} id={b.id} intent="reject" submit={a.reject} placeholder={a.note} danger /></div>
    </li>))}</ul>;
}
