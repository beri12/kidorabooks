"use client";
import { useActionState, useId } from "react";
import type { ActionResult } from "@/lib/action";
import { useErrorText, useI18n } from "./i18n";

export type Action = (prev: ActionResult, f: FormData) => Promise<ActionResult>;

/** A form bound to a server action, with pending state and a translated error. */
export function ActionForm({ action, children, className, submit, submitClass = "btn-main", confirm, success }: {
  action: Action; children?: React.ReactNode; className?: string; submit: React.ReactNode; submitClass?: string; confirm?: string; success?: string;
}) {
  const [state, run, pending] = useActionState(action, null);
  const say = useErrorText();
  return (
    <form action={run} className={className} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {children}
      {state?.error && <p role="alert" className="swap my-3 rounded-xl bg-madder/10 px-4 py-3 font-semibold text-madder">{say(state.error)}</p>}
      {state?.ok && success && <p role="status" className="swap my-3 rounded-xl bg-green/10 px-4 py-3 font-semibold text-green">{success}</p>}
      <button disabled={pending} aria-busy={pending} className={submitClass}>{submit}</button>
    </form>
  );
}

export function Field({ label, hint, ...p }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} aria-describedby={hint ? `${id}h` : undefined} {...p} className={`field ${p.className ?? ""}`} />
      {hint && <p id={`${id}h`} className="hint">{hint}</p>}
    </div>
  );
}

/** +251 is fixed; people type what they dial. */
export function PhoneField({ label, hint, ...p }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex rounded-xl border border-ink/30 bg-white focus-within:border-green focus-within:ring-4 focus-within:ring-green/15">
        <span className="grid place-items-center border-r border-line px-3 font-semibold text-soft">+251</span>
        <input id={id} type="tel" inputMode="tel" autoComplete="tel" required placeholder="0911 234 567" aria-describedby={hint ? `${id}h` : undefined} {...p} className="min-w-0 flex-1 rounded-r-xl px-3 py-3 text-base outline-none placeholder:text-soft/70" />
      </div>
      {hint && <p id={`${id}h`} className="hint">{hint}</p>}
    </div>
  );
}

export function AuthForm({ mode, action, next }: { mode: "login" | "register"; action: Action; next: string }) {
  const { t, locale } = useI18n();
  return (
    <ActionForm action={action} className="grid gap-5" submit={mode === "login" ? t.auth.signIn : t.auth.register} submitClass="btn-main w-full">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="next" value={next} />
      {mode === "register" && <Field name="name" label={t.auth.name} autoComplete="name" required minLength={2} />}
      <PhoneField name="phone" label={t.auth.phone} />
      <Field name="password" type="password" label={t.auth.password} hint={mode === "register" ? t.auth.passwordHint : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "register" ? 8 : undefined} />
    </ActionForm>
  );
}
