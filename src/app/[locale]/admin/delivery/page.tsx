import { saveDelivery } from "@/app/actions/admin";
import { getDb } from "@/db";
import { tr } from "@/i18n/config";
import { loadDelivery, type LocationNode, type Rate } from "@/lib/delivery";
import { formatMoney, toDecimalString } from "@/lib/money";
import { adminPage } from "@/lib/page-guards";
import { Do } from "@/components/admin-bits";
import { ActionForm, Field } from "@/components/form";
import { Icon } from "@/components/icons";

export default async function Page({ params }: PageProps<"/[locale]/admin/delivery">) {
  const { locale, a } = await adminPage(params, "/admin/delivery");
  const { nodes, rates } = await loadDelivery(await getDb(), "ETB");
  const own = (id: string) => rates.find((r) => r.locationId === id);
  const form = (n: LocationNode, r?: Rate) => (
    <ActionForm action={saveDelivery} submit={a.save} submitClass="btn-green btn-sm" success={a.done} className="grid gap-4 py-4 sm:grid-cols-3">
      <input type="hidden" name="locationId" value={n.id} />
      <Field name="baseFee" label={a.fee} inputMode="decimal" required defaultValue={r && toDecimalString(r.baseFee)} /><Field name="extraParcelFee" label={a.extra} inputMode="decimal" defaultValue={r ? toDecimalString(r.extraParcelFee) : "0"} /><Field name="freeOver" label={a.freeOver} inputMode="decimal" defaultValue={r?.freeOver ? toDecimalString(r.freeOver) : ""} />
      <fieldset><legend className="label">{a.days}</legend><div className="flex gap-2"><input name="etaMinDays" type="number" min={0} required aria-label={`${a.days} 1`} defaultValue={r?.etaMinDays} className="field" /><input name="etaMaxDays" type="number" min={0} required aria-label={`${a.days} 2`} defaultValue={r?.etaMaxDays} className="field" /></div></fieldset>
      <label className="flex items-center gap-3 self-end pb-3 font-semibold"><input type="checkbox" name="codEnabled" defaultChecked={r?.codEnabled ?? true} className="size-6 accent-green" />{a.cod}</label>
    </ActionForm>);
  return <div className="grid gap-3">{nodes.filter((n) => !n.parentId).map((n) => {
    const r = own(n.id);
    return (
      <details key={n.id} className="card group"><summary className="flex list-none items-center gap-4"><strong className="flex-1 font-display text-lg">{tr(n.name, locale)}</strong>{r && <span>{formatMoney(r.baseFee, "ETB", locale)} · {r.etaMinDays}–{r.etaMaxDays}{r.codEnabled && ` · ${a.cod}`}</span>}<Icon name="right" className="size-5 transition-transform group-open:rotate-90" /></summary>
        {form(n, r)}
        <h3 className="mt-2 border-t border-line pt-4">{a.areas}</h3>
        <ul>{nodes.filter((k) => k.parentId === n.id).map((k) => { const kr = own(k.id); return <li key={k.id}><details><summary className="flex list-none items-center gap-3 py-2"><span className="flex-1">{tr(k.name, locale)}</span><span className="text-sm text-soft">{kr ? formatMoney(kr.baseFee, "ETB", locale) : a.inherits}</span><span className="text-sm font-semibold text-green underline">{a.override}</span></summary>{form(k, kr ?? r)}{kr && <Do action={saveDelivery} submit={a.inherit} fields={{ locationId: k.id, intent: "inherit" }} className="btn-line btn-sm mb-3" />}</details></li>; })}</ul>
      </details>);
  })}</div>;
}
