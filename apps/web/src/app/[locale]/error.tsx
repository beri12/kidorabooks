"use client";
import { useI18n } from "@/components/i18n";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return <div className="wrap max-w-xl py-20 text-center"><h1 className="text-3xl font-extrabold">{t.errorPage.title}</h1><button type="button" onClick={reset} className="btn-main mt-6">{t.errorPage.retry}</button></div>;
}
