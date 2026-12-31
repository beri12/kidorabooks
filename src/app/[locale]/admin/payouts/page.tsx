import { desc, eq, sql } from "drizzle-orm";
import { adminPayout } from "@/app/actions/admin";
import { getDb } from "@/db";
import { payouts, sellers } from "@/db/schema";
import { formatDate } from "@/i18n/config";
import { formatMoney } from "@/lib/money";
import { adminPage } from "@/lib/page-guards";
import { accountText, Do, NoteForm } from "@/components/admin-bits";

export default async function Page({ params }: PageProps<"/[locale]/admin/payouts">) {
  const { locale, t, a } = await adminPage(params, "/admin/payouts");
  const rows = await (await getDb()).select({ p: payouts, seller: sellers.name }).from(payouts).innerJoin(sellers, eq(sellers.id, payouts.sellerId)).orderBy(sql`${payouts.status} in ('requested', 'approved') desc`, desc(payouts.createdAt)).limit(200);
  if (!rows.length) return <p className="rounded-3xl bg-cotton p-10 text-center">{a.none}</p>;
  return <ul className="grid gap-4">{rows.map(({ p, seller }) => (
    <li key={p.id} className="card grid gap-4 md:grid-cols-[1fr_260px]"><div><p className="font-display text-2xl font-bold">{formatMoney(p.amount, p.currency, locale)}</p><p>{seller} <span className="tag bg-cotton">{t.hub.payoutStatus[p.status]}</span></p><p>{accountText(p.account, t.sell.methods)}</p><p className="text-soft">{formatDate(p.createdAt, locale)}{(p.reference ?? p.note) && ` · ${p.reference ?? p.note}`}</p></div>
      <div className="grid content-start gap-3">{p.status === "requested" && <Do action={adminPayout} submit={a.approve} fields={{ id: p.id, intent: "approve" }} />}{p.status === "approved" && <NoteForm action={adminPayout} id={p.id} intent="pay" submit={a.markPaid} placeholder={a.payRef} />}{(p.status === "requested" || p.status === "approved") && <NoteForm action={adminPayout} id={p.id} intent="reject" submit={a.reject} placeholder={a.note} danger />}</div></li>))}</ul>;
}
