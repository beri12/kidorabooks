import { adminPayout } from "@/app/actions/admin";
import { type AdminPayout, formatDate, formatMoney } from "@kidora/shared";
import { api } from "@/lib/api";
import { adminPage } from "@/lib/page-guards";
import { accountText, Do, NoteForm } from "@/components/admin-bits";

export default async function Page({ params }: PageProps<"/[locale]/admin/payouts">) {
  const { locale, t, a } = await adminPage(params, "/admin/payouts");
  const rows = await api<AdminPayout[]>("/admin/payouts");
  if (!rows.length) return <p className="rounded-3xl bg-cotton p-10 text-center">{a.none}</p>;
  return <ul className="grid gap-4">{rows.map((p) => (
    <li key={p.id} className="card grid gap-4 md:grid-cols-[1fr_260px]"><div><p className="font-display text-2xl font-bold">{formatMoney(p.amount, p.currency, locale)}</p><p>{p.seller} <span className="tag bg-cotton">{t.hub.payoutStatus[p.status]}</span></p><p>{accountText(p.account, t.sell.methods)}</p><p className="text-soft">{formatDate(p.createdAt, locale)}{(p.reference ?? p.note) && ` · ${p.reference ?? p.note}`}</p></div>
      <div className="grid content-start gap-3">{p.status === "requested" && <Do action={adminPayout} submit={a.approve} fields={{ id: p.id, intent: "approve" }} />}{p.status === "approved" && <NoteForm action={adminPayout} id={p.id} intent="pay" submit={a.markPaid} placeholder={a.payRef} />}{(p.status === "requested" || p.status === "approved") && <NoteForm action={adminPayout} id={p.id} intent="reject" submit={a.reject} placeholder={a.note} danger />}</div></li>))}</ul>;
}
