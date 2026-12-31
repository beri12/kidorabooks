import type { PayoutAccount } from "@/db/schema";
import { ActionForm, type Action } from "./form";

/** One decision that needs a written reason. */
export function NoteForm({ action, id, intent, submit, placeholder, danger, required = true, children }: { action: Action; id: string; intent: string; submit: string; placeholder: string; danger?: boolean; required?: boolean; children?: React.ReactNode }) {
  return <ActionForm action={action} submit={submit} submitClass={`btn btn-sm mt-2 ${danger ? "border border-madder text-madder hover:bg-madder/10" : "bg-green text-white"}`}><input type="hidden" name="id" value={id} /><input type="hidden" name="intent" value={intent} /><input name="note" aria-label={placeholder} placeholder={placeholder} required={required} className="field !py-2 text-sm" />{children}</ActionForm>;
}
export function Do({ action, submit, fields, className = "btn-green btn-sm" }: { action: Action; submit: string; fields: Record<string, string>; className?: string }) {
  return <ActionForm action={action} submit={submit} submitClass={className}>{Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</ActionForm>;
}
export const accountText = (p: PayoutAccount, methods: Record<string, string>) => `${p.bankName ?? methods[p.method]} · ${p.accountName} · ${p.accountNumber}`;
