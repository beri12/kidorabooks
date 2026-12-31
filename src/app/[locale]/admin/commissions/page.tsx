import { asc, eq } from "drizzle-orm";
import { saveCommission } from "@/app/actions/admin";
import { getDb } from "@/db";
import { categories, commissionRules, SELLER_TYPES, sellers } from "@/db/schema";
import { tr } from "@/i18n/config";
import { adminPage } from "@/lib/page-guards";
import { Do } from "@/components/admin-bits";
import { ActionForm, Field } from "@/components/form";

export default async function Page({ params }: PageProps<"/[locale]/admin/commissions">) {
  const { locale, t, a } = await adminPage(params, "/admin/commissions"), db = await getDb();
  const [rules, cats, shops] = await Promise.all([db.select().from(commissionRules).orderBy(asc(commissionRules.createdAt)), db.select().from(categories).orderBy(categories.sort), db.select().from(sellers).where(eq(sellers.status, "approved")).orderBy(sellers.name)]);
  const name = (r: (typeof rules)[number]) => r.scope === "global" ? a.everyone : r.scope === "seller_type" ? t.sellerTypes[r.target as keyof typeof t.sellerTypes] : r.scope === "category" ? tr(cats.find((c) => c.id === r.target)?.name ?? { en: "?" }, locale) : shops.find((s) => s.id === r.target)?.name ?? "?";
  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
      <div><p className="mb-4 max-w-prose text-soft">{a.ruleHint}</p><ul className="divide-y divide-line">{rules.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><strong className="flex-1">{name(r)}</strong><ActionForm action={saveCommission} submit={a.save} submitClass="btn-line btn-sm" className="flex items-center gap-2"><input type="hidden" name="id" value={r.id} /><input name="percent" aria-label={`${a.percent}: ${name(r)}`} defaultValue={r.percentBps / 100} inputMode="decimal" className="h-10 w-20 rounded-lg border border-ink/30 px-3 text-right" />%</ActionForm>{r.scope !== "global" && <Do action={saveCommission} submit={a.del} fields={{ id: r.id, intent: "delete" }} className="min-h-10 px-2 text-sm font-semibold text-madder underline" />}</li>)}</ul></div>
      <section className="card self-start"><h2 className="mb-4 text-xl">{a.newRule}</h2><ActionForm action={saveCommission} submit={a.newRule} className="grid gap-4" success={a.done}><label><span className="label">{a.appliesTo}</span><select name="target" className="field" required>
        <optgroup label={t.sell.who}>{SELLER_TYPES.map((s) => <option key={s} value={`seller_type:${s}`}>{t.sellerTypes[s]}</option>)}</optgroup><optgroup label={t.browse.category}>{cats.map((c) => <option key={c.id} value={`category:${c.id}`}>{tr(c.name, locale)}</option>)}</optgroup><optgroup label={a.tabs.sellers}>{shops.map((s) => <option key={s.id} value={`seller:${s.id}`}>{s.name}</option>)}</optgroup></select></label><Field name="percent" label={a.percent} inputMode="decimal" required /></ActionForm></section>
    </div>
  );
}
