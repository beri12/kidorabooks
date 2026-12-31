import { saveProvider } from "@/app/actions/admin";
import { getDb } from "@/db";
import { paymentProviders } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { adminPage } from "@/lib/page-guards";
import { PROVIDERS } from "@/payments/registry";
import type { ProviderCode, Readiness } from "@/payments/types";
import { Do } from "@/components/admin-bits";
import { ActionForm, Field } from "@/components/form";

const TONE: Record<Readiness, string> = { not_implemented: "bg-madder text-white", needs_setup: "bg-madder/15 text-madder", implemented: "bg-meskel", sandbox_tested: "bg-indigo text-white", production_ready: "bg-green text-white" };

export default async function Page({ params }: PageProps<"/[locale]/admin/payments">) {
  const { t, a } = await adminPage(params, "/admin/payments");
  const rows = await (await getDb()).select().from(paymentProviders).orderBy(paymentProviders.sort);
  return <ul className="grid gap-4">{rows.map((row) => {
    const code = row.code as ProviderCode, p = PROVIDERS[code];
    if (!p) return null;
    const r = p.readiness(row), usable = r !== "not_implemented" && r !== "needs_setup";
    return (
      <li key={code} className="card">
        <div className="flex flex-wrap items-center gap-3"><h2 className="text-xl">{t.checkout.pay[code]}</h2><span className={`tag ${TONE[r]}`}>{a.ready[r]}</span><span className="ml-auto font-semibold">{row.enabled && usable ? a.on : a.off}</span>{(usable || row.enabled) && <Do action={saveProvider} submit={row.enabled ? a.disable : a.enable} fields={{ code, intent: "toggle" }} className="btn-line btn-sm" />}</div>
        <p className="mt-2 max-w-prose text-soft">{a.readyHint[code]}</p>
        {code === "bank_transfer" && <div className="mt-4 grid gap-4"><ul className="divide-y divide-line">{(row.config.bankAccounts ?? []).map((b) => <li key={b.accountNumber} className="flex items-center gap-4 py-2"><span className="flex-1"><strong>{b.bank}</strong> · {b.accountNumber} · {b.accountName}</span><Do action={saveProvider} submit={a.removeAcc} fields={{ code, intent: "removeAccount", accountNumber: b.accountNumber }} className="min-h-10 text-sm font-semibold text-madder underline" /></li>)}</ul>
          <ActionForm action={saveProvider} submit={a.addAcc} submitClass="btn-green btn-sm self-end" className="grid gap-3 sm:grid-cols-4"><input type="hidden" name="code" value={code} /><input type="hidden" name="intent" value="addAccount" /><Field name="bank" label={a.bank} required /><Field name="accountName" label={a.accName} required /><Field name="accountNumber" label={a.accNo} required /></ActionForm></div>}
        {p.kind === "redirect" && usable && (row.config.sandboxEvidence ? <p className="mt-3 font-semibold text-green">{fmt(a.evidenceDone, { r: row.config.sandboxEvidence })}</p> : <ActionForm action={saveProvider} submit={a.evidenceSave} submitClass="btn-line btn-sm mt-3" className="mt-4 max-w-md"><input type="hidden" name="code" value={code} /><input type="hidden" name="intent" value="evidence" /><Field name="evidence" label={a.evidence} required minLength={6} /></ActionForm>)}
      </li>);
  })}</ul>;
}
