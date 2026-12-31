"use client";
import { trackOrder } from "@/app/actions/shop";
import { ActionForm, Field, PhoneField } from "./form";
import { useI18n } from "./i18n";
export function TrackForm() {
  const { t, locale } = useI18n();
  return <ActionForm action={trackOrder} submit={t.track.go} submitClass="btn-main w-full" className="grid gap-5"><input type="hidden" name="locale" value={locale} /><Field name="code" label={t.track.code} placeholder="KB…" required autoCapitalize="characters" autoComplete="off" /><PhoneField name="phone" label={t.checkout.phone} /></ActionForm>;
}
