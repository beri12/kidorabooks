import { decideSeller } from "@/app/actions/admin";
import { type AdminSeller, formatDate, formatPhone } from "@kidora/shared";
import { api } from "@/lib/api";
import { adminPage } from "@/lib/page-guards";
import { accountText, Do, NoteForm } from "@/components/admin-bits";

export default async function Page({ params }: PageProps<"/[locale]/admin/sellers">) {
  const { locale, t, a } = await adminPage(params, "/admin/sellers");
  const rows = await api<AdminSeller[]>("/admin/sellers");
  if (!rows.length) return <p className="text-soft">{a.none}</p>;
  return <ul className="grid gap-4">{rows.map((s) => (
    <li key={s.id} className={`card grid gap-4 md:grid-cols-[1fr_260px] ${s.status === "pending" ? "!border-gold border-2" : ""}`}>
      <div><p className="flex flex-wrap items-center gap-2"><strong className="font-display text-lg">{s.name}</strong><span className="tag bg-cotton">{t.sellerTypes[s.type]}</span><span className="tag bg-cotton">{t.sell.status[s.status]}</span></p><p className="text-soft">{s.bio}</p>
        <dl className="mt-2 grid gap-1 text-sm"><div>{a.phone}: {formatPhone(s.phone)} {!s.phoneVerified && <span className="text-soft">({a.unverified})</span>}</div><div>{a.license}: {s.licenseNumber ?? "–"}</div><div>{a.payTo}: {accountText(s.payoutAccount, t.sell.methods)}</div><div>{formatDate(s.createdAt, locale)}</div></dl>
        {s.documentFileId && <a href={`/api/files/${s.documentFileId}`} target="_blank" className="mt-2 inline-block font-semibold text-purple underline underline-offset-4">{a.document}</a>}</div>
      <div className="grid content-start gap-3">
        {(s.status === "pending" || s.status === "rejected") && <Do action={decideSeller} submit={a.approve} fields={{ id: s.id, intent: "approve" }} />}
        {s.status === "pending" && <NoteForm action={decideSeller} id={s.id} intent="reject" submit={a.reject} placeholder={a.note} danger />}
        {s.status === "approved" && <NoteForm action={decideSeller} id={s.id} intent="suspend" submit={a.suspend} placeholder={a.note} danger />}
        {s.status === "suspended" && <Do action={decideSeller} submit={a.restore} fields={{ id: s.id, intent: "restore" }} />}
      </div>
    </li>))}</ul>;
}
