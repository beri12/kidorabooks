import { saveProvider } from "@/app/actions/admin";
import { type AdminProvider, fmt, type Readiness } from "@kidora/shared";
import { api } from "@/lib/api";
import { adminPage } from "@/lib/page-guards";
import { Do } from "@/components/admin-bits";
import { ActionForm, Field } from "@/components/form";

const TONE: Record<Readiness, string> = { not_implemented: "bg-rose text-white", needs_setup: "bg-rose/15 text-rose", implemented: "bg-gold", sandbox_tested: "bg-night text-white", production_ready: "bg-purple text-white" };

export default async function Page({ params }: PageProps<"/[locale]/admin/payments">) {
  const { t, a } = await adminPage(params, "/admin/payments");
  const rows = await api<AdminProvider[]>("/admin/payments");
  return <ul className="grid gap-4">{rows.map((p) => {
    const { code, readiness: r } = p, usable = r !== "not_implemented" && r !== "needs_setup";
    return (
      <li key={code} className="card">
        <div className="flex flex-wrap items-center gap-3"><h2 className="text-xl">{t.checkout.pay[code]}</h2><span className={`tag ${TONE[r]}`}>{a.ready[r]}</span><span className="ml-auto font-semibold">{p.enabled && usable ? a.on : a.off}</span>{(usable || p.enabled) && <Do action={saveProvider} submit={p.enabled ? a.disable : a.enable} fields={{ code, intent: "toggle" }} className="btn-line btn-sm" />}</div>
        <p className="mt-2 max-w-prose text-soft">{a.readyHint[code]}</p>
        {code === "bank_transfer" && <div className="mt-4 grid gap-4"><ul className="divide-y divide-line">{(p.accounts).map((b) => <li key={b.accountNumber} className="flex items-center gap-4 py-2"><span className="flex-1"><strong>{b.bank}</strong> · {b.accountNumber} · {b.accountName}</span><Do action={saveProvider} submit={a.removeAcc} fields={{ code, intent: "removeAccount", accountNumber: b.accountNumber }} className="min-h-10 text-sm font-semibold text-rose underline" /></li>)}</ul>
          <ActionForm action={saveProvider} submit={a.addAcc} submitClass="btn-deep btn-sm self-end" className="grid gap-3 sm:grid-cols-4"><input type="hidden" name="code" value={code} /><input type="hidden" name="intent" value="addAccount" /><Field name="bank" label={a.bank} required /><Field name="accountName" label={a.accName} required /><Field name="accountNumber" label={a.accNo} required /></ActionForm></div>}
        {p.kind === "redirect" && usable && (p.sandboxEvidence ? <p className="mt-3 font-semibold text-purple">{fmt(a.evidenceDone, { r: p.sandboxEvidence })}</p> : <ActionForm action={saveProvider} submit={a.evidenceSave} submitClass="btn-line btn-sm mt-3" className="mt-4 max-w-md"><input type="hidden" name="code" value={code} /><input type="hidden" name="intent" value="evidence" /><Field name="evidence" label={a.evidence} required minLength={6} /></ActionForm>)}
      </li>);
  })}</ul>;
}
