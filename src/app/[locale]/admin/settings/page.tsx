import { savePlatformSettings } from "@/app/actions/admin";
import { getDb } from "@/db";
import { toDecimalString } from "@/lib/money";
import { adminPage } from "@/lib/page-guards";
import { getSettings } from "@/lib/settings";
import { ActionForm, Field } from "@/components/form";
export default async function Page({ params }: PageProps<"/[locale]/admin/settings">) {
  const { a } = await adminPage(params, "/admin/settings"), s = await getSettings(await getDb());
  return <ActionForm action={savePlatformSettings} submit={a.save} success={a.done} className="grid max-w-md gap-5"><Field name="payoutHoldDays" type="number" min={0} max={90} label={a.hold} defaultValue={s.payoutHoldDays} required /><Field name="minPayout" inputMode="decimal" label={a.minPayout} defaultValue={toDecimalString(s.minPayout)} required /><Field name="unpaidExpiryHours" type="number" min={1} max={336} label={a.expiry} defaultValue={s.unpaidExpiryHours} required /></ActionForm>;
}
