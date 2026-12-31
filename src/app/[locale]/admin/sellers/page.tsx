import { desc, eq, sql } from "drizzle-orm";
import { decideSeller } from "@/app/actions/admin";
import { getDb } from "@/db";
import { sellers, users } from "@/db/schema";
import { formatDate } from "@/i18n/config";
import { formatPhone } from "@/lib/phone";
import { adminPage } from "@/lib/page-guards";
import { accountText, Do, NoteForm } from "@/components/admin-bits";

export default async function Page({ params }: PageProps<"/[locale]/admin/sellers">) {
  const { locale, t, a } = await adminPage(params, "/admin/sellers");
  const rows = await (await getDb()).select({ s: sellers, phone: users.phone, verified: users.phoneVerifiedAt }).from(sellers).innerJoin(users, eq(users.id, sellers.userId)).orderBy(sql`${sellers.status} = 'pending' desc`, desc(sellers.createdAt)).limit(200);
  if (!rows.length) return <p className="text-soft">{a.none}</p>;
  return <ul className="grid gap-4">{rows.map(({ s, phone, verified }) => (
    <li key={s.id} className={`card grid gap-4 md:grid-cols-[1fr_260px] ${s.status === "pending" ? "!border-meskel border-2" : ""}`}>
      <div><p className="flex flex-wrap items-center gap-2"><strong className="font-display text-lg">{s.name}</strong><span className="tag bg-cotton">{t.sellerTypes[s.type]}</span><span className="tag bg-cotton">{t.sell.status[s.status]}</span></p><p className="text-soft">{s.bio}</p>
        <dl className="mt-2 grid gap-1 text-sm"><div>{a.phone}: {formatPhone(phone)} {!verified && <span className="text-soft">({a.unverified})</span>}</div><div>{a.license}: {s.licenseNumber ?? "–"}</div><div>{a.payTo}: {accountText(s.payoutAccount, t.sell.methods)}</div><div>{formatDate(s.createdAt, locale)}</div></dl>
        {s.documentFileId && <a href={`/api/files/${s.documentFileId}`} target="_blank" className="mt-2 inline-block font-semibold text-green underline underline-offset-4">{a.document}</a>}</div>
      <div className="grid content-start gap-3">
        {(s.status === "pending" || s.status === "rejected") && <Do action={decideSeller} submit={a.approve} fields={{ id: s.id, intent: "approve" }} />}
        {s.status === "pending" && <NoteForm action={decideSeller} id={s.id} intent="reject" submit={a.reject} placeholder={a.note} danger />}
        {s.status === "approved" && <NoteForm action={decideSeller} id={s.id} intent="suspend" submit={a.suspend} placeholder={a.note} danger />}
        {s.status === "suspended" && <Do action={decideSeller} submit={a.restore} fields={{ id: s.id, intent: "restore" }} />}
      </div>
    </li>))}</ul>;
}
